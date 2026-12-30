package br.com.diagnosticolider.loja;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma opção da troca: uma turma ou um horário de uma experiência com mentor (início, vagas e o link da
 * sala). Inativa, sai da escolha; os pedidos feitos com ela ficam.
 */
@Entity
@Table(name = "loja_opcao")
class OpcaoDoItem {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "item_id", nullable = false)
	private Long itemId;

	@Column(nullable = false)
	private int ordem;

	@Column(length = 120)
	private String rotulo;

	@Column(length = 160)
	private String detalhe;

	private Instant inicio;

	private Integer vagas;

	@Column(name = "link_da_sala", length = 500)
	private String linkDaSala;

	@Column(nullable = false)
	private boolean ativa;

	/** Quando a equipe cancelou a turma (nulo: não cancelou). */
	@Column(name = "cancelada_em")
	private Instant canceladaEm;

	/** O motivo do cancelamento, como os líderes receberam. */
	@Column(length = 300)
	private String motivo;

	protected OpcaoDoItem() {
	}

	OpcaoDoItem(Long itemId, int ordem) {
		this.itemId = itemId;
		this.ordem = ordem;
		this.ativa = true;
	}

	void atualizar(String rotulo, String detalhe, Instant inicio, Integer vagas, String linkDaSala, boolean ativa) {
		this.rotulo = rotulo;
		this.detalhe = detalhe;
		this.inicio = inicio;
		this.vagas = vagas;
		this.linkDaSala = linkDaSala;
		this.ativa = ativa;
	}

	/** A turma não vai acontecer: sai da escolha e fica no histórico, com o motivo. */
	void cancelar(Instant agora, String motivo) {
		this.ativa = false;
		this.canceladaEm = agora;
		this.motivo = motivo;
	}

	Long getId() {
		return id;
	}

	Long getItemId() {
		return itemId;
	}

	int getOrdem() {
		return ordem;
	}

	String getRotulo() {
		return rotulo;
	}

	String getDetalhe() {
		return detalhe;
	}

	Instant getInicio() {
		return inicio;
	}

	Integer getVagas() {
		return vagas;
	}

	String getLinkDaSala() {
		return linkDaSala;
	}

	boolean isAtiva() {
		return ativa;
	}

	boolean isTurma() {
		return inicio != null;
	}

	/** Um horário de uma pessoa só com o mentor. */
	boolean isASos() {
		return vagas != null && vagas == 1;
	}

	Instant getCanceladaEm() {
		return canceladaEm;
	}

	String getMotivo() {
		return motivo;
	}

}
