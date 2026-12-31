package br.com.diagnosticolider.conteudos;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import br.com.diagnosticolider.conteudos.videos.Video;
import jakarta.persistence.AttributeOverride;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

/**
 * Um conteúdo do Portal do Líder, de uma categoria (Trilhas, Palestras…): módulos com aulas, materiais,
 * a avaliação no fim de cada módulo. Nasce como rascunho; o portal só mostra publicado e "em breve".
 * A coluna missao (o desafio prático, tirado em 15/12/2026) continua no banco com o que já foi escrito,
 * fora da entidade, até decidirem como o desafio volta.
 */
@Entity
@Table(name = "conteudo")
public class Conteudo {

	public enum Estado {
		RASCUNHO, PUBLICADO, EM_BREVE
	}

	public enum Selo {
		NOVIDADE, NOVO_MODULO
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, unique = true)
	private String slug;

	@ManyToOne(optional = false)
	@JoinColumn(name = "categoria_id", nullable = false)
	private Categoria categoria;

	@Column(nullable = false)
	private String nome;

	@Column(nullable = false)
	private String resumo = "";

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private Estado estado = Estado.RASCUNHO;

	private LocalDate estreia;

	@Column(name = "publicado_em")
	private Instant publicadoEm;

	@Column(nullable = false)
	private int ano;

	@Column(nullable = false)
	private int nivel = 1;

	@Convert(converter = ListaDeLinhas.class)
	@Column(nullable = false)
	private List<String> temas = new ArrayList<>();

	@Convert(converter = ListaDeLinhas.class)
	@Column(nullable = false)
	private List<String> clima = new ArrayList<>();

	@Convert(converter = ListaDeLinhas.class)
	@Column(nullable = false)
	private List<String> faixas = new ArrayList<>();

	@Convert(converter = ListaDeLinhas.class)
	@Column(nullable = false)
	private List<String> premios = new ArrayList<>();

	@Enumerated(EnumType.STRING)
	private Selo selo;

	@Column(nullable = false)
	private boolean original;

	/** Só quem tem o plano pago assiste (pacote planos). exclusivoDesde: quem já assistia antes continua até o fim. */
	@Column(nullable = false)
	private boolean exclusivo;

	@Column(name = "exclusivo_desde")
	private Instant exclusivoDesde;

	@Column(nullable = false)
	private int popularidade = 50;

	/** A imagem de cada lugar em que o conteúdo aparece ({@link LugarDaImagem}). */
	@Embedded
	@AttributeOverride(name = "versao", column = @Column(name = "capa_versao", nullable = false))
	@AttributeOverride(name = "largura", column = @Column(name = "capa_largura"))
	@AttributeOverride(name = "altura", column = @Column(name = "capa_altura"))
	private ImagemGuardada cartao = new ImagemGuardada();

	@Embedded
	@AttributeOverride(name = "versao", column = @Column(name = "poster_versao", nullable = false))
	@AttributeOverride(name = "largura", column = @Column(name = "poster_largura"))
	@AttributeOverride(name = "altura", column = @Column(name = "poster_altura"))
	private ImagemGuardada poster = new ImagemGuardada();

	@Embedded
	@AttributeOverride(name = "versao", column = @Column(name = "destaque_largo_versao", nullable = false))
	@AttributeOverride(name = "largura", column = @Column(name = "destaque_largo_largura"))
	@AttributeOverride(name = "altura", column = @Column(name = "destaque_largo_altura"))
	private ImagemGuardada destaqueLargo = new ImagemGuardada();

	@Embedded
	@AttributeOverride(name = "versao", column = @Column(name = "destaque_em_pe_versao", nullable = false))
	@AttributeOverride(name = "largura", column = @Column(name = "destaque_em_pe_largura"))
	@AttributeOverride(name = "altura", column = @Column(name = "destaque_em_pe_altura"))
	private ImagemGuardada destaqueEmPe = new ImagemGuardada();

	/** O ponto de foco do cartão, para onde ele ainda é cortado. A equipe o escolhia quando ele era a única foto; uma nova usa o do lugar. */
	@Column(name = "capa_foco_x", nullable = false)
	private int capaFocoX = 50;

	@Column(name = "capa_foco_y", nullable = false)
	private int capaFocoY = 50;

	/** Nulo: sem trailer. */
	@Embedded
	@AttributeOverride(name = "provedor", column = @Column(name = "trailer_provedor", length = 10))
	@AttributeOverride(name = "ref", column = @Column(name = "trailer_ref", length = 40))
	@AttributeOverride(name = "chave", column = @Column(name = "trailer_chave", length = 60))
	private Video trailer;

	/** A pergunta que abre as conversas sobre o conteúdo na comunidade (nula: a tela usa a padrão). */
	@Column(name = "pergunta_para_comecar", length = 300)
	private String perguntaParaComecar;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	@Column(name = "atualizado_por")
	private String atualizadoPor;

	@ManyToMany
	@JoinTable(name = "conteudo_do_mentor", joinColumns = @JoinColumn(name = "conteudo_id"), inverseJoinColumns = @JoinColumn(name = "mentor_id"))
	@OrderColumn(name = "ordem")
	private List<Mentor> mentores = new ArrayList<>();

