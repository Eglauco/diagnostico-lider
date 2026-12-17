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
 * A resposta do mentor, dada pela equipe do painel em nome dele: fica na aula, embaixo das perguntas que responde (uma
 * ou várias parecidas, da mesma aula). respondidaPor: quem da equipe respondeu (o id e o nome, para o histórico).
 */
@Entity
@Table(name = "comunidade_resposta_do_mentor")
@DynamicUpdate
class RespostaDoMentor {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = 120)
	private String conteudo;

	@Column(nullable = false, length = 40)
	private String aula;

	@Column(nullable = false, length = 4000)
	private String texto;

	@Column(name = "respondida_em", nullable = false)
	private Instant respondidaEm;

	@Column(name = "respondida_por_id")
	private Long respondidaPorId;

	@Column(name = "respondida_por", length = 120)
	private String respondidaPor;

	@Column(name = "editada_em")
	private Instant editadaEm;

	@Column(name = "editada_por", length = 120)
	private String editadaPor;

	protected RespostaDoMentor() {
	}

	RespostaDoMentor(String conteudo, String aula, String texto, Instant agora, Long usuarioId, String usuarioNome) {
		this.conteudo = conteudo;
		this.aula = aula;
		this.texto = texto;
		this.respondidaEm = agora;
		this.respondidaPorId = usuarioId;
		this.respondidaPor = usuarioNome;
	}

	/** A equipe corrigiu o texto (quem perguntou não é avisado de novo). */
	void corrigir(String novo, Instant agora, String usuarioNome) {
		texto = novo;
		editadaEm = agora;
		editadaPor = usuarioNome;
	}

	Long getId() {
		return id;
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

	Instant getRespondidaEm() {
		return respondidaEm;
	}

	Long getRespondidaPorId() {
		return respondidaPorId;
	}

	String getRespondidaPor() {
		return respondidaPor;
	}

	Instant getEditadaEm() {
		return editadaEm;
	}

	String getEditadaPor() {
		return editadaPor;
	}

}
