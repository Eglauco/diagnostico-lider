package br.com.diagnosticolider.loja;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** O que a API da Store recebe e devolve (o portal do líder, o painel e o Portal do Gestor). */
public final class LojaDtos {

	private LojaDtos() {
	}

	// ------------------------------------------------------------------ o portal do líder

	/** Os pedidos para esta pessoa: abertos ou não e por quê (geral ou equipe). empresa: a de onde o líder veio. */
	public record Trocas(boolean ligadas, String motivo, String empresa) {
	}

	/** Uma foto do item, na S3: o src em 480 px e o srcset com 1.200 px. */
	public record Foto(String legenda, String src, String srcset) {
	}

	public record Opcao(String id, String rotulo, String detalhe, Integer restam) {
	}

	public record Edicao(int total, int restam, String periodo) {
	}

	/** Por que o item não dá para trocar agora: em-breve, esgotado, limite ou consulta. */
	public record Bloqueio(String situacao, String titulo, String texto) {
	}

	/**
	 * Um item da vitrine, como o portal mostra. aprovacao: esta troca, para esta pessoa, passa pela equipe
	 * (os créditos ficam reservados até a confirmação).
	 */
	public record Item(String id, String nome, String resumo, int preco, String icone, String entrega,
			List<String> recebe, String quando, String quem, String limite, String cancelamento, List<String> etapas,
			int cancelaAte, boolean aprovacao, String escolha, List<Opcao> opcoes, boolean novo, List<Foto> fotos,
			Edicao edicao, int trocas, Bloqueio bloqueio) {
	}

	public record Endereco(String nome, String cep, String rua, String numero, String complemento, String bairro,
			String cidade, String uf) {
	}

	/** Uma linha do extrato (os ganhos dos pontos, as boas-vindas, as trocas, as devoluções e os ajustes). */
	public record Movimento(String id, Instant quando, String tipo, int valor, String titulo, String detalhe, String pedido) {
	}

	/** A Store para a pessoa: o saldo, as trocas, a meta, os avisos e o catálogo. */
	public record Vitrine(Trocas trocas, int saldo, int reservado, int noMes, String mes, Integer porSemana, String meta,
			int emAndamento, Movimento boasVindas, Endereco endereco, List<String> avisos, int trocasNoMes, int limiteDoMes,
			List<Item> itens) {
	}

	/**
	 * Um pedido, como o líder vê. datas: quando cada etapa aconteceu (nula: ainda não). previsto: a previsão da
	 * próxima etapa. link: o que o item entregue abre (os itens digitais).
	 */
	public record Pedido(String numero, String item, String nome, String icone, int preco, Instant feitoEm,
			int etapa, List<String> etapas, List<Instant> datas, Instant previsto, Instant cancelado, String situacao,
			String detalhe, String rastreio, boolean reservado, boolean podeCancelar, String link, String motivo,
			Integer exemplar, String sala) {
	}

	public record Extrato(int saldo, List<Movimento> movimentos) {
	}

	/**
	 * A troca. texto: a pergunta, o nome da dedicatória ou o e-mail de quem recebe a cópia da carta. semNome: a
	 * pergunta vai ao mentor sem o nome de quem perguntou.
	 */
	public record PedidoDeTroca(String item, Long opcao, String texto, Boolean comDedicatoria, Boolean semNome, Endereco endereco,
			boolean guardarEndereco) {
	}

	public record TrocaFeita(Pedido pedido, int saldo) {
	}

	public record Meta(String item) {
	}

	public record Aviso(boolean ligado) {
	}

	// ------------------------------------------------------------------ o painel do administrador

	/** Os números do topo da Store no painel. passivo: os créditos que todos têm para trocar. */
	public record Resumo(boolean trocasLigadas, Instant alteradaEm, String alteradaPor, int aguardando, int emAndamento,
			int concluidosNoMes, long passivo, long trocadosNoMes, int itensPublicados, int esgotados) {
	}

	public record Configuracao(boolean trocasLigadas) {
	}

