package br.com.diagnosticolider.portal;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** O código de 6 dígitos que chega no e-mail (criar o acesso ou trocar a senha). Só o hash fica no banco. */
@Entity
@Table(name = "portal_codigo")
class CodigoPortal {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private String email;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private FinalidadeCodigo finalidade;

	@Column(name = "codigo_hash", nullable = false, length = 64)
	private String codigoHash;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "expira_em", nullable = false)
	private Instant expiraEm;

	@Column(nullable = false)
	private int tentativas;

	@Column(name = "usado_em")
	private Instant usadoEm;

	protected CodigoPortal() {
	}

	CodigoPortal(String email, FinalidadeCodigo finalidade, String codigoHash, Instant criadoEm, Instant expiraEm) {
		this.email = email;
		this.finalidade = finalidade;
		this.codigoHash = codigoHash;
		this.criadoEm = criadoEm;
		this.expiraEm = expiraEm;
	}

	/** Ainda serve: não foi usado, não venceu e não passou do limite de tentativas. */
	boolean valido(Instant agora, int maximoTentativas) {
		return usadoEm == null && agora.isBefore(expiraEm) && tentativas < maximoTentativas;
	}

	void errou() {
		tentativas++;
	}

	void usar(Instant agora) {
		usadoEm = agora;
	}

	String getCodigoHash() {
		return codigoHash;
	}

	int getTentativas() {
		return tentativas;
	}

}
