package br.com.diagnosticolider.portal;

import java.time.Duration;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Um aparelho conectado ao portal: vale 30 dias desde o último uso. Só o hash do token fica no banco. */
@Entity
@Table(name = "portal_acesso")
class AcessoPortal {

	private static final int MAXIMO_APARELHO = 120;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(name = "token_hash", nullable = false, length = 64)
	private String tokenHash;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "usado_em", nullable = false)
	private Instant usadoEm;

	@Column(name = "expira_em", nullable = false)
	private Instant expiraEm;

	@Column(name = "encerrado_em")
	private Instant encerradoEm;

	@Column(length = MAXIMO_APARELHO)
	private String aparelho;

	/** Entrou pelo app (V52): o token vai no cabeçalho Authorization e vale mais tempo. */
	@Column(name = "pelo_app", nullable = false)
	private boolean peloApp;

	protected AcessoPortal() {
	}

	AcessoPortal(Long contaId, String tokenHash, Instant agora, Duration validade, String aparelho) {
		this(contaId, tokenHash, agora, validade, aparelho, false);
	}

	AcessoPortal(Long contaId, String tokenHash, Instant agora, Duration validade, String aparelho, boolean peloApp) {
		this.peloApp = peloApp;
		this.contaId = contaId;
		this.tokenHash = tokenHash;
		this.criadoEm = agora;
		this.usadoEm = agora;
		this.expiraEm = agora.plus(validade);
		this.aparelho = aparelho == null ? null : aparelho.substring(0, Math.min(aparelho.length(), MAXIMO_APARELHO));
	}

	boolean valido(Instant agora) {
		return encerradoEm == null && agora.isBefore(expiraEm);
	}

	/** Usar estende o prazo. Devolve true quando estendeu (aí o cookie também é renovado). */
	boolean usar(Instant agora, Duration validade, Duration intervalo) {
		if (Duration.between(usadoEm, agora).compareTo(intervalo) < 0) {
			return false;
		}
		usadoEm = agora;
		expiraEm = agora.plus(validade);
		return true;
	}

	void encerrar(Instant agora) {
		encerradoEm = agora;
	}

	Long getId() {
		return id;
	}

	Long getContaId() {
		return contaId;
	}

	boolean isPeloApp() {
		return peloApp;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

}
