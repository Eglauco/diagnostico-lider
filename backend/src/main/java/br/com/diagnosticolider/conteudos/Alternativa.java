package br.com.diagnosticolider.conteudos;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** Uma alternativa de uma pergunta (só uma é a certa). */
@Entity(name = "ConteudoAlternativa")
@Table(name = "conteudo_alternativa")
public class Alternativa {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "pergunta_id")
	private Pergunta pergunta;

	@Column(nullable = false)
	private int ordem;

	@Column(nullable = false)
	private String texto;

	@Column(nullable = false)
	private boolean correta;

	protected Alternativa() {
	}

	Alternativa(Pergunta pergunta, int ordem, String texto, boolean correta) {
		this.pergunta = pergunta;
		this.ordem = ordem;
		this.texto = texto;
		this.correta = correta;
	}

	void dados(int ordem, String texto, boolean correta) {
		this.ordem = ordem;
		this.texto = texto;
		this.correta = correta;
	}

	public Long getId() {
		return id;
	}

	public int getOrdem() {
		return ordem;
	}

	public String getTexto() {
		return texto;
	}

	public boolean isCorreta() {
		return correta;
	}

}
