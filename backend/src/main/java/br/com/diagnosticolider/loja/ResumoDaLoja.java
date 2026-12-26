package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.util.List;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** O que quem atende o Suporte vê da Loja ao lado da conversa: os créditos e os últimos pedidos da pessoa. Só lê. */
@Component
public class ResumoDaLoja {

	/** situacao: por extenso ("Em separação", "Concluído"). */
	public record Pedido(String numero, String item, String situacao, Instant feitoEm) {
	}

	public record DaConta(int creditos, List<Pedido> pedidos) {
	}

	private final CreditosDaLoja creditos;

	private final PedidoDaLojaRepository pedidos;

	ResumoDaLoja(CreditosDaLoja creditos, PedidoDaLojaRepository pedidos) {
		this.creditos = creditos;
		this.pedidos = pedidos;
	}

	@Transactional(readOnly = true)
	public DaConta daConta(Long contaId, int quantos) {
		return new DaConta(creditos.resumo(contaId).saldo(), pedidos.findByContaIdOrderByFeitoEmDescIdDesc(contaId)
			.stream()
			.limit(quantos)
			.map(p -> new Pedido(p.getNumero(), p.getItemNome(), situacao(p), p.getFeitoEm()))
			.toList());
	}

	private static String situacao(PedidoDaLoja p) {
		return switch (p.getSituacao()) {
			case ABERTO -> p.isAguardaAprovacao() ? "Aguarda confirmação" : p.getEtapas().get(Math.min(p.getEtapa(), p.getEtapas().size() - 1));
			case CONCLUIDO -> "Concluído";
			case CANCELADO -> "Cancelado";
			case RECUSADO -> "Recusado";
		};
	}

}
