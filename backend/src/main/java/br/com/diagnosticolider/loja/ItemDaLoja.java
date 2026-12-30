package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Um item do catálogo da Store. O painel cadastra e publica; o portal mostra só os publicados e os "em
 * breve". As listas (o que você recebe e as etapas do pedido) ficam com um item por linha.
 */
@Entity
@Table(name = "loja_item")
class ItemDaLoja {

	/** Como chega: na hora (digital), com data marcada ou pelo correio. */
	enum Entrega {
		NA_HORA, AGENDADO, FISICO
	}

	/** O limite por pessoa: uma vez na vida, uma por trimestre, uma por ano ou uma por vez (pedido aberto). */
	enum Periodo {
		SEMPRE, TRIMESTRE, ANO, ABERTO
	}

	/** O que o líder escolhe ou escreve na troca. */
	enum Escolha {
		PERGUNTA, TURMA, DESTINATARIO, DEDICATORIA
	}

	enum Situacao {
		RASCUNHO, PUBLICADO, EM_BREVE, ARQUIVADO
	}

	/** O período da tiragem limitada. */
	enum PeriodoDaEdicao {
		TRIMESTRE, ANO
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = 80, unique = true)
	private String slug;

	@Column(nullable = false, length = 120)
	private String nome;

	@Column(nullable = false, length = 240)
	private String resumo;

	@Column(nullable = false)
	private int preco;

	@Column(nullable = false, length = 30)
	private String icone;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private Entrega entrega;

	@Column(nullable = false)
	private String recebe;

	@Column(nullable = false, length = 240)
	private String quando;

	@Column(nullable = false, length = 160)
	private String quem;

	@Enumerated(EnumType.STRING)
	@Column(name = "limite_periodo", length = 20)
	private Periodo limitePeriodo;

	@Column(name = "limite_texto", length = 120)
	private String limiteTexto;

	@Column(nullable = false, length = 240)
	private String cancelamento;

	@Column(nullable = false)
	private String etapas;

	@Column(name = "cancela_ate", nullable = false)
	private int cancelaAte;

	@Column(nullable = false)
	private boolean aprovacao;

	@Enumerated(EnumType.STRING)
	@Column(length = 20)
	private Escolha escolha;

	private Integer estoque;

	@Column(name = "edicao_total")
	private Integer edicaoTotal;

	@Enumerated(EnumType.STRING)
	@Column(name = "edicao_periodo", length = 20)
	private PeriodoDaEdicao edicaoPeriodo;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private Situacao situacao;

	@Column(name = "abre_em")
	private LocalDate abreEm;

	@Column(name = "novo_ate")
	private LocalDate novoAte;

	@Column(name = "link_de_entrega", length = 500)
	private String linkDeEntrega;

