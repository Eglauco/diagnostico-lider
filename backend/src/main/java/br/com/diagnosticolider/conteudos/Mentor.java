package br.com.diagnosticolider.conteudos;

import java.time.Instant;

import org.hibernate.annotations.SQLRestriction;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Quem ensina no portal (o Alê Prates e os mentores): nome, mini bio e foto (nos detalhes do conteúdo) e,
 * para a página do mentor, o perfil (especialidade, bio completa, frase e links), a capa larga do
 * topo e a posição na página Mentores.
 * <p>
 * O mentor de demonstração (teste, V64) fica de fora de tudo o que lê o catálogo: ele só entra no portal e responde as contas de teste
 * ({@link MentoresDoCatalogo#conteudosDe}).
 */
@Entity
@Table(name = "conteudo_mentor")
@SQLRestriction("teste = false")
public class Mentor {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false)
	private String nome;

	@Column(name = "mini_bio", nullable = false)
	private String miniBio = "";

	@Column(name = "foto_versao", nullable = false)
	private int fotoVersao;

	@Column(name = "foto_largura")
	private Integer fotoLargura;

	@Column(name = "foto_altura")
	private Integer fotoAltura;

	@Column(name = "foto_foco_x", nullable = false)
	private int fotoFocoX = 50;

	@Column(name = "foto_foco_y", nullable = false)
	private int fotoFocoY = 50;

	@Column(nullable = false)
	private String especialidade = "";

	@Column(nullable = false)
	private String bio = "";

	@Column(nullable = false)
	private String frase = "";

	@Column(nullable = false)
	private String linkedin = "";

	@Column(nullable = false)
	private String instagram = "";

	@Column(nullable = false)
	private String site = "";

	@Column(nullable = false)
	private int posicao;

	@Column(name = "capa_versao", nullable = false)
	private int capaVersao;

	@Column(name = "capa_largura")
	private Integer capaLargura;

	@Column(name = "capa_altura")
	private Integer capaAltura;

	@Column(name = "capa_foco_x", nullable = false)
	private int capaFocoX = 50;

	@Column(name = "capa_foco_y", nullable = false)
	private int capaFocoY = 50;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected Mentor() {
	}

	Mentor(String nome, Instant agora) {
		this.nome = nome;
		this.criadoEm = agora;
		this.atualizadoEm = agora;
	}

	void atualizar(String nome, String miniBio, Instant agora) {
		this.nome = nome;
		this.miniBio = miniBio == null ? "" : miniBio;
		this.atualizadoEm = agora;
	}

	/** O perfil da página do mentor. Os links já chegam conferidos e completos (ver {@link LinksDoMentor}). */
	void perfil(String especialidade, String bio, String frase, String linkedin, String instagram, String site, Instant agora) {
		this.especialidade = vazioSeNulo(especialidade);
		this.bio = vazioSeNulo(bio);
		this.frase = vazioSeNulo(frase);
		this.linkedin = vazioSeNulo(linkedin);
		this.instagram = vazioSeNulo(instagram);
		this.site = vazioSeNulo(site);
		this.atualizadoEm = agora;
	}

	/** O lugar na página Mentores (1: o primeiro). */
	void posicionar(int posicao) {
		this.posicao = posicao;
	}

	/** Troca a foto: a versão nova vira o nome do arquivo. Devolve a versão anterior (null: não tinha). */
	Integer trocarFoto(int largura, int altura, int focoX, int focoY, Instant agora) {
		Integer anterior = fotoVersao > 0 ? fotoVersao : null;
		fotoVersao = Math.abs(fotoVersao) + 1;
		fotoLargura = largura;
		fotoAltura = altura;
		fotoFocoX = focoX;
		fotoFocoY = focoY;
		atualizadoEm = agora;
		return anterior;
	}

	Integer removerFoto(Instant agora) {
		Integer anterior = fotoVersao > 0 ? fotoVersao : null;
		if (anterior != null) {
			// A versão continua subindo: um endereço antigo nunca volta a valer.
			fotoVersao = -fotoVersao;
		}
		fotoLargura = null;
		fotoAltura = null;
		atualizadoEm = agora;
		return anterior;
	}

	boolean temFoto() {
		return fotoVersao > 0;
	}

	/** Troca a capa: a versão nova vira o nome do arquivo. Devolve a versão anterior (null: não tinha). */
	Integer trocarCapa(int largura, int altura, int focoX, int focoY, Instant agora) {
		Integer anterior = capaVersao > 0 ? capaVersao : null;
		capaVersao = Math.abs(capaVersao) + 1;
		capaLargura = largura;
		capaAltura = altura;
		capaFocoX = focoX;
		capaFocoY = focoY;
		atualizadoEm = agora;
		return anterior;
	}

	void focarCapa(int focoX, int focoY, Instant agora) {
		capaFocoX = focoX;
		capaFocoY = focoY;
		atualizadoEm = agora;
	}

	/** Tira a capa (o portal volta a montar uma com a foto). Devolve a versão que saiu (null: não tinha). */
	Integer removerCapa(Instant agora) {
		Integer anterior = capaVersao > 0 ? capaVersao : null;
		if (anterior != null) {
			// A versão continua subindo: um endereço antigo nunca volta a valer.
			capaVersao = -capaVersao;
		}
		capaLargura = null;
		capaAltura = null;
		atualizadoEm = agora;
		return anterior;
	}

	boolean temCapa() {
		return capaVersao > 0;
	}

	private static String vazioSeNulo(String valor) {
		return valor == null ? "" : valor;
	}

	public Long getId() {
		return id;
	}

	public String getNome() {
		return nome;
	}

	public String getMiniBio() {
		return miniBio;
	}

	public int getFotoVersao() {
		return fotoVersao;
	}

	public Integer getFotoLargura() {
		return fotoLargura;
	}

	public Integer getFotoAltura() {
		return fotoAltura;
	}

	public int getFotoFocoX() {
		return fotoFocoX;
	}

	public int getFotoFocoY() {
		return fotoFocoY;
	}

	public String getEspecialidade() {
		return especialidade;
	}

	public String getBio() {
		return bio;
	}

	public String getFrase() {
		return frase;
	}

	public String getLinkedin() {
		return linkedin;
	}

	public String getInstagram() {
		return instagram;
	}

	public String getSite() {
		return site;
	}

	public int getPosicao() {
		return posicao;
	}

	public int getCapaVersao() {
		return capaVersao;
	}

	public Integer getCapaLargura() {
		return capaLargura;
	}

	public Integer getCapaAltura() {
		return capaAltura;
	}

	public int getCapaFocoX() {
		return capaFocoX;
	}

	public int getCapaFocoY() {
		return capaFocoY;
	}

	public Instant getAtualizadoEm() {
		return atualizadoEm;
	}

}
