package br.com.diagnosticolider.loja;

import java.net.URI;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.config.AppProperties;

/**
 * O que o portal do líder e o painel fazem com um pedido do mesmo jeito: o histórico, a devolução dos
 * créditos (cancelamento e recusa) e o pedido como o líder vê (as datas de cada etapa, a linha da escolha,
 * se ainda dá para cancelar).
 */
@Component
class PedidosDaLoja {

	/** Quem da equipe fez (nulo: o líder ou o sistema). */
	record Autor(Long id, String nome) {

		static final Autor SISTEMA = new Autor(null, null);

	}

	private final EventoDoPedidoRepository eventos;

	private final MovimentoDeCreditosRepository movimentos;

	private final ItemDaLojaRepository itens;

	private final ContasDaLoja contas;

	private final String urlPublica;

	PedidosDaLoja(EventoDoPedidoRepository eventos, MovimentoDeCreditosRepository movimentos, ItemDaLojaRepository itens, ContasDaLoja contas,
			AppProperties propriedades) {
		this.eventos = eventos;
		this.movimentos = movimentos;
		this.itens = itens;
		this.contas = contas;
		this.urlPublica = propriedades.urlPublica().replaceAll("/+$", "");
	}

	void evento(PedidoDaLoja p, EventoDoPedido.Tipo tipo, Integer etapa, String texto, Instant em, Autor autor) {
		eventos.save(new EventoDoPedido(p.getId(), tipo, etapa, texto, em, autor.id(), autor.nome()));
	}

	/** Os créditos voltam e a unidade volta ao estoque (o pedido já foi cancelado ou recusado). O teste não tirou nada do estoque. */
	void devolver(PedidoDaLoja p, String detalhe, Instant agora, Autor autor) {
		movimentos.save(new MovimentoDeCreditos(p.getContaId(), MovimentoDeCreditos.Tipo.DEVOLUCAO, p.getPreco(), p.getItemNome(),
				detalhe, p.getId(), agora, autor.id(), autor.nome()));
		if (contas.conta(p.getContaId()).filter(ContasDaLoja.Conta::teste).isEmpty()) {
			itens.travar(p.getItemId()).ifPresent(ItemDaLoja::devolverEstoque);
		}
	}

	/**
	 * A linha do que a pessoa escolheu, como aparece em Meus pedidos: a turma, a dedicatória, a pergunta e,
	 * no físico, o endereço (enquanto não for apagado).
	 */
	static String detalhe(PedidoDaLoja p) {
		List<String> partes = new ArrayList<>();
		if (p.getOpcaoTexto() != null) {
			partes.add(p.getOpcaoTexto());
		}
		if (p.getEscolhaTexto() != null) {
			partes.add(p.getEscolhaTexto());
		}
		Endereco e = p.getEndereco();
		if (e != null) {
			partes.add(e.linha());
		}
		else if (p.getEnderecoCidade() != null) {
			partes.add("Entregue em " + p.getEnderecoCidade() + ", " + p.getEnderecoUf());
		}
		return partes.isEmpty() ? null : String.join(" · ", partes);
	}

	/**
	 * O líder ainda pode cancelar: o pedido está aberto, e o item deixa cancelar nesta etapa. Num encontro, quem decide é a
	 * data, e não a etapa: até 2 dias antes ou, se a equipe mudou a data, até a hora.
	 */
	static boolean podeCancelar(PedidoDaLoja p, ItemDaLoja item, OpcaoDoItem opcao, Instant agora) {
		if (!p.isAberto() || item == null || item.getCancelaAte() < 0) {
			return false;
		}
		return opcao == null || opcao.getInicio() == null ? p.getEtapa() <= item.getCancelaAte()
				: RegrasDaLoja.cancelaAVaga(opcao.getInicio(), p.isRemarcado(), agora);
	}