	/** Uma linha da fila de pedidos. */
	public record PedidoNaFila(String numero, Instant feitoEm, Long itemId, String item, String icone,
			int preco, String situacao, boolean aguardaAprovacao, int etapa, List<String> etapas, String lider, String email,
			Long contaId, String empresa, Long empresaId, String escolha, String cidade, String rastreio, Instant previsto,
			boolean fisico) {
	}

	public record Evento(String tipo, Integer etapa, String texto, Instant em, String quem) {
	}

	/** O pedido inteiro, para a equipe: o endereço, o link da sala, o histórico e o que dá para fazer. */
	public record PedidoNoPainel(PedidoNaFila resumo, Endereco endereco, Instant enderecoApagadoEm, String opcao,
			String linkDaSala, Integer exemplar, String motivo, List<Evento> eventos, int saldoDoLider, boolean podeAprovar,
			boolean podeRecusar, boolean podeAvancar, String proximaEtapa, boolean podeCancelar) {
	}

	public record Motivo(String motivo) {
	}

	public record Avanco(String rastreio, LocalDate previsto) {
	}

	public record Rastreio(String rastreio) {
	}

	public record Previsao(LocalDate previsto) {
	}

	public record Nota(String texto) {
	}

	/** Um item na lista do painel, com o que acontece com ele agora. */
	public record ItemNaLista(Long id, String slug, String nome, int preco, String icone, String entrega,
			String situacao, Integer estoque, Integer edicaoTotal, Integer edicaoRestam, String edicaoPeriodo, int trocas,
			int abertos, int avisos, String miniatura) {
	}

	public record FotoNoPainel(Long id, String legenda, String src, String srcset) {
	}

	public record OpcaoNoPainel(Long id, int ordem, String rotulo, String detalhe, Instant inicio, Integer vagas,
			String linkDaSala, boolean ativa, int ocupadas, String descricao) {
	}

	/** O cadastro inteiro de um item (o editor do painel). */
	public record ItemNoPainel(Long id, String slug, String nome, String resumo, int preco, String icone,
			String entrega, List<String> recebe, String quando, String quem, String limitePeriodo, String limiteTexto,
			String cancelamento, List<String> etapas, int cancelaAte, boolean aprovacao, String escolha, Integer estoque,
			Integer edicaoTotal, String edicaoPeriodo, String situacao, LocalDate abreEm, LocalDate novoAte,
			String linkDeEntrega, List<FotoNoPainel> fotos, List<OpcaoNoPainel> opcoes, int trocas, int avisos,
			Instant atualizadoEm) {
	}

	/** O que o editor do painel manda (a situação e o estoque vão à parte). */
	public record CadastroDoItem(String slug, String nome, String resumo, Integer preco, String icone,
			String entrega, List<String> recebe, String quando, String quem, String limitePeriodo, String limiteTexto,
			String cancelamento, List<String> etapas, Integer cancelaAte, Boolean aprovacao, String escolha,
			Integer edicaoTotal, String edicaoPeriodo, LocalDate abreEm, LocalDate novoAte, String linkDeEntrega) {
	}

	public record SituacaoDoItem(String situacao) {
	}

	public record Estoque(Integer estoque) {
	}

	public record CadastroDaOpcao(String rotulo, String detalhe, Instant inicio, Integer vagas, String linkDaSala,
			Boolean ativa) {
	}

	public record LegendaDaFoto(String legenda) {
	}

	public record OrdemDasFotos(List<Long> ids) {
	}

	/** Uma conta na lista de créditos do painel. */
	public record SaldoDaConta(Long contaId, String nome, String email, int saldo, int ganhos, int trocados) {
	}

	/** O extrato de uma conta para a equipe, com os pedidos dela. */
	public record CreditosDaConta(Long contaId, String nome, String email, String empresa, int saldo, int ganhos,
			int trocados, List<Movimento> movimentos, List<PedidoNaFila> pedidos) {
	}

	public record Ajuste(Integer valor, String motivo) {
	}

	// ------------------------------------------------------------------ o acompanhamento (painel do administrador)

