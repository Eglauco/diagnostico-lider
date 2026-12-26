package br.com.diagnosticolider.revisores;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade;
import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade.Elenco;
import br.com.diagnosticolider.comunidade.DemonstracaoDaComunidade.Pessoa;
import br.com.diagnosticolider.mensagens.DemonstracaoDasMensagens;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.ComAulas;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal.Conta;
import br.com.diagnosticolider.revisores.BancoDosRevisores.Guardada;
import br.com.diagnosticolider.revisores.Demonstracao.Colega;

/**
 * Monta os dados da demonstração, na transação de quem chama: as contas dos revisores, os colegas inventados e o que eles fizeram. Cada
 * parte do sistema escreve o que é dela (o portal, a comunidade e as mensagens); aqui fica só quem faz o quê.
 */
@Component
class MontadorDaDemonstracao {

	/** Há quantos dias os colegas chegaram, no mínimo. */
	private static final int DIAS_DE_CASA = 41;

	private final Demonstracao textos = Demonstracao.ler();

	private final DemonstracaoDoPortal portal;

	private final DemonstracaoDaComunidade comunidade;

	private final DemonstracaoDasMensagens mensagens;

	private final PasswordEncoder encoder;

	MontadorDaDemonstracao(DemonstracaoDoPortal portal, DemonstracaoDaComunidade comunidade, DemonstracaoDasMensagens mensagens,
			PasswordEncoder encoder) {
		this.portal = portal;
		this.comunidade = comunidade;
		this.mensagens = mensagens;
		this.encoder = encoder;
	}

	Demonstracao textos() {
		return textos;
	}

	/** Tira as contas dos revisores e os colegas, com tudo o que é deles. */
	void desmontar(List<Guardada> contas) {
		contas.stream().map(Guardada::contaId).filter(id -> id != null).forEach(portal::excluir);
		portal.doDominio(Demonstracao.DOS_COLEGAS).values().forEach(portal::excluir);
	}

	/** Cria a conta de um papel, com o estudo dela. O que ela fez na comunidade e nas mensagens entra em {@link #completar}. */
	long criar(Guardada g, Instant agora) {
		Demonstracao.Conta textosDela = textos.conta(g.papel());
		boolean chegouAgora = g.papel() == Papel.NOVA;
		Instant desde = chegouAgora ? agora : agora.minus(Duration.ofDays(DIAS_DE_CASA));
		if (g.papel() == Papel.MENTOR) {
			portal.mentor(g.nome(), textos.especialidadeDoMentor(), g.email(), agora);
		}
		long conta = portal.criar(new Conta(g.email(), g.nome(), g.hash(), g.papel() == Papel.MENTOR, !chegouAgora, desde, null));
		if (textosDela.perfil() != null) {
			comunidade.entrar(new Pessoa(conta, g.nome()), textosDela.perfil(), desde.plus(Duration.ofHours(2)));
			mensagens.ligar(conta, desde.plus(Duration.ofHours(3)));
		}
		if (textosDela.estudo() != null) {
			portal.estudar(conta, g.nome(), textosDela.estudo(), 0, agora);
		}
		return conta;
	}

	/**
	 * Completa a demonstração com as contas dos revisores que existem agora: cria os colegas que faltam e escreve as conversas, as perguntas
	 * e as mensagens que ainda não estão lá. O que já existe fica como está.
	 */
	void completar(Map<Papel, Long> contas, List<Guardada> guardadas, Instant agora) {
		Guardada mentor = guardadas.stream().filter(g -> g.papel() == Papel.MENTOR).findFirst().orElseThrow();
		long cadastro = portal.mentor(mentor.nome(), textos.especialidadeDoMentor(), mentor.email(), agora);
		Map<String, Long> colegas = colegas(agora);
		Map<String, Pessoa> pessoas = new HashMap<>();
		textos.colegas().forEach(c -> pessoas.put(c.chave(), new Pessoa(colegas.get(c.chave()), c.nome())));
		guardadas.stream()
			.filter(g -> g.papel() != Papel.NOVA && contas.containsKey(g.papel()))
			.forEach(g -> pessoas.put(g.papel().name(), new Pessoa(contas.get(g.papel()), g.nome())));

		List<ComAulas> conteudos = portal.conteudos();
		var elenco = new Elenco(pessoas, Papel.MENTOR.name(), cadastro, mentor.nome());
		comunidade.conversar(textos.conversas(), elenco, conteudos, agora);
		comunidade.perguntar(textos.perguntas(), elenco, conteudos, agora);
		mensagens.tirarAsQueSobraram(Demonstracao.DOS_COLEGAS);
		if (contas.containsKey(Papel.PRINCIPAL)) {
			mensagens.conversar(contas.get(Papel.PRINCIPAL), textos.mensagens(), colegas, conteudos, agora);
		}
	}

	/** Os colegas, pela chave de cada um. Ninguém entra com essas contas: a senha é um sorteio que não fica em lugar nenhum. */
	private Map<String, Long> colegas(Instant agora) {
		Map<String, Long> porEmail = portal.doDominio(Demonstracao.DOS_COLEGAS);
		Map<String, Long> colegas = new HashMap<>();
		String semDono = null;
		for (int i = 0; i < textos.colegas().size(); i++) {
			Colega c = textos.colegas().get(i);
			Long conta = porEmail.get(c.email());
			if (conta == null) {
				semDono = semDono == null ? encoder.encode(UUID.randomUUID().toString()) : semDono;
				Instant desde = agora.minus(Duration.ofDays(DIAS_DE_CASA + i));
				conta = portal.criar(new Conta(c.email(), c.nome(), semDono, false, true, desde, agora.minus(Duration.ofHours(c.estudo().ultimaHa()))));
				comunidade.entrar(new Pessoa(conta, c.nome()), c.perfil(), desde.plus(Duration.ofHours(1)));
				mensagens.ligar(conta, desde.plus(Duration.ofHours(1)));
				portal.estudar(conta, c.nome(), c.estudo(), i + 1, agora);
			}
			colegas.put(c.chave(), conta);
		}
		return colegas;
	}

	void perguntaDaSemana() {
		comunidade.perguntaDaSemana();
	}

}
