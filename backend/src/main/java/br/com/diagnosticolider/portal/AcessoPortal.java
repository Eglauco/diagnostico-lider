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

	/** A equipe do painel: quando escolheu a empresa que vê no portal (nulo: ainda não escolheu). */
	@Column(name = "visao_em")
	private Instant visaoEm;

	/** A empresa que a equipe vê (nula com visaoEm preenchido: os líderes sem empresa). */
	@Column(name = "visao_empresa_id")
	private Long visaoEmpresaId;

	protected AcessoPortal() {
	}

	AcessoPortal(Long contaId, String tokenHash, Instant agora, Duration validade, String aparelho) {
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

	Long getContaId() {
		return contaId;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

	/** A equipe escolhe a empresa que vê neste aparelho (nula: os líderes sem empresa). */
	void verComo(Long empresaId, Instant agora) {
		visaoEm = agora;
		visaoEmpresaId = empresaId;
	}

	/** A equipe ainda não escolheu (ou a empresa escolhida sumiu): pede a escolha de novo. */
	void esquecerVisao() {
		visaoEm = null;
		visaoEmpresaId = null;
	}

	boolean escolheuVisao() {
		return visaoEm != null;
	}

	Long getVisaoEmpresaId() {
		return visaoEmpresaId;
	}

}
