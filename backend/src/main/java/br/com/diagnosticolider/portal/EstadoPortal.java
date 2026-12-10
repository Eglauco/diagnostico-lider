package br.com.diagnosticolider.portal;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** O que a pessoa faz no portal (Minha lista, avaliações, onde parou e lembretes), no formato do front. */
@Entity
@Table(name = "portal_estado")
class EstadoPortal {

	@Id
	@Column(name = "conta_id")
	private Long contaId;

	@Column(nullable = false, length = 65536)
	private String dados;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected EstadoPortal() {
	}

	EstadoPortal(Long contaId, String dados, Instant agora) {
		this.contaId = contaId;
		this.dados = dados;
		this.atualizadoEm = agora;
	}

	void atualizar(String novos, Instant agora) {
		this.dados = novos;
		this.atualizadoEm = agora;
	}

	Long getContaId() {
		return contaId;
	}

	String getDados() {
		return dados;
	}

}
