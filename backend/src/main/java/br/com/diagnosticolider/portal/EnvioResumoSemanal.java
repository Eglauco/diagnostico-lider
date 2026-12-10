package br.com.diagnosticolider.portal;

import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.notificacao.Correio;
import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailEnviadoRepository;
import br.com.diagnosticolider.notificacao.EmailSender;
import br.com.diagnosticolider.notificacao.WebhookResendService;

/**
 * Envia o resumo semanal de uma conta, uma vez por semana: reserva a semana (duas rodadas ao mesmo tempo
 * não mandam dois e-mails), decide se sai, envia com o descadastro em um clique (RFC 8058) e anota o que
 * aconteceu. Quem devolve ou marca o resumo como spam para de receber.
 */
@Component
class EnvioResumoSemanal {

	private static final Logger log = LoggerFactory.getLogger(EnvioResumoSemanal.class);

	/** Quanto esperar antes de tentar de novo o que falhou (ou ficou "enviando" porque o servidor caiu). */
	static final Duration ESPERA = Duration.ofMinutes(30);

	/** O endereço que devolveu ou marcou spam no último e-mail não recebe o resumo. */
	private static final Set<EmailEnviado.Situacao> NAO_CHEGA = EnumSet.of(EmailEnviado.Situacao.DEVOLVIDO,
			EmailEnviado.Situacao.SPAM, EmailEnviado.Situacao.BLOQUEADO);

	/** PAROU: o provedor recusou por um motivo que vale para todos (cota, chave, domínio); a rodada para. */
	enum Resultado {
		ENVIADO, PULADO, FALHOU, PAROU, NADA
	}

	private final ResumoSemanalPortalRepository resumos;

	private final ContaPortalRepository contas;

	private final PortalService portal;

	private final ResumoSemanal resumo;

	private final AvisosDoPortal avisos;

	private final Correio correio;

	private final EmailEnviadoRepository emails;

	private final TransactionTemplate transacao;

	private final Clock clock;

	EnvioResumoSemanal(ResumoSemanalPortalRepository resumos, ContaPortalRepository contas, PortalService portal,
			ResumoSemanal resumo, AvisosDoPortal avisos, Correio correio, EmailEnviadoRepository emails,
			TransactionTemplate transacao, Clock clock) {
		this.resumos = resumos;
		this.contas = contas;
		this.portal = portal;
		this.resumo = resumo;
		this.avisos = avisos;
		this.correio = correio;
		this.emails = emails;
		this.transacao = transacao;
		this.clock = clock;
	}

	/** O resumo da semana (a segunda do envio) para uma conta. NADA: outra rodada já cuida dela. */
	Resultado processar(Long contaId, LocalDate semana) {
		Instant agora = clock.instant();
		Boolean reservou = transacao.execute(s -> resumos.reservar(contaId, semana, agora) == 1 || resumos.reservarDeNovo(contaId,
				semana, agora, ResumoSemanalPortal.TENTATIVAS, agora.minus(ESPERA)) == 1);
		if (!Boolean.TRUE.equals(reservou)) {
			return Resultado.NADA;
		}
		try {
			ContaPortal conta = contas.findById(contaId).orElse(null);
			if (conta == null || !conta.isAtiva()) {
				return pular(contaId, semana, ResumoSemanalPortal.Motivo.CONTA_INATIVA);
			}
			if (emails.findFirstByParaIgnoreCaseOrderByEnviadoEmDescIdDesc(conta.getEmail())
				.filter(e -> NAO_CHEGA.contains(e.getSituacao()))
				.isPresent()) {
				return pular(contaId, semana, ResumoSemanalPortal.Motivo.BLOQUEADO);
			}
			ResumoSemanal.Composicao c = resumo.compor(portal.pessoaDaConta(conta), semana, false);
			if (c.pular() != null) {
				return pular(contaId, semana, c.pular());
			}
			Long emailId = correio.enviar(mensagem(conta.getEmail(), c, "sua-semana-" + contaId + "-" + semana),
					new Correio.Origem(EmailEnviado.Tipo.SUA_SEMANA, null, null, null));
			anotar(contaId, semana, r -> r.enviado(emailId, clock.instant()));
			return Resultado.ENVIADO;
		}
		catch (EmailSender.FalhaEnvio e) {
			if (e.barraOsProximos()) {
				log.warn("O resumo semanal parou na conta {}: {}", contaId, e.getMessage());
				anotar(contaId, semana, r -> r.adiado(clock.instant()));
				return Resultado.PAROU;
			}
			return falhou(contaId, semana, e);
		}
		catch (RuntimeException e) {
			return falhou(contaId, semana, e);
		}
	}

	private Resultado falhou(Long contaId, LocalDate semana, RuntimeException e) {
		log.warn("O resumo semanal da conta {} não saiu: {}", contaId, e.getMessage());
		anotar(contaId, semana, r -> r.falhou(clock.instant()));
		return Resultado.FALHOU;
	}

	/**
	 * A mensagem com o texto puro, o descadastro em um clique (List-Unsubscribe e List-Unsubscribe-Post, o
	 * que o Gmail e o Yahoo pedem) e a chave de idempotência: tentar de novo não duplica o e-mail.
	 */
	static EmailSender.Mensagem mensagem(String para, ResumoSemanal.Composicao c, String chave) {
		// O List-Id separa o resumo dos e-mails essenciais (o código de acesso, o PDF) nos filtros de quem recebe.
		String dominio = Objects.requireNonNullElse(URI.create(c.descadastro()).getHost(), "localhost");
		Map<String, String> cabecalhos = Map.of("List-Unsubscribe", "<" + c.descadastro() + ">", "List-Unsubscribe-Post",
				"List-Unsubscribe=One-Click", "List-Id", "Sua semana <sua-semana." + dominio + ">");
		return new EmailSender.Mensagem(List.of(para), c.modelo().assunto(), c.html(), List.of(),
				new EmailSender.Extras(c.texto(), cabecalhos, chave));
	}

	/** O Resend avisou que o resumo voltou ou foi marcado como spam: o resumo para para esta pessoa. */
	@EventListener
	public void aoAtualizarEmail(WebhookResendService.EmailAtualizado email) {
		if (email.tipo() != EmailEnviado.Tipo.SUA_SEMANA) {
			return;
		}
		PreferenciaPortal.Origem por = switch (email.situacao()) {
			case SPAM -> PreferenciaPortal.Origem.SPAM;
			case DEVOLVIDO, BLOQUEADO -> PreferenciaPortal.Origem.DEVOLUCAO;
			default -> null;
		};
		if (por == null) {
			return;
		}
		try {
			resumos.findFirstByEmailId(email.id()).ifPresent(r -> avisos.desligarResumo(r.getContaId(), por));
		}
		catch (RuntimeException e) {
			log.warn("Não foi possível desligar o resumo semanal do e-mail {}", email.id(), e);
		}
	}

	private Resultado pular(Long contaId, LocalDate semana, ResumoSemanalPortal.Motivo motivo) {
		anotar(contaId, semana, r -> r.pulado(motivo, clock.instant()));
		return Resultado.PULADO;
	}

	private void anotar(Long contaId, LocalDate semana, Consumer<ResumoSemanalPortal> mudanca) {
		transacao.executeWithoutResult(s -> resumos.findByContaIdAndSemana(contaId, semana).ifPresent(mudanca));
	}

}
