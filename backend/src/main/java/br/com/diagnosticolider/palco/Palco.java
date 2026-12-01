package br.com.diagnosticolider.palco;

import java.time.Instant;

import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.questionario.QuestionarioVersao;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * Uma palestra numa empresa, no Modo Palco. A plateia entra pelo QR Code (/p/{codigo}) e o telão
 * abre em qualquer computador pela chave (/telao/{chave}). Encerrado, o palco para de receber
 * respostas, mas o telão e a lista continuam.
 */
@Entity
@Table(name = "palco")
public class Palco {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "empresa_id")
	private Empresa empresa;

	/** A versão do questionário relâmpago de quando o palco foi criado (não muda depois). */
	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "versao_id")
	private QuestionarioVersao versao;

	@Column(nullable = false, unique = true)
	private String codigo;

	@Column(name = "chave_telao", nullable = false, unique = true)
	private String chaveTelao;

	@Column(nullable = false)
	private String titulo;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "criado_por")
	private String criadoPor;

	@Column(name = "encerrado_em")
	private Instant encerradoEm;

	protected Palco() {
	}

	Palco(Empresa empresa, QuestionarioVersao versao, String codigo, String chaveTelao, String titulo, String criadoPor,
			Instant agora) {
		this.empresa = empresa;
		this.versao = versao;
		this.codigo = codigo;
		this.chaveTelao = chaveTelao;
		this.titulo = titulo;
		this.criadoPor = criadoPor;
		this.criadoEm = agora;
	}

	boolean aberto() {
		return encerradoEm == null;
	}

	void encerrar(Instant agora) {
		if (encerradoEm == null) {
			encerradoEm = agora;
		}
	}

	void reabrir() {
		encerradoEm = null;
	}

	void renomear(String titulo) {
		this.titulo = titulo;
	}

	public Long getId() {
		return id;
	}

	public Empresa getEmpresa() {
		return empresa;
	}

	public QuestionarioVersao getVersao() {
		return versao;
	}

	public String getCodigo() {
		return codigo;
	}

	public String getChaveTelao() {
		return chaveTelao;
	}

	public String getTitulo() {
		return titulo;
	}

	public Instant getCriadoEm() {
		return criadoEm;
	}

	public String getCriadoPor() {
		return criadoPor;
	}

	public Instant getEncerradoEm() {
		return encerradoEm;
	}

}
