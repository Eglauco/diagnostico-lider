package br.com.diagnosticolider.portal;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Uma conquista do líder no ranking: o que fez, quando e quanto valeu. Nunca muda nem some (ponto ganho
 * não se perde); a mesma conquista (o tipo e a referência) só entra uma vez. O título e o detalhe ficam
 * como estavam no dia.
 */
@Entity
@Table(name = "portal_ponto")
class PontoPortal {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private ContasDosPontos.Tipo tipo;

	@Column(nullable = false, length = 200)
	private String referencia;

	@Column(nullable = false)
	private int pontos;

	@Column(name = "ganho_em", nullable = false)
	private Instant ganhoEm;

	@Column(name = "registrado_em", nullable = false)
	private Instant registradoEm;

	@Column(nullable = false, length = 200)
	private String titulo;

	@Column(length = 200)
	private String detalhe;

	/** Na aula: a posição dela no conteúdo (1, 2…) e quantas aulas o conteúdo tem. */
	@Column(name = "aula_numero")
	private Integer aulaNumero;

	@Column(name = "aulas_no_conteudo")
	private Integer aulasNoConteudo;

	protected PontoPortal() {
	}

	PontoPortal(Long contaId, ContasDosPontos.Lancamento l, Instant agora) {
		this.contaId = contaId;
		this.tipo = l.tipo();
		this.referencia = corte(l.referencia());
		this.pontos = l.pontos();
		this.ganhoEm = l.em();
		this.registradoEm = agora;
		this.titulo = corte(l.titulo());
		this.detalhe = l.detalhe() == null ? null : corte(l.detalhe());
		this.aulaNumero = l.numero();
		this.aulasNoConteudo = l.de();
	}

	private static String corte(String texto) {
		return texto.length() <= 200 ? texto : texto.substring(0, 199) + "…";
	}

	Long getContaId() {
		return contaId;
	}

	ContasDosPontos.Tipo getTipo() {
		return tipo;
	}

	String getReferencia() {
		return referencia;
	}

	int getPontos() {
		return pontos;
	}

	Instant getGanhoEm() {
		return ganhoEm;
	}

	String getTitulo() {
		return titulo;
	}

	String getDetalhe() {
		return detalhe;
	}

	Integer getAulaNumero() {
		return aulaNumero;
	}

	Integer getAulasNoConteudo() {
		return aulasNoConteudo;
	}

}
