package br.com.diagnosticolider.comunidade;

import java.time.Instant;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma pergunta ao mentor, feita numa aula (o conteúdo pelo endereço e a aula pelo id do portal, "a" + id). Todos que
 * assistem a aula veem, sem nome e sem empresa; comunidade guarda de onde veio, só para a equipe. O "Eu também" o
 * banco reconta ({@link ConsultasDasPerguntas}). respostaId: a resposta do mentor (nula: ainda sem resposta).
 */
@Entity
@Table(name = "comunidade_pergunta")
@DynamicUpdate
class PerguntaDaAula {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(nullable = false, length = 24)
	private String comunidade;

	@Column(nullable = false, length = 120)
	private String conteudo;

	@Column(nullable = false, length = 40)
	private String aula;

	@Column(nullable = false, length = 600)
	private String texto;

	@Column(name = "no_video")
	private Integer noVideo;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "eu_tambem", nullable = false)
	private int euTambem;

	@Column(name = "resposta_id")
	private Long respostaId;

	@Column(name = "apagada_em")
	private Instant apagadaEm;

	@Column(nullable = false)
	private String busca;

	protected PerguntaDaAula() {
	}

	PerguntaDaAula(Long contaId, String comunidade, String conteudo, String aula, String texto, Integer noVideo, String busca,
			Instant agora) {
		this.contaId = contaId;
		this.comunidade = comunidade;
		this.conteudo = conteudo;
		this.aula = aula;
		this.texto = texto;
		this.noVideo = noVideo;
		this.busca = busca;
		this.criadoEm = agora;
	}

	/** Quem perguntou apagou (só sem resposta): some para todos. */
	void apagar(Instant agora) {
		if (apagadaEm == null) {
			apagadaEm = agora;
		}
	}

	/** O mentor respondeu (a mesma resposta pode cobrir outras perguntas da aula). */
	void responder(Long resposta) {
		respostaId = resposta;
	}

	boolean respondida() {
		return respostaId != null;
	}

	boolean visivel() {
		return apagadaEm == null;
	}

	/** É da mesma aula (o mesmo conteúdo e a mesma aula). */
	boolean mesmaAula(PerguntaDaAula outra) {
		return conteudo.equals(outra.conteudo) && aula.equals(outra.aula);
	}

	Long getId() {
		return id;
	}

	Long getContaId() {
		return contaId;
	}

	String getComunidade() {
		return comunidade;
	}

	String getConteudo() {
		return conteudo;
	}

	String getAula() {
		return aula;
	}

	String getTexto() {
		return texto;
	}

	Integer getNoVideo() {
		return noVideo;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

	int getEuTambem() {
		return euTambem;
	}

	Long getRespostaId() {
		return respostaId;
	}

	Instant getApagadaEm() {
		return apagadaEm;
	}

	String getBusca() {
		return busca;
	}

}
