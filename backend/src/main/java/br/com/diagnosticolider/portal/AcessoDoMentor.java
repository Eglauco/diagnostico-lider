package br.com.diagnosticolider.portal;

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
 * O acesso de um mentor ao portal e ao app (V56): qual e-mail entra como aquele mentor. A conta é a de sempre
 * (portal_conta); o papel vale enquanto este registro estiver ativo.
 */
@Entity
@Table(name = "mentor_acesso")
@DynamicUpdate
class AcessoDoMentor {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "mentor_id", nullable = false)
	private Long mentorId;

	@Column(nullable = false, length = 254)
	private String email;

	@Column(nullable = false)
	private boolean ativo = true;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Enumerated(EnumType.STRING)
	@Column(name = "aviso_por_email", nullable = false)
	private AvisoPorEmail avisoPorEmail = AvisoPorEmail.NA_HORA;

	/** As perguntas que chegaram até aqui não vão mais em e-mail nenhum. */
	@Column(name = "email_ate", nullable = false)
	private Instant emailAte;

	@Column(name = "email_em")
	private Instant emailEm;

	protected AcessoDoMentor() {
	}

	AcessoDoMentor(Long mentorId, String email, Instant agora) {
		this.mentorId = mentorId;
		this.email = email;
		this.criadoEm = agora;
		this.emailAte = agora;
	}

	void mudarEmail(String novo, Instant agora) {
		email = novo;
		emailAte = agora;
		emailEm = null;
	}

	/** Reativar não despeja as perguntas de quando estava fora. */
	void ativar(Instant agora) {
		ativo = true;
		emailAte = agora;
	}

	void desativar() {
		ativo = false;
	}

	void avisar(AvisoPorEmail como) {
		avisoPorEmail = como;
	}

	Long getId() {
		return id;
	}

	Long getMentorId() {
		return mentorId;
	}

	String getEmail() {
		return email;
	}

	boolean isAtivo() {
		return ativo;
	}

	AvisoPorEmail getAvisoPorEmail() {
		return avisoPorEmail;
	}

	Instant getEmailAte() {
		return emailAte;
	}

	Instant getEmailEm() {
		return emailEm;
	}

}
