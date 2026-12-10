package br.com.diagnosticolider.conteudos;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Um tema do portal (Carreira, Comunicação…): os conteúdos o citam pelo nome e o líder navega por ele.
 * A dimensão (o código, ou nulo) leva os conteúdos do tema à indicação de quem foi pior nela no
 * diagnóstico; o nome na home é o título da fileira do tema (vazio: o próprio nome).
 */
@Entity
@Table(name = "conteudo_tema")
public class Tema {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private String nome;

	@Column(name = "nome_na_home", nullable = false)
	private String nomeNaHome = "";

	private String dimensao;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected Tema() {
	}

	Tema(Instant agora) {
		this.criadoEm = agora;
		this.atualizadoEm = agora;
	}

	void dados(String nome, String nomeNaHome, String dimensao, Instant agora) {
		this.nome = nome;
		this.nomeNaHome = nomeNaHome == null ? "" : nomeNaHome;
		this.dimensao = dimensao;
		this.atualizadoEm = agora;
	}

	public Long getId() {
		return id;
	}

	public String getNome() {
		return nome;
	}

	public String getNomeNaHome() {
		return nomeNaHome;
	}

	public String getDimensao() {
		return dimensao;
	}

}
