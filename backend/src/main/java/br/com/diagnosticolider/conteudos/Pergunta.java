package br.com.diagnosticolider.conteudos;

import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;

/** Uma pergunta da avaliação do fim de um módulo: uma alternativa certa e a explicação. */
@Entity(name = "ConteudoPergunta")
@Table(name = "conteudo_pergunta")
public class Pergunta {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "modulo_id")
	private Modulo modulo;

	@Column(nullable = false)
	private int ordem;

	@Column(nullable = false)
	private String enunciado;

	@Column(nullable = false)
	private String explicacao = "";

	@OneToMany(mappedBy = "pergunta", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("ordem")
	private List<Alternativa> alternativas = new ArrayList<>();

	protected Pergunta() {
	}

	Pergunta(Modulo modulo, int ordem, String enunciado) {
		this.modulo = modulo;
		this.ordem = ordem;
		this.enunciado = enunciado;
	}

	void dados(int ordem, String enunciado, String explicacao) {
		this.ordem = ordem;
		this.enunciado = enunciado;
		this.explicacao = explicacao == null ? "" : explicacao;
	}

	public Long getId() {
		return id;
	}

	public int getOrdem() {
		return ordem;
	}

	public String getEnunciado() {
		return enunciado;
	}

	public String getExplicacao() {
		return explicacao;
	}

	public List<Alternativa> getAlternativas() {
		return alternativas;
	}

}
