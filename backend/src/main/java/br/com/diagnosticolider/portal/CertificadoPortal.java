package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Um certificado do Portal do Líder: o código da verificação pública e o retrato da emissão (o nome da
 * pessoa, o conteúdo, a categoria, os mentores e a carga horária daquele dia). Só o nome muda depois:
 * a pessoa pode corrigir.
 */
@Entity
@Table(name = "portal_certificado")
class CertificadoPortal {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, length = 16, unique = true)
	private String codigo;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Column(nullable = false, length = 120)
	private String conteudo;

	@Column(nullable = false, length = 120)
	private String nome;

	@Column(name = "conteudo_nome", nullable = false, length = 200)
	private String conteudoNome;

	@Column(nullable = false, length = 80)
	private String categoria;

	@Column(nullable = false, length = 1000)
	private String mentores;

	@Column(nullable = false)
	private int segundos;

	@Column(nullable = false)
	private boolean avaliado;

	@Column(name = "concluido_em", nullable = false)
	private Instant concluidoEm;

	@Column(name = "emitido_em", nullable = false)
	private Instant emitidoEm;

	protected CertificadoPortal() {
	}

	CertificadoPortal(String codigo, Long contaId, String conteudo, String nome, String conteudoNome, String categoria,
			List<String> mentores, int segundos, boolean avaliado, Instant concluidoEm, Instant emitidoEm) {
		this.codigo = codigo;
		this.contaId = contaId;
		this.conteudo = conteudo;
		this.nome = nome;
		this.conteudoNome = conteudoNome;
		this.categoria = categoria;
		this.mentores = String.join("\n", mentores);
		this.segundos = segundos;
		this.avaliado = avaliado;
		this.concluidoEm = concluidoEm;
		this.emitidoEm = emitidoEm;
	}

	void corrigirNome(String nome) {
		this.nome = nome;
	}

	Long getId() {
		return id;
	}

	String getCodigo() {
		return codigo;
	}

	Long getContaId() {
		return contaId;
	}

	String getConteudo() {
		return conteudo;
	}

	String getNome() {
		return nome;
	}

	String getConteudoNome() {
		return conteudoNome;
	}

	String getCategoria() {
		return categoria;
	}

	List<String> getMentores() {
		return mentores.isBlank() ? List.of() : Arrays.stream(mentores.split("\n")).filter(m -> !m.isBlank()).toList();
	}

	int getSegundos() {
		return segundos;
	}

	boolean isAvaliado() {
		return avaliado;
	}

	Instant getConcluidoEm() {
		return concluidoEm;
	}

	Instant getEmitidoEm() {
		return emitidoEm;
	}

}
