package br.com.diagnosticolider.conteudos;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma categoria de conteúdos (Trilhas, Palestras…): só agrupa, todo conteúdo tem a mesma estrutura. O nome
 * é o de um item ("Trilha", na capa do conteúdo); o plural, o do grupo ("Trilhas", no menu, na página e
 * na fileira da home). O slug é o endereço da página no portal e não muda depois de criado; os pontos
 * são o que concluir um conteúdo dela vale nas conquistas do líder.
 */
@Entity
@Table(name = "conteudo_categoria")
public class Categoria {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, updatable = false)
	private String slug;

	@Column(nullable = false)
	private String nome;

	@Column(nullable = false)
	private String plural;

	@Column(nullable = false)
	private String descricao = "";

	@Column(nullable = false)
	private int pontos;

	@Column(name = "no_menu", nullable = false)
	private boolean noMenu = true;

	@Column(nullable = false)
	private int posicao;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected Categoria() {
	}

	Categoria(String slug, int posicao, Instant agora) {
		this.slug = slug;
		this.posicao = posicao;
		this.criadoEm = agora;
		this.atualizadoEm = agora;
	}

	void dados(String nome, String plural, String descricao, int pontos, boolean noMenu, Instant agora) {
		this.nome = nome;
		this.plural = plural;
		this.descricao = descricao == null ? "" : descricao;
		this.pontos = pontos;
		this.noMenu = noMenu;
		this.atualizadoEm = agora;
	}

	void posicionar(int posicao) {
		this.posicao = posicao;
	}

	public Long getId() {
		return id;
	}

	public String getSlug() {
		return slug;
	}

	public String getNome() {
		return nome;
	}

	public String getPlural() {
		return plural;
	}

	public String getDescricao() {
		return descricao;
	}

	public int getPontos() {
		return pontos;
	}

	public boolean isNoMenu() {
		return noMenu;
	}

	public int getPosicao() {
		return posicao;
	}

}
