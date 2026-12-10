package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * O resumo semanal ("Sua semana") de uma conta numa semana: a linha é reservada antes do envio, para o
 * mesmo resumo não sair duas vezes. semana: a segunda-feira da semana do envio (o resumo fala da semana
 * anterior).
 */
@Entity
@Table(name = "portal_resumo_semanal")
class ResumoSemanalPortal {

	enum Situacao {
		ENVIANDO, ENVIADO, PULADO, FALHOU
	}

	/** Por que não saiu. */
	enum Motivo {
		PAUSA, DESLIGADO, BLOQUEADO, SEM_ATIVIDADE, INATIVA, MENSAL, CONTA_INATIVA, ERRO
	}

	/** Quantas vezes tenta de novo um envio que falhou (na mesma janela de envio). */
	static final int TENTATIVAS = 3;

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(nullable = false)
	private LocalDate semana;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private Situacao situacao;

	@Enumerated(EnumType.STRING)
	@Column(length = 20)
	private Motivo motivo;

	@Column(nullable = false)
	@JdbcTypeCode(SqlTypes.SMALLINT)
	private int tentativas;

	@Column(name = "email_id")
	private Long emailId;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected ResumoSemanalPortal() {
	}

	void enviado(Long emailId, Instant agora) {
		this.situacao = Situacao.ENVIADO;
		this.motivo = null;
		this.emailId = emailId;
		this.atualizadoEm = agora;
	}

	void pulado(Motivo motivo, Instant agora) {
		this.situacao = Situacao.PULADO;
		this.motivo = motivo;
		this.atualizadoEm = agora;
	}

	void falhou(Instant agora) {
		this.situacao = Situacao.FALHOU;
		this.motivo = Motivo.ERRO;
		this.atualizadoEm = agora;
	}

	/** O provedor parou de aceitar e-mails (a cota do dia acabou, a chave caiu): esta tentativa não conta. */
	void adiado(Instant agora) {
		falhou(agora);
		this.tentativas = Math.max(0, tentativas - 1);
	}

	Long getId() {
		return id;
	}

	Long getContaId() {
		return contaId;
	}

	Instant getAtualizadoEm() {
		return atualizadoEm;
	}

	LocalDate getSemana() {
		return semana;
	}

	Situacao getSituacao() {
		return situacao;
	}

	Motivo getMotivo() {
		return motivo;
	}

	int getTentativas() {
		return tentativas;
	}

	Long getEmailId() {
		return emailId;
	}

}
