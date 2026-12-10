package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma tentativa da avaliação de um módulo: corrigida no servidor, com o tempo, o aparelho e as respostas
 * (o JSON de {@link TentativasNoPortal.Resposta}, na ordem das perguntas). Não muda depois de gravada.
 */
@Entity
@Table(name = "portal_tentativa")
class TentativaPortal {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(nullable = false)
	private UUID chave;

	@Column(nullable = false, length = 120)
	private String conteudo;

	@Column(nullable = false)
	private int modulo;

	@Column(name = "iniciada_em", nullable = false)
	private Instant iniciadaEm;

	@Column(name = "terminada_em", nullable = false)
	private Instant terminadaEm;

	@Column(nullable = false)
	private int acertos;

	@Column(nullable = false)
	private int total;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private UsoNoPortal.Aparelho aparelho;

	@Column(nullable = false, columnDefinition = "text")
	private String respostas;

	protected TentativaPortal() {
	}

	TentativaPortal(Long contaId, UUID chave, String conteudo, int modulo, Instant iniciadaEm, Instant terminadaEm,
			int acertos, int total, UsoNoPortal.Aparelho aparelho, String respostas) {
		this.contaId = contaId;
		this.chave = chave;
		this.conteudo = conteudo;
		this.modulo = modulo;
		this.iniciadaEm = iniciadaEm;
		this.terminadaEm = terminadaEm;
		this.acertos = acertos;
		this.total = total;
		this.aparelho = aparelho;
		this.respostas = respostas;
	}

	Long getId() {
		return id;
	}

	Long getContaId() {
		return contaId;
	}

	String getConteudo() {
		return conteudo;
	}

	int getModulo() {
		return modulo;
	}

	Instant getIniciadaEm() {
		return iniciadaEm;
	}

	Instant getTerminadaEm() {
		return terminadaEm;
	}

	int getAcertos() {
		return acertos;
	}

	int getTotal() {
		return total;
	}

	UsoNoPortal.Aparelho getAparelho() {
		return aparelho;
	}

	String getRespostas() {
		return respostas;
	}

}
