package br.com.diagnosticolider.revisores;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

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
 * Monta os dados da demonstração, na transação de quem chama: a conta dos revisores, os colegas inventados e o que eles fizeram. Cada parte
 * do sistema escreve o que é dela (o portal, a comunidade e as mensagens); aqui fica só quem faz o quê.
 */
@Component
class MontadorDaDemonstracao {

	/** Há quantos dias a conta existe. Os colegas chegaram antes. */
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

	/** Tira a conta dos revisores (nula: ela já saiu) e os colegas, com tudo o que é deles. */
	void desmontar(Long conta) {
		if (conta != null) {
			portal.excluir(conta);
		}
		portal.doDominio(Demonstracao.DOS_COLEGAS).values().forEach(portal::excluir);
	}

	/**
	 * Cria a conta dos revisores com tudo o que ela tem e completa a demonstração em volta dela: os colegas, as conversas, as perguntas e as
	 * mensagens. O que já existe fica como está, e entra só o que falta (os colegas continuam lá quando a conta volta de uma exclusão).
	 */
	long montar(Guardada g, Instant agora) {
		Demonstracao.Conta dela = textos.conta();
		Instant desde = agora.minus(Duration.ofDays(DIAS_DE_CASA));
		long mentor = portal.mentor(g.nome(), g.email(), agora);
		long conta = portal.criar(new Conta(g.email(), g.nome(), g.hash(), false, true, desde, null));
		var revisor = new Pessoa(conta, g.nome(), mentor);
		comunidade.entrar(revisor, dela.perfil(), desde.plus(Duration.ofHours(2)));
		mensagens.ligar(conta, desde.plus(Duration.ofHours(3)));
		portal.estudar(conta, g.nome(), dela.estudo(), 0, agora);

		Map<String, Pessoa> pessoas = colegas(agora);
		Map<String, Long> colegas = pessoas.entrySet().stream().collect(Collectors.toMap(Map.Entry::getKey, e -> e.getValue().conta()));
		pessoas.put(Demonstracao.REVISOR, revisor);
		List<ComAulas> conteudos = naOrdemDosTextos(portal.conteudos());
		comunidade.conversar(textos.conversas(), new Elenco(pessoas), conteudos, agora);
		comunidade.perguntar(textos.perguntas(), new Elenco(pessoas), conteudos, agora);
		mensagens.tirarAsQueSobraram(Demonstracao.DOS_COLEGAS);
		mensagens.conversar(conta, textos.mensagens(), colegas, conteudos, agora);
		return conta;
	}

	/** Primeiro os conteúdos de que os textos falam (uma dúvida de feedback fica na aula de feedback), e depois os outros que estão no ar. */
	private List<ComAulas> naOrdemDosTextos(List<ComAulas> noAr) {
		List<String> dosTextos = textos.conteudos();
		return noAr.stream()
			.sorted(Comparator.comparingInt((ComAulas c) -> dosTextos.contains(c.slug()) ? dosTextos.indexOf(c.slug()) : dosTextos.size()))
			.toList();
	}

	/** Os colegas, pela chave de cada um. Ninguém entra com essas contas: a senha é um sorteio que não fica em lugar nenhum. */
	private Map<String, Pessoa> colegas(Instant agora) {
		Map<String, Long> porEmail = portal.doDominio(Demonstracao.DOS_COLEGAS);
		Map<String, Pessoa> colegas = new HashMap<>();
		String semDono = null;
		for (int i = 0; i < textos.colegas().size(); i++) {
			Colega c = textos.colegas().get(i);
			Long mentor = c.mentor() ? portal.mentor(c.nome(), c.email(), agora) : null;
			Long conta = porEmail.get(c.email());
			if (conta == null) {
				semDono = semDono == null ? encoder.encode(UUID.randomUUID().toString()) : semDono;
				conta = criar(c, mentor, i + 1, semDono, agora);
			}
			colegas.put(c.chave(), new Pessoa(conta, c.nome(), mentor));
		}
		return colegas;
	}

	/** vez: o lugar do colega na lista, a partir de 1. Cada um chegou um dia antes do outro e começou a estudar por um conteúdo. */
	private long criar(Colega c, Long mentor, int vez, String hash, Instant agora) {
		Instant desde = agora.minus(Duration.ofDays(DIAS_DE_CASA + vez));
		Instant acessou = c.estudo() == null ? null : agora.minus(Duration.ofHours(c.estudo().ultimaHa()));
		long conta = portal.criar(new Conta(c.email(), c.nome(), hash, c.mentor(), true, desde, acessou));
		comunidade.entrar(new Pessoa(conta, c.nome(), mentor), c.perfil(), desde.plus(Duration.ofHours(1)));
		mensagens.ligar(conta, desde.plus(Duration.ofHours(1)));
		if (c.estudo() != null) {
			portal.estudar(conta, c.nome(), c.estudo(), vez, agora);
		}
		return conta;
	}

	void perguntaDaSemana() {
		comunidade.perguntaDaSemana();
	}

}
