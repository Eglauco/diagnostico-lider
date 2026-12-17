package br.com.diagnosticolider.loja;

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
 * Os créditos que não vêm dos pontos: as boas-vindas, as trocas (negativas), as devoluções e os ajustes
 * da equipe (com motivo e quem fez). Nunca muda: um engano se corrige com outro ajuste.
 */
@Entity
@Table(name = "loja_movimento")
class MovimentoDeCreditos {

	enum Tipo {
		BOAS_VINDAS, TROCA, DEVOLUCAO, AJUSTE
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "conta_id", nullable = false)
	private Long contaId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private Tipo tipo;

	@Column(nullable = false)
	private int valor;

	@Column(nullable = false, length = 160)
	private String titulo;

	@Column(length = 300)
	private String detalhe;

	@Column(name = "pedido_id")
	private Long pedidoId;

	@Column(nullable = false)
	private Instant em;

	@Column(name = "usuario_id")
	private Long usuarioId;

	@Column(name = "usuario_nome", length = 120)
	private String usuarioNome;

	protected MovimentoDeCreditos() {
	}

	MovimentoDeCreditos(Long contaId, Tipo tipo, int valor, String titulo, String detalhe, Long pedidoId, Instant em,
			Long usuarioId, String usuarioNome) {
		this.contaId = contaId;
		this.tipo = tipo;
		this.valor = valor;
		this.titulo = titulo;
		this.detalhe = detalhe;
		this.pedidoId = pedidoId;
		this.em = em;
		this.usuarioId = usuarioId;
		this.usuarioNome = usuarioNome;
	}

	Long getId() {
		return id;
	}

	Long getContaId() {
		return contaId;
	}

	Tipo getTipo() {
		return tipo;
	}

	int getValor() {
		return valor;
	}

	String getTitulo() {
		return titulo;
	}

	String getDetalhe() {
		return detalhe;
	}

	Long getPedidoId() {
		return pedidoId;
	}

	Instant getEm() {
		return em;
	}

	String getUsuarioNome() {
		return usuarioNome;
	}

}
