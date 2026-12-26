package br.com.diagnosticolider.revisores;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.portal.DemonstracaoDoPortal;
import br.com.diagnosticolider.revisores.BancoDosRevisores.Guardada;
import br.com.diagnosticolider.revisores.RevisoresDtos.ContaDoRevisor;
import br.com.diagnosticolider.revisores.RevisoresDtos.Revisores;
import br.com.diagnosticolider.revisores.RevisoresDtos.Situacao;

/**
 * As contas de demonstração dos revisores da App Store e do Google Play. A equipe as cria no painel, com uma senha só para as três, e os
 * dados já vêm prontos. São contas como as outras, com as mesmas telas e as mesmas regras: o que muda é que tudo o que elas fazem fica com
 * as contas de teste, fora dos números e longe dos líderes de verdade. O revisor pode até excluir a conta, de verdade: ela volta sozinha
 * minutos depois, com a mesma senha.
 */
@Service
class ContasDosRevisores {

	private static final Logger log = LoggerFactory.getLogger(ContasDosRevisores.class);

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private static final SecureRandom ACASO = new SecureRandom();

	/** Só letras e números: o revisor digita a senha num celular, com o teclado dele. */
	private static final Pattern SENHA = Pattern.compile("(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{12,64}");

	/** Quantos dias antes da virada do mês o painel lembra de refazer os dados. */
	private static final int LEMBRAR_ANTES = 7;

	private final BancoDosRevisores banco;

	private final MontadorDaDemonstracao montador;

	private final DemonstracaoDoPortal portal;

	private final PasswordEncoder encoder;

	private final TransactionTemplate transacao;

	private final Clock clock;

