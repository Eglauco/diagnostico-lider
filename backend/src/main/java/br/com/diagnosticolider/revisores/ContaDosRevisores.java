package br.com.diagnosticolider.revisores;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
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
import br.com.diagnosticolider.revisores.RevisoresDtos.NoPainel;
import br.com.diagnosticolider.revisores.RevisoresDtos.Situacao;

/**
 * A conta de demonstração dos revisores da App Store e do Google Play: uma só, completa, de um líder que também é mentor. A equipe a cria no
 * painel, escolhe a senha, e os dados já vêm prontos. É uma conta como as outras, com as mesmas telas e as mesmas regras: o que muda é que
 * tudo o que ela faz fica com as contas de teste, fora dos números e longe dos líderes de verdade. O revisor pode até excluir a conta, de
 * verdade: ela volta sozinha minutos depois, com a mesma senha.
 */
@Service
class ContaDosRevisores {

	private static final Logger log = LoggerFactory.getLogger(ContaDosRevisores.class);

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

	ContaDosRevisores(BancoDosRevisores banco, MontadorDaDemonstracao montador, DemonstracaoDoPortal portal, PasswordEncoder encoder,
			TransactionTemplate transacao, Clock clock) {
		this.banco = banco;
		this.montador = montador;
		this.portal = portal;
		this.encoder = encoder;
		this.transacao = transacao;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ o painel

	NoPainel ver() {
		return transacao.execute(s -> noPainel(banco.guardada().orElse(null)));
	}

	/** Cria a conta, já com os dados. */
	NoPainel criar(String senha) {
		String hash = encoder.encode(conferida(senha));
		transacao.executeWithoutResult(s -> {
			banco.travar();
			if (banco.guardada().isPresent()) {
				throw RegraNegocioException.conflito("A conta dos revisores já existe. Atualize a página.");
			}
			Demonstracao.Conta c = montador.textos().conta();
			banco.inserir(c.email(), c.nome(), hash, "%06d".formatted(ACASO.nextInt(1_000_000)));
			montarDoZero(criada());
		});
		log.info("Conta dos revisores das lojas criada.");
		return pronta();
	}

	/** Uma senha nova. Quem estava conectado entra de novo. */
	NoPainel trocarSenha(String senha) {
		String hash = encoder.encode(conferida(senha));
		transacao.executeWithoutResult(s -> {
			banco.travar();
			Guardada g = criada();
			banco.trocarSenha(hash);
			if (g.contaId() != null) {
				portal.trocarSenha(g.contaId(), hash, clock.instant());
			}
		});
		return ver();
	}

	/** Apaga a conta e os colegas inventados, e faz tudo de novo com as datas de hoje. A senha e o código continuam os mesmos. */
	NoPainel refazer() {
		transacao.executeWithoutResult(s -> {
			banco.travar();
			montarDoZero(criada());
		});
		log.info("Dados da conta dos revisores das lojas refeitos.");
		return pronta();
	}

	// ------------------------------------------------------------------ a volta depois da exclusão

	/** O revisor testou a exclusão: a conta volta, com o mesmo e-mail e a mesma senha, depois do prazo que ele tem para ver que ela saiu. */
	void trazerDeVolta() {
		if (!podeVoltar(banco.guardada().orElse(null))) {
			return;
		}
		Boolean voltou = transacao.execute(s -> {
			banco.travar();
			// Outra instância pode ter chegado antes: quem espera a trava lê de novo.
			Guardada g = banco.guardada().orElse(null);
			if (!podeVoltar(g)) {
				return false;
			}
			montar(g);
			return true;
		});
		if (Boolean.TRUE.equals(voltou)) {
			log.info("A conta dos revisores, que tinha sido excluída, voltou.");
		}
	}

	private boolean podeVoltar(Guardada g) {
		return g != null && g.contaId() == null && (g.refazerEm() == null || !g.refazerEm().isAfter(clock.instant()));
	}

	// ------------------------------------------------------------------ apoio

	private void montarDoZero(Guardada g) {
		montador.desmontar(g.contaId());
		montar(g);
	}

	private void montar(Guardada g) {
		Instant agora = clock.instant();
		banco.feita(montador.montar(g, agora), agora);
	}

	/** Depois de montar: a Pergunta de segunda da comunidade de teste, se faltar. Sem ela, os dados já servem. */
	private NoPainel pronta() {
		try {
			montador.perguntaDaSemana();
		}
		catch (RuntimeException e) {
			log.warn("A conta dos revisores está pronta, mas a Pergunta de segunda não saiu na comunidade de teste", e);
		}
		return ver();
	}

	private Guardada criada() {
		return banco.guardada().orElseThrow(() -> RegraNegocioException.conflito("Crie a conta dos revisores primeiro."));
	}

	private static String conferida(String senha) {
		if (senha == null || !SENHA.matcher(senha).matches()) {
			throw new RegraNegocioException("Use de 12 a 64 letras e números, sem espaços nem símbolos.").noCampo("senha");
		}
		return senha;
	}

	private NoPainel noPainel(Guardada g) {
		if (g == null) {
			Demonstracao.Conta c = montador.textos().conta();
			return new NoPainel(Situacao.NAO_CRIADA, c.nome(), c.email(), null, null, null, null, List.of(), null);
		}
		Instant agora = clock.instant();
		if (g.contaId() == null) {
			return new NoPainel(Situacao.VOLTA, g.nome(), g.email(), g.codigo(), g.refazerEm() == null ? agora : g.refazerEm(), null, g.feitaEm(),
					List.of(), aviso(g.feitaEm(), agora));
		}
		return new NoPainel(Situacao.PRONTA, g.nome(), g.email(), g.codigo(), null, g.ultimoAcesso(), g.feitaEm(), resumo(g.contaId(), agora),
				aviso(g.feitaEm(), agora));
	}

	private List<String> resumo(long conta, Instant agora) {
		Instant comecoDoMes = agora.atZone(Datas.FUSO).toLocalDate().withDayOfMonth(1).atStartOfDay(Datas.FUSO).toInstant();
		BancoDosRevisores.Numeros n = banco.numeros(conta, comecoDoMes);
		return List.of(quantos(n.certificados(), "conteúdo concluído, com certificado", "conteúdos concluídos, com certificado"),
				quantos(n.pontos(), "ponto no ranking do mês", "pontos no ranking do mês"),
				quantos(n.noMural(), "publicação na comunidade", "publicações na comunidade"),
				quantos(n.conversas(), "conversa nas mensagens", "conversas nas mensagens"),
				quantos(n.perguntas(), "pergunta feita nas aulas", "perguntas feitas nas aulas"),
				quantos(n.esperando(), "pergunta das aulas para responder como mentor", "perguntas das aulas para responder como mentor"));
	}

	private static String quantos(int n, String um, String varios) {
		return Numeros.milhar(n) + " " + (n == 1 ? um : varios);
	}

	/** O ranking recomeça no dia 1º: dados feitos no mês passado deixam a conta sem pontos no do mês. */
	private static String aviso(Instant feitaEm, Instant agora) {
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
