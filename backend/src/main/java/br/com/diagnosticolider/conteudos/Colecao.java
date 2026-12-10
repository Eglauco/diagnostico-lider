package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

/**
 * Uma coleção da home ("Rota da Ascensão"): conteúdos escolhidos, na ordem, com o nome em duas linhas e,
 * se o painel enviar, uma imagem de fundo para a faixa.
 */
@Entity
@Table(name = "conteudo_colecao")
public class Colecao {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true)
	private String slug;

	@Column(nullable = false)
	private String nome;

	@Column(name = "nome_de_cima", nullable = false)
	private String nomeDeCima = "";

	@Column(name = "nome_de_baixo", nullable = false)
	private String nomeDeBaixo = "";

	@Column(nullable = false)
	private String descricao = "";

	@Column(nullable = false)
	private boolean publicada;

	@Column(name = "fundo_versao", nullable = false)
	private int fundoVersao;

	@Column(name = "fundo_largura")
	private Integer fundoLargura;

	@Column(name = "fundo_altura")
	private Integer fundoAltura;

	@Column(name = "fundo_foco_x", nullable = false)
	private int fundoFocoX = 50;

	@Column(name = "fundo_foco_y", nullable = false)
	private int fundoFocoY = 50;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	@ManyToMany
	@JoinTable(name = "conteudo_da_colecao", joinColumns = @JoinColumn(name = "colecao_id"), inverseJoinColumns = @JoinColumn(name = "conteudo_id"))
	@OrderColumn(name = "ordem")
	private List<Conteudo> conteudos = new ArrayList<>();

	protected Colecao() {
	}

	Colecao(String slug, String nome, Instant agora) {
		this.slug = slug;
		this.nome = nome;
		this.criadoEm = agora;
		this.atualizadoEm = agora;
	}

	void dados(String nome, String nomeDeCima, String nomeDeBaixo, String descricao, boolean publicada, List<Conteudo> conteudos, Instant agora) {
		this.nome = nome;
		this.nomeDeCima = nomeDeCima;
		this.nomeDeBaixo = nomeDeBaixo;
		this.descricao = descricao;
		this.publicada = publicada;
		this.conteudos.clear();
		this.conteudos.addAll(conteudos);
		this.atualizadoEm = agora;
	}

	/** Troca o fundo: a versão nova vira o nome do arquivo. Devolve a versão anterior (null: não tinha). */
	Integer trocarFundo(int largura, int altura, int focoX, int focoY, Instant agora) {
		Integer anterior = fundoVersao > 0 ? fundoVersao : null;
		fundoVersao = Math.abs(fundoVersao) + 1;
		fundoLargura = largura;
		fundoAltura = altura;
		fundoFocoX = focoX;
		fundoFocoY = focoY;
		atualizadoEm = agora;
		return anterior;
	}

	void focarFundo(int focoX, int focoY, Instant agora) {
		fundoFocoX = focoX;
		fundoFocoY = focoY;
		atualizadoEm = agora;
	}

	/** Tira o fundo (a faixa volta ao desenho da marca). Devolve a versão que saiu (null: não tinha). */
	Integer removerFundo(Instant agora) {
		Integer anterior = fundoVersao > 0 ? fundoVersao : null;
		if (anterior != null) {
			// A versão continua subindo: um endereço antigo nunca volta a valer.
			fundoVersao = -fundoVersao;
		}
		fundoLargura = null;
		fundoAltura = null;
		atualizadoEm = agora;
		return anterior;
	}

	boolean temFundo() {
		return fundoVersao > 0;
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

	public String getNomeDeCima() {
		return nomeDeCima;
	}

	public String getNomeDeBaixo() {
		return nomeDeBaixo;
	}

	public String getDescricao() {
		return descricao;
	}

	public boolean isPublicada() {
		return publicada;
	}

	public List<Conteudo> getConteudos() {
		return conteudos;
	}

	public int getFundoVersao() {
		return fundoVersao;
	}

	public Integer getFundoLargura() {
		return fundoLargura;
	}

	public Integer getFundoAltura() {
		return fundoAltura;
	}

	public int getFundoFocoX() {
		return fundoFocoX;
	}

	public int getFundoFocoY() {
		return fundoFocoY;
	}

}
