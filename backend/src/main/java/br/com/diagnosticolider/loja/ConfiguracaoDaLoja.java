package br.com.diagnosticolider.loja;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** A chave geral das trocas (uma linha só): a equipe liga depois de publicar o regulamento. */
@Entity
@Table(name = "loja_configuracao")
class ConfiguracaoDaLoja {

	static final int UNICA = 1;

	@Id
	private Integer id;

	@Column(name = "trocas_ligadas", nullable = false)
	private boolean trocasLigadas;

	@Column(name = "alterada_em")
	private Instant alteradaEm;

	@Column(name = "alterada_por", length = 120)
	private String alteradaPor;

	protected ConfiguracaoDaLoja() {
	}

	void ligarTrocas(boolean ligadas, Instant agora, String quem) {
		this.trocasLigadas = ligadas;
		this.alteradaEm = agora;
		this.alteradaPor = quem;
	}

	boolean isTrocasLigadas() {
		return trocasLigadas;
	}

	Instant getAlteradaEm() {
		return alteradaEm;
	}

	String getAlteradaPor() {
		return alteradaPor;
	}

}
