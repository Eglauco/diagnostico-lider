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

/** Uma linha do histórico do pedido. usuario: quem da equipe fez (nulo: o líder ou o sistema). */
@Entity
@Table(name = "loja_evento")
class EventoDoPedido {

	enum Tipo {
		CRIADO, APROVADO, ETAPA, RASTREIO, PREVISAO, NOTA, CANCELADO, RECUSADO, ENDERECO_APAGADO, REMARCADO
	}

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "pedido_id", nullable = false)
	private Long pedidoId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private Tipo tipo;

	private Integer etapa;

	@Column(length = 500)
	private String texto;

	@Column(nullable = false)
	private Instant em;

	@Column(name = "usuario_id")
	private Long usuarioId;

	@Column(name = "usuario_nome", length = 120)
	private String usuarioNome;

	protected EventoDoPedido() {
	}

	EventoDoPedido(Long pedidoId, Tipo tipo, Integer etapa, String texto, Instant em, Long usuarioId, String usuarioNome) {
		this.pedidoId = pedidoId;
		this.tipo = tipo;
		this.etapa = etapa;
		this.texto = texto == null || texto.length() <= 500 ? texto : texto.substring(0, 499) + "…";
		this.em = em;
		this.usuarioId = usuarioId;
		this.usuarioNome = usuarioNome;
	}

	Long getId() {
		return id;
	}

	Long getPedidoId() {
		return pedidoId;
	}

	Tipo getTipo() {
		return tipo;
	}

	Integer getEtapa() {
		return etapa;
	}

	String getTexto() {
		return texto;
	}

	Instant getEm() {
		return em;
	}

	String getUsuarioNome() {
		return usuarioNome;
	}

}
