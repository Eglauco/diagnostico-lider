package br.com.diagnosticolider.portal;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Um conteúdo que o gestor indicou a um líder da empresa (pelo e-mail de quem respondeu o diagnóstico). */
@Entity
@Table(name = "portal_indicacao")
class IndicacaoPortal {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	/** Nula: indicação do painel a um líder sem empresa. */
	@Column(name = "empresa_id")
	private Long empresaId;

	@Column(nullable = false)
	private String email;

	@Column(nullable = false, length = 120)
	private String conteudo;

	@Column(name = "indicada_por", nullable = false)
	private String indicadaPor;

	@Column(name = "indicada_em", nullable = false)
	private Instant indicadaEm;

	protected IndicacaoPortal() {
	}

	IndicacaoPortal(Long empresaId, String email, String conteudo, String por, Instant agora) {
		this.empresaId = empresaId;
		this.email = email;
		this.conteudo = conteudo;
		this.indicadaPor = por;
		this.indicadaEm = agora;
	}

	/** Indicar de novo traz a indicação para a frente (e fica com quem indicou por último). */
	void deNovo(String por, Instant agora) {
		this.indicadaPor = por;
		this.indicadaEm = agora;
	}

	/** Nula: indicação do painel a um líder sem empresa. */
	Long getEmpresaId() {
		return empresaId;
	}

	String getEmail() {
		return email;
	}

	String getConteudo() {
		return conteudo;
	}

	Instant getIndicadaEm() {
		return indicadaEm;
	}

}