	/** Um pedido de um líder na aba Desenvolvimento do painel: nunca o endereço, a pergunta ou a dedicatória. */
	public record TrocaDoLider(String numero, Instant feitoEm, String item, int preco, String situacao,
			String etapa, String opcao) {
	}

	/** Os créditos e as trocas de um líder. */
	public record CreditosETrocas(int saldo, int ganhos, int trocados, int reservado, List<TrocaDoLider> trocas) {
	}

	/** A Store numa empresa (o Portal do Gestor só acompanha). lider: o id do convite, como na aba Desenvolvimento. */
	public record LiderNaLoja(Long lider, String nome, String email, int saldo, int ganhos, int trocados, int pedidos,
			int abertos, Instant ultimaTroca) {
	}

	public record ItemMaisTrocado(String item, int trocas, int creditos) {
	}

	public record LojaDaEmpresa(boolean geralLigada, int lideresComCreditos, int lideresQueTrocaram,
			long creditosGanhos, long creditosTrocados, long saldoEmAberto, int pedidosAbertos, int pedidosConcluidos,
			List<ItemMaisTrocado> maisTrocados, List<LiderNaLoja> lideres,
			List<TrocaNaEmpresa> trocas) {
	}

	/** Uma troca na lista da empresa (com o líder). */
	public record TrocaNaEmpresa(Long lider, String nome, TrocaDoLider troca) {
	}


	// ------------------------------------------------------------------ o ranking no painel e no Portal do Gestor

	/** Um mês para escolher: aaaa-mm e o nome ("dezembro de 2026"). */
	public record MesDoRanking(String mes, String nome) {
	}

	/**
	 * Um líder no ranking do grupo. lider: o id do convite, como na aba Desenvolvimento (nulo nos sem empresa);
	 * conta: a conta do portal (nula: ainda não entrou). posicao: nula sem pontos no mês. nomeVisivel: o líder
	 * mostra o nome aos colegas no Top 10 (sem isso, os colegas veem "Líder"). posicao: a do ranking de todos. empresa:
	 * a empresa de onde veio (nula: sem empresa).
	 */
	public record LiderNoRanking(Long lider, Long conta, String nome, String email, Integer posicao, boolean nomeVisivel, int pontos,
			Map<String, Integer> porTipo, int saldo, int trocas, String empresa) {
	}

	/**
	 * Os líderes de um grupo (uma empresa, os sem empresa ou todos) no ranking de todos, num mês. empresa: o id da
	 * empresa, 0 para os sem empresa ou nulo para todos. noRanking: quantos pontuaram no ranking de todos. lideres: quem
	 * respondeu o diagnóstico (nos sem empresa e em todos, quem pontuou); comConta: quantos já entraram no portal;
	 * pontuaram: quantos do grupo têm pontos no mês; corte: os pontos do 10º do ranking de todos.
	 */
	public record RankingDoGrupo(String grupo, Long empresa, String mes, String nomeDoMes, List<MesDoRanking> meses, boolean geralLigada,
			int noRanking, int lideres, int comConta, int pontuaram, int pontos, Integer media, Integer corte,
			Map<String, Integer> porTipo, List<LiderNoRanking> lista) {
	}

	public record LancamentoDoLider(int dia, String tipo, String titulo, String detalhe, int pontos) {
	}

	/** Um mês do líder: os pontos e a posição no grupo (nula sem pontos). */
	public record MesDoLider(String mes, String nome, int pontos, Integer posicao, int participantes) {
	}

	/**
	 * O desenvolvimento de um líder no ranking: o mês dia a dia, os meses anteriores, os créditos e as trocas. corte:
	 * os pontos do 10º lugar do grupo no mês (nulo com menos de 10 pontuando), a linha tracejada da curva.
	 */
	public record RankingDoLider(Long lider, Long conta, String nome, String email, String grupo, String mes, String nomeDoMes,
			List<MesDoRanking> meses, Integer posicao, int participantes, boolean nomeVisivel, int pontos, Map<String, Integer> porTipo,
			List<LancamentoDoLider> lancamentos, List<Integer> acumulado, int diasNoMes, List<MesDoLider> historico,
			CreditosETrocas creditos, Integer corte) {
	}

}
