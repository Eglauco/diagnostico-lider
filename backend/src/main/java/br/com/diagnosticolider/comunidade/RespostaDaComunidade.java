package br.com.diagnosticolider.comunidade;

import java.time.Instant;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma resposta numa conversa: no post (paiId nulo) ou numa resposta do primeiro nível (só dois níveis). O "Ajudou" o
 * banco reconta ({@link ConsultasDaComunidade}).
 */
@Entity
@Table(name = "comunidade_resposta")
@DynamicUpdate
class RespostaDaComunidade {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "post_id", nullable = false)
	private Long postId;

	@Column(name = "pai_id")
	private Long paiId;

	@Column(name = "autor_id", nullable = false)
	private Long autorId;

	@Column(nullable = false, length = 2000)
	private String texto;

	@Column(name = "criado_em", nullable = false)
	private Instant criadoEm;

	@Column(nullable = false)
	private int ajudou;

	@Column(name = "oculto_em")
	private Instant ocultoEm;

	@Column(name = "oculto_por", length = 20)
	private String ocultoPor;

	@Column(name = "apagado_em")
	private Instant apagadoEm;

	@Column(nullable = false)
	private String busca;

	protected RespostaDaComunidade() {
	}

	RespostaDaComunidade(Long postId, Long paiId, Long autorId, String texto, String busca, Instant agora) {
		this.postId = postId;
		this.paiId = paiId;
		this.autorId = autorId;
		this.texto = texto;
		this.busca = busca;
		this.criadoEm = agora;
	}

	/**
	 * A resposta sai de vista de todos: por: SISTEMA (uma denúncia grave, até a decisão) ou MODERACAO (removida pela
	 * equipe).
	 */
	void ocultar(String por, Instant agora) {
		if (ocultoEm == null) {
			ocultoEm = agora;
		}
		ocultoPor = por;
	}

	/** A resposta volta (a equipe manteve ou desfez a remoção). */
	void mostrar() {
		ocultoEm = null;
		ocultoPor = null;
	}

	/** O autor apagou: some para todos, com as respostas a ela. */
	void apagar(Instant agora) {
		if (apagadoEm == null) {
			apagadoEm = agora;
		}
	}

	/** Nem apagada pelo autor nem tirada do ar pela moderação (a de cima, se houver, se confere à parte). */
	boolean visivel() {
		return apagadoEm == null && ocultoEm == null;
	}

	Long getId() {
		return id;
	}

	Long getPostId() {
		return postId;
	}

	Long getPaiId() {
		return paiId;
	}

	Long getAutorId() {
		return autorId;
	}

	String getTexto() {
		return texto;
	}

	Instant getCriadoEm() {
		return criadoEm;
	}

	int getAjudou() {
		return ajudou;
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
