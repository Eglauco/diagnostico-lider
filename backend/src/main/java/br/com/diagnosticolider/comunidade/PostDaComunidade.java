package br.com.diagnosticolider.comunidade;

import java.time.Instant;
import java.util.Locale;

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
 * Um post do mural, na comunidade em que foi escrito. As contagens (respostas, "Ajudou", "Apoio") o banco reconta a
 * cada mudança ({@link ConsultasDaComunidade}); a entidade só as lê. Atualiza só as colunas que mudaram: uma
 * contagem recontada por outra pessoa no meio do caminho não volta atrás.
 */
@Entity
@Table(name = "comunidade_post")
@DynamicUpdate
class PostDaComunidade {

	/** CONVERSA: de um líder. RITUAL: da própria comunidade (sem autor), como a "Pergunta de segunda". */
	enum Tipo {
		CONVERSA, RITUAL;

		/** Como a API mostra: "conversa" ou "ritual". */
		String naApi() {
			return name().toLowerCase(Locale.ROOT);
		}
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = 24)
	private String comunidade;

	@Column(name = "autor_id")
	private Long autorId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 10)
	private Tipo tipo;

	@Column(nullable = false, length = 3000)
	private String texto;

	@Column(length = 120)
	private String conteudo;

	@Column(nullable = false)
	private boolean fixado;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(name = "editado_em")
	private Instant editadoEm;

	@Column(name = "ultima_atividade_em", nullable = false)
	private Instant ultimaAtividadeEm;

	@Column(nullable = false)
	private int respostas;

	@Column(nullable = false)
	private int ajudou;

	@Column(nullable = false)
	private int apoio;

	@Column(name = "oculto_em")
	private Instant ocultoEm;

	@Column(name = "oculto_por", length = 20)
	private String ocultoPor;

	@Column(name = "apagado_em")
	private Instant apagadoEm;

	@Column(nullable = false)
	private String busca;

	protected PostDaComunidade() {
	}

	private PostDaComunidade(String comunidade, Long autorId, Tipo tipo, String texto, String conteudo, String busca, Instant agora) {
		this.comunidade = comunidade;
		this.autorId = autorId;
		this.tipo = tipo;
		this.texto = texto;
		this.conteudo = conteudo;
		this.busca = busca;
		this.criadoEm = agora;
		this.ultimaAtividadeEm = agora;
	}

	/** Uma conversa nova de um líder. conteudo: o endereço do conteúdo de que ela fala (nulo: nenhum). */
	static PostDaComunidade conversa(String comunidade, Long autorId, String texto, String conteudo, String busca, Instant agora) {
		return new PostDaComunidade(comunidade, autorId, Tipo.CONVERSA, texto, conteudo, busca, agora);
	}

	/**
	 * O post sai de vista de todos: por: SISTEMA (uma denúncia grave, até a decisão) ou MODERACAO (removido pela
	 * equipe).
	 */
	void ocultar(String por, Instant agora) {
		if (ocultoEm == null) {
			ocultoEm = agora;
		}
		ocultoPor = por;
	}

	/** O post volta (a equipe manteve ou desfez a remoção). */
	void mostrar() {
		ocultoEm = null;
		ocultoPor = null;
	}

	/** O autor apagou: some para todos (fica no banco, sem aparecer). */
	void apagar(Instant agora) {
		if (apagadoEm == null) {
			apagadoEm = agora;
		}
	}

	/** Aparece no mural: nem apagado pelo autor nem tirado do ar pela moderação. */
	boolean visivel() {
		return apagadoEm == null && ocultoEm == null;
	}

	/** O quanto a conversa está quente: cada resposta vale 5 e cada "Ajudou", 1. */
	int pontosEmAlta() {
		return respostas * RegrasDaComunidade.PESO_DA_RESPOSTA + ajudou;
	}

	Long getId() {
		return id;
	}

	String getComunidade() {
		return comunidade;
	}

	Long getAutorId() {
		return autorId;
	}

	Tipo getTipo() {
		return tipo;
	}

	String getTexto() {
		return texto;
	}

	String getConteudo() {
		return conteudo;
	}

	boolean isFixado() {
		return fixado;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

	Instant getUltimaAtividadeEm() {
		return ultimaAtividadeEm;
	}

	int getRespostas() {
		return respostas;
	}

	int getAjudou() {
		return ajudou;
	}

	int getApoio() {
		return apoio;
	}

	Instant getOcultoEm() {
		return ocultoEm;
	}

	String getOcultoPor() {
		return ocultoPor;
	}

	Instant getApagadoEm() {
		return apagadoEm;
	}

	String getBusca() {
		return busca;
	}

}
