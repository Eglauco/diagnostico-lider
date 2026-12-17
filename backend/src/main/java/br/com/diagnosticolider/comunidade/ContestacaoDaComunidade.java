package br.com.diagnosticolider.comunidade;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * O autor de uma publicação removida pediu para rever a decisão (uma vez por denúncia, até 24 horas depois dela). A
 * equipe decide em até 24 horas: RESTAURADO (a publicação volta) ou MANTIDO.
 */
@Entity
@Table(name = "comunidade_contestacao")
@DynamicUpdate
class ContestacaoDaComunidade {

	/** A equipe decide a contestação em até 24 horas. */
	static final Duration PRAZO = Duration.ofHours(24);

	enum Situacao {
		ABERTA, RESTAURADO, MANTIDO;

		/** Como a API escreve: "aberta", "restaurado" ou "mantido". */
		String naApi() {
			return name().toLowerCase(Locale.ROOT);
		}
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "denuncia_id", nullable = false, unique = true)
	private Long denunciaId;

	@Column(nullable = false, length = 1000)
	private String argumento;

	@Column(name = "criada_em", nullable = false)
	private Instant criadaEm;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private Situacao situacao;

	@Column(name = "decidida_em")
	private Instant decididaEm;

	@Column(name = "decidida_por_id")
	private Long decididaPorId;

	@Column(name = "decidida_por", length = 120)
	private String decididaPor;

	protected ContestacaoDaComunidade() {
	}

	ContestacaoDaComunidade(Long denunciaId, String argumento, Instant agora) {
		this.denunciaId = denunciaId;
		this.argumento = argumento;
		this.criadaEm = agora;
		this.situacao = Situacao.ABERTA;
	}

	void decidir(boolean restaurar, Instant agora, Long usuarioId, String usuarioNome) {
		situacao = restaurar ? Situacao.RESTAURADO : Situacao.MANTIDO;
		decididaEm = agora;
		decididaPorId = usuarioId;
		decididaPor = usuarioNome;
	}

	boolean aberta() {
		return situacao == Situacao.ABERTA;
	}

	/** Até quando a equipe decide. */
	Instant prazo() {
		return criadaEm.plus(PRAZO);
	}

	Long getId() {
		return id;
	}

	Long getDenunciaId() {
		return denunciaId;
	}

	String getArgumento() {
		return argumento;
	}

	Instant getCriadaEm() {
		return criadaEm;
	}

	Situacao getSituacao() {
		return situacao;
	}

	Instant getDecididaEm() {
		return decididaEm;
	}

	String getDecididaPor() {
		return decididaPor;
	}

}
