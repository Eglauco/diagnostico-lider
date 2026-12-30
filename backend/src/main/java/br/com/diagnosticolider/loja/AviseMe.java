package br.com.diagnosticolider.loja;

import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * O "Avise-me". Um item volta a dar para pedir por muitos caminhos: a equipe publica, chega estoque, abre uma data, a tiragem recomeça no
 * trimestre, alguém cancela, os pedidos da Loja abrem. Quem decide se o aviso sai é sempre esta classe: enquanto não dá para pedir, ninguém
 * recebe nada e ninguém sai da lista.
 */
@Service
class AviseMe {

	private final ItemDaLojaRepository itens;

	private final OpcaoDoItemRepository opcoes;

	private final PedidoDaLojaRepository pedidos;

	private final ConfiguracaoDaLojaRepository configuracao;

	private final ContasDaLoja contas;

	private final NotificacoesDaLoja notificacoes;

	private final Clock clock;

	AviseMe(ItemDaLojaRepository itens, OpcaoDoItemRepository opcoes, PedidoDaLojaRepository pedidos, ConfiguracaoDaLojaRepository configuracao,
			ContasDaLoja contas, NotificacoesDaLoja notificacoes, Clock clock) {
		this.itens = itens;
		this.opcoes = opcoes;
		this.pedidos = pedidos;
		this.configuracao = configuracao;
		this.contas = contas;
		this.notificacoes = notificacoes;
		this.clock = clock;
	}

	/** Os pedidos da Loja estão abertos para os líderes (a chave geral do painel). */
	@Transactional(readOnly = true)
	public boolean pedidosAbertos() {
		return configuracao.findById(ConfiguracaoDaLoja.UNICA).map(ConfiguracaoDaLoja::isTrocasLigadas).orElse(false);
	}

	/** O item pode ter voltado. Se dá para pedir, quem esperava recebe o aviso e sai da lista. */
	@Transactional
	public void conferir(ItemDaLoja item) {
		if (item.getSituacao() != ItemDaLoja.Situacao.PUBLICADO || !pedidosAbertos()) {
			return;
		}
		Instant agora = clock.instant();
		if (item.isEncontro()) {
			turmaComVaga(item).ifPresent(turma -> notificacoes.dataAberta(tirarDaLista(item), item, turma, agora));
		}
		else if (temUnidade(item, agora)) {
			notificacoes.itemAbriu(tirarDaLista(item), item, "abriu:" + agora.toEpochMilli());
		}
	}

	/** Os pedidos da Loja abriram: confere todos os itens. */
	@Transactional
	public void conferirTodos() {
		itens.findAllByOrderByPrecoAscIdAsc().forEach(this::conferir);
	}

	/**
	 * O que volta sem a equipe mexer: a tiragem do trimestre novo e a unidade de um pedido cancelado. Os encontros ficam de fora, porque
	 * avisam na hora ({@link EncontrosDaLoja#vagaLivre}).
	 */
	@Transactional
	public void conferirSemData() {
		itens.findAllByOrderByPrecoAscIdAsc().stream().filter(i -> !i.isEncontro()).forEach(this::conferir);
	}

	/** A data mais perto que ainda aceita pedidos e tem vaga. */
	@Transactional(readOnly = true)
	public Optional<OpcaoDoItem> turmaComVaga(ItemDaLoja item) {
		Instant agora = clock.instant();
		List<OpcaoDoItem> turmas = opcoes.findByItemIdOrderByOrdemAscInicioAscIdAsc(item.getId())
			.stream()
			.filter(o -> o.isTurma() && RegrasDaLoja.turmaAberta(o, agora))
			.sorted(Comparator.comparing(OpcaoDoItem::getInicio))
			.toList();
		if (turmas.isEmpty()) {
			return Optional.empty();
		}
		Map<Long, Integer> ocupadas = new HashMap<>();
		pedidos.ocupadas(turmas.stream().map(OpcaoDoItem::getId).toList(), false).forEach(r -> ocupadas.put((Long) r[0], ((Number) r[1]).intValue()));
		return turmas.stream().filter(o -> o.getVagas() == null || ocupadas.getOrDefault(o.getId(), 0) < o.getVagas()).findFirst();
	}

	private boolean temUnidade(ItemDaLoja item, Instant agora) {
		if (item.getEstoque() != null && item.getEstoque() <= 0) {
			return false;
		}
		if (item.getEdicaoTotal() == null) {
			return true;
		}
		Instant desde = RegrasDaLoja.inicio(RegrasDaLoja.inicioDaEdicao(item.getEdicaoPeriodo(), RegrasDaLoja.dia(agora)));
		return pedidos.valendoDoItemDesde(item.getId(), desde, false).size() < item.getEdicaoTotal();
	}

	private Collection<ContasDaLoja.Conta> tirarDaLista(ItemDaLoja item) {
		return contas.contas(contas.esvaziarAvisos(item.getId())).values();
	}

}