	ContasDosRevisores(BancoDosRevisores banco, MontadorDaDemonstracao montador, DemonstracaoDoPortal portal, PasswordEncoder encoder,
			TransactionTemplate transacao, Clock clock) {
		this.banco = banco;
		this.montador = montador;
		this.portal = portal;
		this.encoder = encoder;
		this.transacao = transacao;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ o painel

	Revisores ver() {
		return transacao.execute(s -> como(banco.todas()));
	}

	/** Cria as três contas, já com os dados. */
	Revisores criar(String senha) {
		String hash = encoder.encode(conferida(senha));
		transacao.executeWithoutResult(s -> {
			banco.travar();
			if (!banco.todas().isEmpty()) {
				throw RegraNegocioException.conflito("As contas dos revisores já existem. Atualize a página.");
			}
			String codigo = "%06d".formatted(ACASO.nextInt(1_000_000));
			montador.textos().contas().forEach(c -> banco.inserir(c.papel(), c.email(), c.nome(), hash, codigo));
			montar(banco.todas());
		});
		log.info("Contas dos revisores das lojas criadas.");
		return prontas();
	}

	/** Uma senha nova para as três. Quem estava conectado entra de novo. */
	Revisores trocarSenha(String senha) {
		String hash = encoder.encode(conferida(senha));
		transacao.executeWithoutResult(s -> {
			banco.travar();
			List<Guardada> contas = criadas();
			banco.trocarSenha(hash);
			contas.stream().map(Guardada::contaId).filter(id -> id != null).forEach(id -> portal.trocarSenha(id, hash, clock.instant()));
		});
		return ver();
	}

	/** Apaga as três contas e os colegas inventados, e faz tudo de novo com as datas de hoje. A senha e o código continuam os mesmos. */
	Revisores refazer() {
		transacao.executeWithoutResult(s -> {
			banco.travar();
			montar(criadas());
		});
		log.info("Dados das contas dos revisores das lojas refeitos.");
		return prontas();
	}

	// ------------------------------------------------------------------ a volta de quem foi excluída

	/** O revisor testou a exclusão: a conta volta, com o mesmo e-mail e a mesma senha, depois do prazo que ele tem para ver que ela saiu. */
	void trazerDeVolta() {
		if (!banco.algumaPorVoltar(clock.instant())) {
			return;
		}
		List<Papel> voltaram = transacao.execute(s -> {
			banco.travar();
			Instant agora = clock.instant();
			List<Guardada> contas = banco.todas();
			Map<Papel, Long> ids = ids(contas);
			List<Papel> estas = new ArrayList<>();
			for (Guardada g : contas) {
				if (g.contaId() == null && (g.refazerEm() == null || !g.refazerEm().isAfter(agora))) {
					ids.put(g.papel(), criar(g, agora));
					estas.add(g.papel());
				}
			}
			if (!estas.isEmpty()) {
				montador.completar(ids, contas, agora);
			}
			return estas;
		});
		if (voltaram != null && !voltaram.isEmpty()) {
			log.info("Conta de revisor que tinha sido excluída voltou: {}", voltaram);
		}
	}

	// ------------------------------------------------------------------ apoio

	private void montar(List<Guardada> contas) {
		Instant agora = clock.instant();
		montador.desmontar(contas);
		Map<Papel, Long> ids = new EnumMap<>(Papel.class);
		contas.forEach(g -> ids.put(g.papel(), criar(g, agora)));
		montador.completar(ids, contas, agora);
	}

	private long criar(Guardada g, Instant agora) {
		long conta = montador.criar(g, agora);
		banco.feita(g.papel(), conta, agora);
		return conta;
	}

	/** Depois de montar: a Pergunta de segunda da comunidade de teste, se faltar. Sem ela, os dados já servem. */
	private Revisores prontas() {
		try {
			montador.perguntaDaSemana();
		}
		catch (RuntimeException e) {
			log.warn("As contas dos revisores estão prontas, mas a Pergunta de segunda não saiu na comunidade de teste", e);
		}
		return ver();
	}

	private List<Guardada> criadas() {
		List<Guardada> contas = banco.todas();
		if (contas.isEmpty()) {
			throw RegraNegocioException.conflito("Crie as contas dos revisores primeiro.");
		}
		return contas;
	}

	private static Map<Papel, Long> ids(List<Guardada> contas) {
		Map<Papel, Long> ids = new EnumMap<>(Papel.class);
		contas.stream().filter(g -> g.contaId() != null).forEach(g -> ids.put(g.papel(), g.contaId()));
		return ids;
	}

	private static String conferida(String senha) {
		if (senha == null || !SENHA.matcher(senha).matches()) {
			throw new RegraNegocioException("Use de 12 a 64 letras e números, sem espaços nem símbolos.").noCampo("senha");
		}
		return senha;
	}

	private Revisores como(List<Guardada> guardadas) {
		Instant agora = clock.instant();
		List<ContaDoRevisor> contas = new ArrayList<>();
		for (Demonstracao.Conta c : montador.textos().contas()) {
			Guardada g = guardadas.stream().filter(x -> x.papel() == c.papel()).findFirst().orElse(null);
			contas.add(g == null ? new ContaDoRevisor(c.papel(), c.titulo(), c.nome(), c.email(), Situacao.NAO_CRIADA, null, null, null, List.of())
					: conta(c, g, agora));
		}
		return new Revisores(!guardadas.isEmpty(), guardadas.isEmpty() ? null : guardadas.getFirst().codigo(), contas, aviso(guardadas, agora));
	}

	private ContaDoRevisor conta(Demonstracao.Conta c, Guardada g, Instant agora) {
		if (g.contaId() == null) {
			return new ContaDoRevisor(g.papel(), c.titulo(), g.nome(), g.email(), Situacao.VOLTA, g.refazerEm() == null ? agora : g.refazerEm(), null,
					g.feitaEm(), List.of());
		}
		return new ContaDoRevisor(g.papel(), c.titulo(), g.nome(), g.email(), Situacao.PRONTA, null, g.ultimoAcesso(), g.feitaEm(), resumo(g, agora));
	}

	private List<String> resumo(Guardada g, Instant agora) {
		if (g.papel() == Papel.NOVA) {
			return List.of("Sem nada preenchido: mostra o primeiro acesso");
		}
		Instant comecoDoMes = agora.atZone(Datas.FUSO).toLocalDate().withDayOfMonth(1).atStartOfDay(Datas.FUSO).toInstant();
		BancoDosRevisores.Numeros n = banco.numeros(g.contaId(), comecoDoMes);
		if (g.papel() == Papel.MENTOR) {
			return List.of(quantos(n.esperando(), "pergunta esperando resposta", "perguntas esperando resposta"),
					quantos(n.respondidas(), "pergunta já respondida", "perguntas já respondidas"),
					quantos(n.noMural(), "publicação na comunidade", "publicações na comunidade"));
		}
		return List.of(quantos(n.certificados(), "conteúdo concluído, com certificado", "conteúdos concluídos, com certificado"),
				quantos(n.pontos(), "ponto no ranking do mês", "pontos no ranking do mês"),
				quantos(n.noMural(), "publicação na comunidade", "publicações na comunidade"),
				quantos(n.perguntas(), "pergunta nas aulas", "perguntas nas aulas"),
				quantos(n.conversas(), "conversa nas mensagens", "conversas nas mensagens"));
	}

	private static String quantos(int n, String um, String varios) {
		return Numeros.milhar(n) + " " + (n == 1 ? um : varios);
	}

	/** O ranking recomeça no dia 1º: dados feitos no mês passado deixam a conta sem pontos no do mês. */
	private static String aviso(List<Guardada> guardadas, Instant agora) {
		Instant feitaEm = guardadas.stream().map(Guardada::feitaEm).filter(f -> f != null).min(Instant::compareTo).orElse(null);
		if (feitaEm == null) {
			return null;
		}
		LocalDate hoje = agora.atZone(Datas.FUSO).toLocalDate();
		if (YearMonth.from(feitaEm.atZone(Datas.FUSO)).isBefore(YearMonth.from(hoje))) {
			return "O ranking recomeçou no dia 1º, e a conta está vazia nele. Refaça os dados antes de enviar o app para a revisão.";
		}
		LocalDate virada = hoje.withDayOfMonth(1).plusMonths(1);
		if (Duration.between(hoje.atStartOfDay(), virada.atStartOfDay()).toDays() <= LEMBRAR_ANTES) {
			return "O ranking recomeça no dia 1º. Refaça os dados em " + virada.getMonth().getDisplayName(TextStyle.FULL, PT_BR)
					+ " para a conta não aparecer vazia.";
		}
		return null;
	}

}
