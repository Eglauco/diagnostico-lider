package br.com.diagnosticolider.loja;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;

class RegrasDaLojaTest {

	/** Sábado, 12 de dezembro de 2026, 15h em Brasília. */
	static final Instant AGORA = Instant.parse("2026-12-12T18:00:00Z");

	static final LocalDate HOJE = LocalDate.of(2026, 12, 12);

	static ItemDaLoja item(int preco, ItemDaLoja.Entrega entrega, boolean aprovacao) {
		ItemDaLoja i = new ItemDaLoja("item-de-teste", AGORA);
		i.atualizar(new ItemDaLoja.Cadastro("Item de teste", "Um item para o teste", preco, "livro", entrega,
				List.of("O que chega"), "Em até 2 dias úteis", "A equipe", null, null, "Até a confirmação",
				List.of("Pedido feito", "Confirmado", "Enviado", "Entregue"), 0, aprovacao, null, null, null, null, null, null), AGORA);
		return i;
	}

	static PedidoDaLoja pedido(Instant feito) {
		return new PedidoDaLoja(7L, item(300, ItemDaLoja.Entrega.AGENDADO, false), null, false, feito);
	}

	@Test
	void limiteDoTrimestreMostraQuandoAbreDeNovo() {
		String texto = RegrasDaLoja.limite(ItemDaLoja.Periodo.TRIMESTRE, List.of(pedido(Instant.parse("2026-11-10T12:00:00Z"))), HOJE);
		assertThat(texto).isEqualTo("Você já pediu este item neste trimestre. De novo a partir de 1º de janeiro.");
		assertThat(RegrasDaLoja.limite(ItemDaLoja.Periodo.TRIMESTRE, List.of(pedido(Instant.parse("2026-09-30T12:00:00Z"))), HOJE))
			.isNull();
	}

	@Test
	void limiteDoAnoESempre() {
		List<PedidoDaLoja> em2026 = List.of(pedido(Instant.parse("2026-03-02T12:00:00Z")));
		assertThat(RegrasDaLoja.limite(ItemDaLoja.Periodo.ANO, em2026, HOJE))
			.isEqualTo("Você já pediu este item neste ano. De novo a partir de 1º de janeiro.");
		assertThat(RegrasDaLoja.limite(ItemDaLoja.Periodo.SEMPRE, em2026, HOJE)).isEqualTo("Você já pediu este item em 2 de março.");
		assertThat(RegrasDaLoja.limite(null, em2026, HOJE)).isNull();
		assertThat(RegrasDaLoja.limite(ItemDaLoja.Periodo.SEMPRE, List.of(), HOJE)).isNull();
	}

	@Test
	void limiteAbertoSoBarraComPedidoEmAndamento() {
		PedidoDaLoja p = pedido(AGORA.minus(Duration.ofDays(3)));
		assertThat(RegrasDaLoja.limite(ItemDaLoja.Periodo.ABERTO, List.of(p), HOJE)).isEqualTo("Você já tem um pedido deste item em andamento.");
		p.concluirNaHora(AGORA);
		assertThat(RegrasDaLoja.limite(ItemDaLoja.Periodo.ABERTO, List.of(p), HOJE)).isNull();
	}

	@Test
	void tresTrocasPorMes() {
		assertThat(RegrasDaLoja.limiteDoMes(2, HOJE)).isNull();
		assertThat(RegrasDaLoja.limiteDoMes(3, HOJE)).isEqualTo("Você já fez 3 pedidos neste mês. De novo a partir de 1º de janeiro.");
	}

	@Test
	void aprovacaoNosFisicosNosCarosNaPrimeiraTrocaENoCadastro() {
		assertThat(RegrasDaLoja.pedeAprovacao(item(300, ItemDaLoja.Entrega.NA_HORA, false), false)).isFalse();
		assertThat(RegrasDaLoja.pedeAprovacao(item(300, ItemDaLoja.Entrega.NA_HORA, false), true)).isTrue();
		assertThat(RegrasDaLoja.pedeAprovacao(item(1_200, ItemDaLoja.Entrega.NA_HORA, false), false)).isTrue();
		assertThat(RegrasDaLoja.pedeAprovacao(item(1_199, ItemDaLoja.Entrega.AGENDADO, false), false)).isFalse();
		assertThat(RegrasDaLoja.pedeAprovacao(item(300, ItemDaLoja.Entrega.FISICO, false), false)).isTrue();
		assertThat(RegrasDaLoja.pedeAprovacao(item(300, ItemDaLoja.Entrega.AGENDADO, true), false)).isTrue();
	}

