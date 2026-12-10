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

/** Uma visita ao portal: do primeiro sinal ao último (30 minutos sem sinal começam outra). */
@Entity
@Table(name = "portal_visita")
class VisitaPortal {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(nullable = false)
	private Instant inicio;

	@Column(nullable = false)
	private Instant fim;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private UsoNoPortal.Aparelho aparelho;

	/** O tempo assistido dentro da visita. */
	@Column(nullable = false)
	private int segundos;

	protected VisitaPortal() {
	}

	/** Começa com o primeiro sinal: o tempo que ele trouxe já conta (a visita começou antes dele). */
	VisitaPortal(Long contaId, Instant agora, UsoNoPortal.Aparelho aparelho, int segundos) {
		this.contaId = contaId;
		this.inicio = agora.minusSeconds(segundos);
		this.fim = agora;
		this.aparelho = aparelho;
		this.segundos = segundos;
	}

	void estender(Instant agora, int assistidos) {
		if (agora.isAfter(fim)) {
			fim = agora;
		}
		segundos += assistidos;
	}

	Long getContaId() {
		return contaId;
	}

	Instant getInicio() {
		return inicio;
	}

	Instant getFim() {
		return fim;
	}

	UsoNoPortal.Aparelho getAparelho() {
		return aparelho;
	}

	int getSegundos() {
		return segundos;
	}

}