	@OneToMany(mappedBy = "conteudo", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("ordem")
	private List<Modulo> modulos = new ArrayList<>();

	/** Os vídeos curtos em pé da tela Clipes do app, na ordem do painel. */
	@OneToMany(mappedBy = "conteudo", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("ordem")
	private List<Clipe> clipes = new ArrayList<>();

	protected Conteudo() {
	}

	Conteudo(Categoria categoria, String nome, String slug, int ano, Instant agora, String quem) {
		this.categoria = categoria;
		this.nome = nome;
		this.slug = slug;
		this.ano = ano;
		this.criadoEm = agora;
		this.atualizadoEm = agora;
		this.atualizadoPor = quem;
	}

	void categoria(Categoria categoria) {
		this.categoria = categoria;
	}

	void tocar(Instant agora, String quem) {
		this.atualizadoEm = agora;
		this.atualizadoPor = quem;
	}

	void dados(String nome, String slug, String resumo, int ano, int nivel, List<String> temas, List<String> clima, List<String> faixas,
			List<String> premios, Selo selo, boolean original, int popularidade) {
		this.nome = nome;
		this.slug = slug;
		this.resumo = resumo;
		this.ano = ano;
		this.nivel = nivel;
		this.temas = new ArrayList<>(temas);
		this.clima = new ArrayList<>(clima);
		this.faixas = new ArrayList<>(faixas);
		this.premios = new ArrayList<>(premios);
		this.selo = selo;
		this.original = original;
		this.popularidade = popularidade;
	}

	/** Troca um tema pelo nome novo (renomeado no painel) ou, com "para" nulo, o tira (apagado). */
	void trocarTema(String de, String para) {
		if (!temas.contains(de)) {
			return;
		}
		List<String> novos = new ArrayList<>();
		for (String t : temas) {
			String novo = t.equals(de) ? para : t;
			if (novo != null && !novos.contains(novo)) {
				novos.add(novo);
			}
		}
		this.temas = novos;
	}

	void trailer(Video video) {
		this.trailer = video;
	}

	/** Passa a ser só de quem tem o plano pago, inteiro, ou volta a ser de todos. */
	void exclusivo(boolean sim, Instant agora) {
		if (sim == exclusivo) {
			return;
		}
		exclusivo = sim;
		exclusivoDesde = sim ? agora : null;
	}

	void perguntaParaComecar(String pergunta) {
		this.perguntaParaComecar = pergunta;
	}

	void publicacao(Estado estado, LocalDate estreia, Instant agora) {
		if (estado == Estado.PUBLICADO && this.publicadoEm == null) {
			this.publicadoEm = agora;
		}
		this.estado = estado;
		this.estreia = estado == Estado.EM_BREVE ? estreia : null;
	}

	ImagemGuardada imagem(LugarDaImagem lugar) {
		return switch (lugar) {
			case CARTAO -> cartao;
			case POSTER -> poster;
			case DESTAQUE_LARGO -> destaqueLargo;
			case DESTAQUE_EM_PE -> destaqueEmPe;
		};
	}

	boolean tem(LugarDaImagem lugar) {
		return imagem(lugar).tem();
	}

	/** Troca a imagem de um lugar. Devolve a versão que saiu (nula: não havia). */
	Integer trocarImagem(LugarDaImagem lugar, int largura, int altura) {
		if (lugar == LugarDaImagem.CARTAO) {
			capaFocoX = lugar.focoX();
			capaFocoY = lugar.focoY();
		}
		return imagem(lugar).trocar(largura, altura);
	}

	int focoX(LugarDaImagem lugar) {
		return lugar == LugarDaImagem.CARTAO ? capaFocoX : lugar.focoX();
	}

	int focoY(LugarDaImagem lugar) {
		return lugar == LugarDaImagem.CARTAO ? capaFocoY : lugar.focoY();
	}

	/** Todas as aulas, na ordem dos módulos. */
	List<Aula> aulas() {
		return modulos.stream().flatMap(m -> m.getAulas().stream()).toList();
	}

	public List<Clipe> getClipes() {
		return clipes;
	}

	public Long getId() {
		return id;
	}

	public String getSlug() {
		return slug;
	}

	public Categoria getCategoria() {
		return categoria;
	}

	public String getNome() {
		return nome;
	}

	public String getResumo() {
		return resumo;
	}

	public Estado getEstado() {
		return estado;
	}

	public LocalDate getEstreia() {
		return estreia;
	}

	public Instant getPublicadoEm() {
		return publicadoEm;
	}

	public int getAno() {
		return ano;
	}

	public int getNivel() {
		return nivel;
	}

	public List<String> getTemas() {
		return temas;
	}

	public List<String> getClima() {
		return clima;
	}

	public List<String> getFaixas() {
		return faixas;
	}

	public List<String> getPremios() {
		return premios;
	}

	public Selo getSelo() {
		return selo;
	}

	public boolean isOriginal() {
		return original;
	}

	public boolean isExclusivo() {
		return exclusivo;
	}

	public int getPopularidade() {
		return popularidade;
	}

	public Video getTrailer() {
		return trailer;
	}

	public String getPerguntaParaComecar() {
		return perguntaParaComecar;
	}

	public Instant getCriadoEm() {
		return criadoEm;
	}

	public Instant getAtualizadoEm() {
		return atualizadoEm;
	}

	public String getAtualizadoPor() {
		return atualizadoPor;
	}

	public List<Mentor> getMentores() {
		return mentores;
	}

	public List<Modulo> getModulos() {
		return modulos;
	}

}