	@Test
	void turmaFechaUmDiaAntes() {
		OpcaoDoItem turma = new OpcaoDoItem(1L, 0);
		turma.atualizar(null, null, AGORA.plus(Duration.ofHours(30)), 20, null, true);
		assertThat(RegrasDaLoja.turmaAberta(turma, AGORA)).isTrue();
		turma.atualizar(null, null, AGORA.plus(Duration.ofHours(20)), 20, null, true);
		assertThat(RegrasDaLoja.turmaAberta(turma, AGORA)).isFalse();
		turma.atualizar(null, null, AGORA.plus(Duration.ofDays(5)), 20, null, false);
		assertThat(RegrasDaLoja.turmaAberta(turma, AGORA)).isFalse();
	}

	@Test
	void textoDasVagas() {
		assertThat(RegrasDaLoja.vagas(null)).isNull();
		assertThat(RegrasDaLoja.vagas(1)).isEqualTo("1 vaga");
		assertThat(RegrasDaLoja.vagas(4)).isEqualTo("Restam 4 vagas");
		assertThat(RegrasDaLoja.vagas(14)).isEqualTo("14 vagas");
	}

	@Test
	void exemplarLivreReaproveitaONumeroDoCancelado() {
		PedidoDaLoja um = pedido(AGORA);
		um.escolher(null, null, null, 1);
		PedidoDaLoja dois = pedido(AGORA);
		dois.escolher(null, null, null, 2);
		PedidoDaLoja quatro = pedido(AGORA);
		quatro.escolher(null, null, null, 4);
		assertThat(RegrasDaLoja.exemplarLivre(List.of(um, dois, quatro), 5)).isEqualTo(3);
		assertThat(RegrasDaLoja.exemplarLivre(List.of(um, dois), 2)).isNull();
	}

	@Test
	void tiragemPorTrimestreEPorAno() {
		assertThat(RegrasDaLoja.inicioDaEdicao(ItemDaLoja.PeriodoDaEdicao.TRIMESTRE, HOJE)).isEqualTo(LocalDate.of(2026, 10, 1));
		assertThat(RegrasDaLoja.proximaEdicao(ItemDaLoja.PeriodoDaEdicao.TRIMESTRE, HOJE)).isEqualTo(LocalDate.of(2027, 1, 1));
		assertThat(RegrasDaLoja.inicioDaEdicao(ItemDaLoja.PeriodoDaEdicao.ANO, HOJE)).isEqualTo(LocalDate.of(2026, 1, 1));
	}

	@Test
	void pedidoAvancaAteConcluirEApagaOEnderecoGuardandoACidade() {
		PedidoDaLoja p = pedido(AGORA);
		p.entregarEm(new Endereco("Clara", "30140-071", "Rua da Bahia", "120", "Apto 3", "Centro", "Belo Horizonte", "MG"));
		p.avancar(AGORA);
		p.avancar(AGORA);
		assertThat(p.isAberto()).isTrue();
		assertThat(p.getEtapa()).isEqualTo(p.ultimaEtapa() - 1);
		p.avancar(AGORA);
		assertThat(p.getSituacao()).isEqualTo(PedidoDaLoja.Situacao.CONCLUIDO);
		p.apagarEndereco(AGORA);
		assertThat(p.getEndereco()).isNull();
		assertThat(PedidosDaLoja.detalhe(p)).contains("Belo Horizonte, MG");
	}

	@Test
	void enderecoDoFisicoNormalizaCepEUf() {
		Endereco e = LojaDoLider.endereco(new LojaDtos.Endereco(" Clara  Souza ", "30140071", "Rua da Bahia", "120", "", "Centro",
				"Belo Horizonte", "mg"));
		assertThat(e.nome()).isEqualTo("Clara Souza");
		assertThat(e.cep()).isEqualTo("30140-071");
		assertThat(e.complemento()).isNull();
		assertThat(e.uf()).isEqualTo("MG");
		assertThatThrownBy(() -> LojaDoLider.endereco(new LojaDtos.Endereco("Clara", "30140071", "Rua", "1", null, "Centro", "BH", "XX")))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("estado");
		assertThatThrownBy(() -> LojaDoLider.endereco(new LojaDtos.Endereco("Clara", "301", "Rua", "1", null, "Centro", "BH", "MG")))
			.isInstanceOf(RegraNegocioException.class)
			.hasMessageContaining("CEP");
	}

}
