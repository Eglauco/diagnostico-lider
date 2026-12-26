package br.com.diagnosticolider.comunidade;

import java.time.Instant;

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
 * A resposta a uma pergunta (ou a várias parecidas da mesma aula): fica embaixo delas. Desde a V56, quem responde assina:
 * o mentor (autor MENTOR, com o nome e a foto do cadastro dele) ou a equipe do painel (EQUIPE). respondidaPor: quem
 * escreveu (na equipe, o id e o nome do usuário, só para o histórico do painel).
 */
@Entity
@Table(name = "comunidade_resposta_do_mentor")
@DynamicUpdate
class RespostaDoMentor {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	/** Nulo, como a aula, só na resposta a perguntas feitas fora de uma aula. */
	@Column(length = 120)
	private String conteudo;

	@Column(length = 40)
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

	/** MENTOR: assina o mentor; EQUIPE: a equipe da plataforma. */
	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private DestinoDaPergunta autor = DestinoDaPergunta.EQUIPE;

	/** O cadastro do mentor (nulo se ele saiu do catálogo: o nome fica). */
	@Column(name = "mentor_id")
	private Long mentorId;

	@Column(name = "mentor_nome", length = 120)
	private String mentorNome;

	/** Quantos tocaram em "Resolveu minha dúvida" (o banco reconta). */
	@Column(nullable = false)
	private int resolveu;

	protected RespostaDoMentor() {
	}

	/** A resposta da equipe do painel. */
	RespostaDoMentor(String conteudo, String aula, String texto, Instant agora, Long usuarioId, String usuarioNome) {
		this.conteudo = conteudo;
		this.aula = aula;
		this.texto = texto;
		this.respondidaEm = agora;
		this.respondidaPorId = usuarioId;
		this.respondidaPor = usuarioNome;
	}

	/** A resposta do próprio mentor. */
	static RespostaDoMentor doMentor(String conteudo, String aula, String texto, Instant agora, long mentorId, String mentorNome) {
		RespostaDoMentor r = new RespostaDoMentor(conteudo, aula, texto, agora, null, mentorNome);
		r.autor = DestinoDaPergunta.MENTOR;
		r.mentorId = mentorId;
		r.mentorNome = mentorNome;
		return r;
	}

	/** Quem respondeu corrigiu o texto (quem perguntou não é avisado de novo). */
	void corrigir(String novo, Instant agora, String usuarioNome) {
		texto = novo;
		editadaEm = agora;
		editadaPor = usuarioNome;
	}

	boolean doMentor() {
		return autor == DestinoDaPergunta.MENTOR;
	}

	Long getMentorId() {
		return mentorId;
	}

	String getMentorNome() {
		return mentorNome;
	}

	int getResolveu() {
		return resolveu;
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
