package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.Objects;
import java.util.Set;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma pergunta ao mentor, feita numa aula (o conteúdo pelo endereço e a aula pelo id do portal, "a" + id). Todos que
 * assistem a aula veem, sem o nome de quem perguntou (a não ser que a pessoa escolha mostrar); comunidade é
 * "aberta" (a de todos, desde a V50) ou "teste" (a das contas de teste, V64). O "Eu também" o banco reconta ({@link ConsultasDasPerguntas}). respostaId: a
 * resposta (nula: ainda sem resposta).
 * <p>
 * Desde a V56, a pergunta também pode ir para a equipe da plataforma: é particular (só quem perguntou e quem responde
 * veem) e pode não ter aula. E "Perguntar de novo" continua a conversa: continuaDeId é sempre a primeira pergunta.
 * <p>
 * Desde a V64, ela também pode ser denunciada e tirada do ar: ocultaEm e ocultaPor ({@link PublicacoesDaComunidade}).
 */
@Entity
@Table(name = "comunidade_pergunta")
@DynamicUpdate
class PerguntaDaAula {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(nullable = false, length = 24)
	private String comunidade;

	/** Nulo, como a aula, só nas perguntas à equipe feitas fora de uma aula. */
	@Column(length = 120)
	private String conteudo;

	@Column(length = 40)
	private String aula;

	@Column(nullable = false, length = 600)
	private String texto;

	@Column(name = "no_video")
	private Integer noVideo;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "eu_tambem", nullable = false)
	private int euTambem;

	@Column(name = "resposta_id")
	private Long respostaId;

	@Column(name = "apagada_em")
	private Instant apagadaEm;

	@Column(name = "oculta_em")
	private Instant ocultaEm;

	/** SISTEMA (uma denúncia grave, na hora), MODERACAO (a equipe removeu) ou SUSPENSAO (a conta foi suspensa). */
	@Column(name = "oculta_por", length = 20)
	private String ocultaPor;

	@Column(nullable = false)
	private String busca;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private DestinoDaPergunta destino = DestinoDaPergunta.MENTOR;

	@Column(nullable = false)
	private boolean particular;

	@Enumerated(EnumType.STRING)
	@Column(name = "quem_ve_o_nome", nullable = false)
	private QuemVeONome quemVeONome = QuemVeONome.NINGUEM;

	@Column(name = "continua_de_id")
	private Long continuaDeId;

	/** Desde quando ela espera quem responde hoje (passar adiante recomeça a conta). */
	@Column(name = "chegou_em", nullable = false)
	private Instant chegouEm;

	/** Quem passou a pergunta adiante (nulo: ela está com quem a recebeu). */
	@Column(name = "passada_por", length = 120)
	private String passadaPor;

	@Column(name = "lembrada_em")
	private Instant lembradaEm;

	protected PerguntaDaAula() {
	}

	PerguntaDaAula(Long contaId, String comunidade, String conteudo, String aula, String texto, Integer noVideo, String busca,
			Instant agora) {
		this.contaId = contaId;
		this.comunidade = comunidade;
		this.conteudo = conteudo;
		this.aula = aula;
		this.texto = texto;
		this.noVideo = noVideo;
		this.busca = busca;
		this.criadoEm = agora;
		this.chegouEm = agora;
	}

	/** Uma pergunta à equipe, como eram antes do Suporte: só quem perguntou e a equipe veem. */
	void paraAEquipe() {
		destino = DestinoDaPergunta.EQUIPE;
		particular = true;
	}

	void mostrarNome(QuemVeONome quem) {
		quemVeONome = quem;
	}

	/** Continua uma conversa: vai para quem respondeu por último e herda as escolhas da primeira pergunta. */
	void continuar(PerguntaDaAula primeira, PerguntaDaAula ultima) {
		continuaDeId = primeira.id;
		destino = ultima.destino;
		particular = primeira.particular;
		quemVeONome = primeira.quemVeONome;
	}

	/** Passa a pergunta para quem deve responder (o mentor passa para a equipe, a equipe passa para o mentor). */
	void passar(DestinoDaPergunta para, String quem, Instant agora) {
		destino = para;
		passadaPor = quem;
		chegouEm = agora;
		lembradaEm = null;
	}

	void lembrada(Instant agora) {
		lembradaEm = agora;
	}

	/** Quem perguntou apagou (só sem resposta): some para todos. */
	void apagar(Instant agora) {
		if (apagadaEm == null) {
			apagadaEm = agora;
		}
	}

	/** Some para todos, até para quem perguntou, e sai da fila de quem responde. Já escondida: só muda quem escondeu. */
	void ocultar(String por, Instant agora) {
		if (ocultaEm == null) {
			ocultaEm = agora;
		}
		ocultaPor = por;
	}

	/** A pergunta volta (a equipe manteve ou desfez a remoção). */
	void mostrar() {
		ocultaEm = null;
		ocultaPor = null;
	}

	/** O mentor respondeu (a mesma resposta pode cobrir outras perguntas da aula). */
	void responder(Long resposta) {
		respostaId = resposta;
	}

	boolean respondida() {
		return respostaId != null;
	}

	/** Nem apagada por quem perguntou nem tirada do ar pela moderação. */
	boolean visivel() {
		return apagadaEm == null && ocultaEm == null;
	}

	/** Ela, ou a primeira da conversa dela, está entre as dadas. */
	boolean daConversaDe(Set<Long> perguntas) {
		return perguntas.contains(id) || perguntas.contains(raiz());
	}

	/** É da mesma aula (o mesmo conteúdo e a mesma aula). */
	boolean mesmaAula(PerguntaDaAula outra) {
		return Objects.equals(conteudo, outra.conteudo) && Objects.equals(aula, outra.aula);
	}

	Long getId() {
		return id;
	}

	Long getContaId() {
		return contaId;
	}

	String getComunidade() {
		return comunidade;
	}

	String getConteudo() {
		return conteudo;
	}

	String getAula() {
		return aula;
	}

	String getTexto() {
		return texto;
	}

	Integer getNoVideo() {
		return noVideo;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

	int getEuTambem() {
		return euTambem;
	}

	Long getRespostaId() {
		return respostaId;
	}

	Instant getApagadaEm() {
		return apagadaEm;
	}

	Instant getOcultaEm() {
		return ocultaEm;
	}

	String getOcultaPor() {
		return ocultaPor;
	}

	String getBusca() {
		return busca;
	}

	DestinoDaPergunta getDestino() {
		return destino;
	}

	boolean isParticular() {
		return particular;
	}

	QuemVeONome getQuemVeONome() {
		return quemVeONome;
	}

	Long getContinuaDeId() {
		return continuaDeId;
	}

	/** A primeira pergunta da conversa (ela mesma, se é a primeira). */
	Long raiz() {
		return continuaDeId == null ? id : continuaDeId;
	}

	Instant getChegouEm() {
		return chegouEm;
	}

	String getPassadaPor() {
		return passadaPor;
	}

	Instant getLembradaEm() {
		return lembradaEm;
	}

}
