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

/** Um módulo de um conteúdo: as aulas, na ordem, e as perguntas que fecham o módulo. */
@Entity
@Table(name = "conteudo_modulo")
public class Modulo {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "conteudo_id")
	private Conteudo conteudo;

	@Column(nullable = false)
	private int ordem;

	@Column(nullable = false)
	private String nome;

	/** Sem orphanRemoval: uma aula pode mudar de módulo; a que sai é apagada pelo serviço. */
	@OneToMany(mappedBy = "modulo", cascade = CascadeType.ALL)
	@OrderBy("ordem")
	private List<Aula> aulas = new ArrayList<>();

	@OneToMany(mappedBy = "modulo", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("ordem")
	private List<Pergunta> perguntas = new ArrayList<>();

	protected Modulo() {
	}

	Modulo(Conteudo conteudo, int ordem, String nome) {
		this.conteudo = conteudo;
		this.ordem = ordem;
		this.nome = nome;
	}

	void dados(int ordem, String nome) {
		this.ordem = ordem;
		this.nome = nome;
	}

	public Long getId() {
		return id;
	}

	public Conteudo getConteudo() {
		return conteudo;
	}

	public int getOrdem() {
		return ordem;
	}

	public String getNome() {
		return nome;
	}

	public List<Aula> getAulas() {
		return aulas;
	}

	public List<Pergunta> getPerguntas() {
		return perguntas;
	}

}