	/** Quando cada etapa aconteceu, pelo histórico (a troca é a etapa 0). */
	static List<Instant> datas(PedidoDaLoja p, List<EventoDoPedido> doPedido) {
		Instant[] datas = new Instant[p.getEtapas().size()];
		datas[0] = p.getFeitoEm();
		for (EventoDoPedido e : doPedido) {
			if (e.getTipo() == EventoDoPedido.Tipo.ETAPA && e.getEtapa() != null && e.getEtapa() < datas.length) {
				datas[e.getEtapa()] = e.getEm();
			}
		}
		return Arrays.asList(datas);
	}

	static String situacao(PedidoDaLoja p) {
		return p.getSituacao().name().toLowerCase();
	}

	/** O pedido como o líder vê. */
	LojaDtos.Pedido doLider(PedidoDaLoja p, Map<Long, ItemDaLoja> porItem, Map<Long, OpcaoDoItem> porOpcao,
			List<EventoDoPedido> doPedido, Instant agora) {
		ItemDaLoja item = porItem.get(p.getItemId());
		OpcaoDoItem opcao = p.getOpcaoId() == null ? null : porOpcao.get(p.getOpcaoId());
		String link = p.getSituacao() == PedidoDaLoja.Situacao.CONCLUIDO && item != null
				&& item.getEntrega() == ItemDaLoja.Entrega.NA_HORA ? item.getLinkDeEntrega() : null;
		LojaDtos.Encontro encontro = encontro(p, item, opcao, agora);
		return new LojaDtos.Pedido(p.getNumero(), item == null ? null : item.getSlug(), p.getItemNome(),
				item == null ? "presente" : item.getIcone(), p.getPreco(),
				p.getFeitoEm(), p.getEtapa(), p.getEtapas(), datas(p, doPedido), p.getPrevistoEm(), p.getCanceladoEm(), situacao(p),
				detalhe(p), p.getRastreio(), p.isAguardaAprovacao(), podeCancelar(p, item, opcao, agora), link, p.getMotivo(),
				p.getExemplar(), encontro == null ? null : encontro.sala(), encontro);
	}

	/** O encontro de um pedido em andamento (nulo: o item não é um encontro, ou o pedido já terminou). */
	private LojaDtos.Encontro encontro(PedidoDaLoja p, ItemDaLoja item, OpcaoDoItem opcao, Instant agora) {
		if (opcao == null || opcao.getInicio() == null || !p.isAberto()) {
			return null;
		}
		Instant inicio = opcao.getInicio();
		Integer duracao = item == null ? null : item.getDuracaoMin();
		boolean noAr = !p.isAguardaAprovacao() && RegrasDaLoja.salaNoAr(inicio, duracao, agora);
		AgendaDoEncontro agenda = agenda(p, item, opcao);
		return new LojaDtos.Encontro(inicio, RegrasDaLoja.fim(inicio, duracao), FormatosDaLoja.diaComHora(inicio),
				p.getOpcaoAntes() == null ? null : EncontrosDaLoja.semRotulo(p.getOpcaoAntes()),
				noAr ? opcao.getLinkDaSala() : null, noAr && opcao.getLinkDaSala() == null,
				p.isRemarcado() ? inicio : inicio.minus(RegrasDaLoja.CANCELA_VAGA_ANTES), arquivoDaAgenda(p), agenda.google(),
				EncontrosDaLoja.levar(p));
	}

	/** O encontro como ele vai para a agenda da pessoa. */
	AgendaDoEncontro agenda(PedidoDaLoja p, ItemDaLoja item, OpcaoDoItem opcao) {
		Instant inicio = opcao.getInicio();
		return new AgendaDoEncontro(p.getAgenda(), p.getRemarcacoes(), p.getItemNome(), inicio,
				RegrasDaLoja.fim(inicio, item == null ? null : item.getDuracaoMin()), urlPublica + NotificacoesDaLoja.PEDIDOS + "#pedido-" + p.getId(),
				URI.create(urlPublica).getHost());
	}

	/** O endereço do arquivo .ics de um pedido, que abre sem senha ({@link AgendaDoEncontroController}). */
	String arquivoDaAgenda(PedidoDaLoja p) {
		return urlPublica + "/api/public/loja/agenda/" + p.getAgenda() + ".ics";
	}

}