	/** Quanto dura o encontro, em minutos (nulo: não é um encontro, ou a equipe não informou). */
	@Column(name = "duracao_min")
	private Integer duracaoMin;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "atualizado_em", nullable = false)
	private Instant atualizadoEm;

	protected ItemDaLoja() {
	}

	ItemDaLoja(String slug, Instant agora) {
		this.slug = slug;
		this.situacao = Situacao.RASCUNHO;
		this.criadoEm = agora;
		this.atualizadoEm = agora;
	}

	static List<String> linhas(String texto) {
		if (texto == null || texto.isBlank()) {
			return new ArrayList<>();
		}
		return new ArrayList<>(Arrays.stream(texto.split("\n")).map(String::strip).filter(s -> !s.isEmpty()).toList());
	}

	static String juntar(List<String> linhas) {
		return linhas == null ? "" : String.join("\n", linhas.stream().map(String::strip).filter(s -> !s.isEmpty()).toList());
	}

	/** Tudo o que o cadastro do painel muda de uma vez (a situação e o estoque têm métodos próprios). */
	void atualizar(Cadastro c, Instant agora) {
		this.nome = c.nome();
		this.resumo = c.resumo();
		this.preco = c.preco();
		this.icone = c.icone();
		this.entrega = c.entrega();
		this.recebe = juntar(c.recebe());
		this.quando = c.quando();
		this.quem = c.quem();
		this.limitePeriodo = c.limitePeriodo();
		this.limiteTexto = c.limiteTexto();
		this.cancelamento = c.cancelamento();
		this.etapas = juntar(c.etapas());
		this.cancelaAte = c.cancelaAte();
		this.aprovacao = c.aprovacao();
		this.escolha = c.escolha();
		this.edicaoTotal = c.edicaoTotal();
		this.edicaoPeriodo = c.edicaoTotal() == null ? null : c.edicaoPeriodo();
		this.abreEm = c.abreEm();
		this.novoAte = c.novoAte();
		this.linkDeEntrega = c.linkDeEntrega();
		this.duracaoMin = c.duracaoMin();
		this.atualizadoEm = agora;
	}

	/** Os campos do cadastro, já conferidos pelo serviço do painel. */
	record Cadastro(String nome, String resumo, int preco, String icone, Entrega entrega,
			List<String> recebe, String quando, String quem, Periodo limitePeriodo, String limiteTexto, String cancelamento,
			List<String> etapas, int cancelaAte, boolean aprovacao, Escolha escolha, Integer edicaoTotal,
			PeriodoDaEdicao edicaoPeriodo, LocalDate abreEm, LocalDate novoAte, String linkDeEntrega, Integer duracaoMin) {
	}

	void mudarSituacao(Situacao nova, Instant agora) {
		this.situacao = nova;
		this.atualizadoEm = agora;
	}

	void mudarEstoque(Integer novo, Instant agora) {
		this.estoque = novo;
		this.atualizadoEm = agora;
	}

	/** Uma troca levou uma unidade do estoque (quando há controle de estoque). */
	void baixarEstoque() {
		if (estoque != null) {
			estoque = Math.max(0, estoque - 1);
		}
	}

	/** Um pedido cancelado ou recusado devolve a unidade. */
	void devolverEstoque() {
		if (estoque != null) {
			estoque = estoque + 1;
		}
	}

	boolean isFisico() {
		return entrega == Entrega.FISICO;
	}

	/** Um encontro ao vivo: a pessoa escolhe a turma ou o horário. */
	boolean isEncontro() {
		return escolha == Escolha.TURMA;
	}

	boolean isVisivelNoPortal() {
		return situacao == Situacao.PUBLICADO || situacao == Situacao.EM_BREVE;
	}

	Long getId() {
		return id;
	}

	String getSlug() {
		return slug;
	}

	String getNome() {
		return nome;
	}

	String getResumo() {
		return resumo;
	}

	int getPreco() {
		return preco;
	}

	String getIcone() {
		return icone;
	}

	Entrega getEntrega() {
		return entrega;
	}

	List<String> getRecebe() {
		return linhas(recebe);
	}

	String getQuando() {
		return quando;
	}

	String getQuem() {
		return quem;
	}

	Periodo getLimitePeriodo() {
		return limitePeriodo;
	}

	String getLimiteTexto() {
		return limiteTexto;
	}

	String getCancelamento() {
		return cancelamento;
	}

	List<String> getEtapas() {
		return linhas(etapas);
	}

	String getEtapasTexto() {
		return etapas;
	}

	int getCancelaAte() {
		return cancelaAte;
	}

	boolean isAprovacao() {
		return aprovacao;
	}

	Escolha getEscolha() {
		return escolha;
	}

	Integer getEstoque() {
		return estoque;
	}

	Integer getEdicaoTotal() {
		return edicaoTotal;
	}

	PeriodoDaEdicao getEdicaoPeriodo() {
		return edicaoPeriodo;
	}

	Situacao getSituacao() {
		return situacao;
	}

	LocalDate getAbreEm() {
		return abreEm;
	}

	LocalDate getNovoAte() {
		return novoAte;
	}

	String getLinkDeEntrega() {
		return linkDeEntrega;
	}

	Integer getDuracaoMin() {
		return duracaoMin;
	}

	Instant getAtualizadoEm() {
		return atualizadoEm;
	}

}
