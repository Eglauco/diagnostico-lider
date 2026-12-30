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
				List.of("Pedido feito", "Confirmado", "Enviado", "Entregue"), 0, aprovacao, null, null, null, null, null, null, null), AGORA);
		return i;
	}

	/** Um encontro de 60 minutos, em que a pessoa escolhe a turma. */
	static ItemDaLoja encontro(int preco) {
		ItemDaLoja i = new ItemDaLoja("encontro-de-teste", AGORA);
		i.atualizar(new ItemDaLoja.Cadastro("Exigir com respeito", "Um encontro para o teste", preco, "conversa", ItemDaLoja.Entrega.AGENDADO,
				List.of("Uma hora ao vivo"), "Na data que você escolher", "Alê Prates, ao vivo", ItemDaLoja.Periodo.ABERTO, "1 vaga por vez",
				"Até 2 dias antes", List.of("Vaga reservada", "Encontro realizado"), 0, false, ItemDaLoja.Escolha.TURMA, null, null, null, null, null, 60),
				AGORA);
		return i;
	}

	static OpcaoDoItem turma(Duration faltam, Integer vagas, String link) {
		OpcaoDoItem o = new OpcaoDoItem(1L, 0);
		o.atualizar(null, null, AGORA.plus(faltam), vagas, link, true);
		return o;
	}

	static PedidoDaLoja pedido(Instant feito) {
		return new PedidoDaLoja(7L, item(300, ItemDaLoja.Entrega.AGENDADO, false), false, feito);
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

	/** Quem espera a equipe num encontro perde o link da sala e os lembretes: só o preço e o cadastro pedem aprovação. */
	@Test
	void aPrimeiraTrocaNaoEsperaNumEncontro() {
		assertThat(RegrasDaLoja.pedeAprovacao(encontro(120), true)).isFalse();
		assertThat(RegrasDaLoja.pedeAprovacao(encontro(1_200), true)).isTrue();
	}

	@Test
	void turmaFechaUmaHoraAntesEOHorarioASosUmDiaAntes() {
		assertThat(RegrasDaLoja.turmaAberta(turma(Duration.ofMinutes(61), 20, null), AGORA)).isTrue();
		assertThat(RegrasDaLoja.turmaAberta(turma(Duration.ofMinutes(59), 20, null), AGORA)).isFalse();
		assertThat(RegrasDaLoja.turmaAberta(turma(Duration.ofMinutes(61), null, null), AGORA)).isTrue();
		assertThat(RegrasDaLoja.turmaAberta(turma(Duration.ofHours(25), 1, null), AGORA)).isTrue();
		assertThat(RegrasDaLoja.turmaAberta(turma(Duration.ofHours(20), 1, null), AGORA)).isFalse();
		OpcaoDoItem inativa = turma(Duration.ofDays(5), 20, null);
		inativa.atualizar(null, null, AGORA.plus(Duration.ofDays(5)), 20, null, false);
		assertThat(RegrasDaLoja.turmaAberta(inativa, AGORA)).isFalse();
	}

	@Test
	void oLinkDaSalaVaiDaVesperaAteUmaHoraDepoisDoFim() {
		Instant inicio = AGORA;
		assertThat(RegrasDaLoja.fim(inicio, 60)).isEqualTo(inicio.plus(Duration.ofHours(1)));
		assertThat(RegrasDaLoja.fim(inicio, null)).isEqualTo(inicio.plus(Duration.ofHours(2)));
		assertThat(RegrasDaLoja.salaNoAr(inicio, 60, inicio.minus(Duration.ofHours(25)))).isFalse();
		assertThat(RegrasDaLoja.salaNoAr(inicio, 60, inicio.minus(Duration.ofHours(24)))).isTrue();
		assertThat(RegrasDaLoja.salaNoAr(inicio, 60, inicio.plus(Duration.ofMinutes(119)))).isTrue();
		assertThat(RegrasDaLoja.salaNoAr(inicio, 60, inicio.plus(Duration.ofMinutes(121)))).isFalse();
	}

	@Test
	void cancelaAteDoisDiasAntesOuAteAHoraSeAEquipeMudouAData() {
		Instant inicio = AGORA.plus(Duration.ofHours(47));
		assertThat(RegrasDaLoja.cancelaAVaga(inicio, false, AGORA)).isFalse();
		assertThat(RegrasDaLoja.cancelaAVaga(inicio, true, AGORA)).isTrue();
		assertThat(RegrasDaLoja.cancelaAVaga(AGORA.plus(Duration.ofHours(49)), false, AGORA)).isTrue();
		assertThat(RegrasDaLoja.cancelaAVaga(AGORA.minus(Duration.ofMinutes(1)), true, AGORA)).isFalse();

		ItemDaLoja item = encontro(120);
		PedidoDaLoja p = new PedidoDaLoja(7L, item, false, AGORA);
		OpcaoDoItem turma = turma(Duration.ofHours(47), 20, null);
		p.escolher(1L, EncontrosDaLoja.escolhida(turma), null, null);
		assertThat(PedidosDaLoja.podeCancelar(p, item, turma, AGORA)).isFalse();
		p.lembrar(AGORA);
		p.remarcar("Turma de quinta, 14 de janeiro, às 19h");
		assertThat(PedidosDaLoja.podeCancelar(p, item, turma, AGORA)).isTrue();
		assertThat(p.getOpcaoAntes()).isEqualTo("Turma de segunda, 14 de dezembro, às 14h");
		assertThat(p.getOpcaoTexto()).isEqualTo("Turma de quinta, 14 de janeiro, às 19h");
		assertThat(p.getLembreteEm()).as("os lembretes valem para a data nova").isNull();
	}

	/** A equipe tem 2 dias úteis para confirmar, mas nunca além da véspera, quando sai o link da sala. */
	@Test
	void aConfirmacaoDeUmEncontroNaoPassaDaVespera() {
		ItemDaLoja item = encontro(1_200);
		OpcaoDoItem longe = turma(Duration.ofDays(20), 15, null);
		OpcaoDoItem perto = turma(Duration.ofHours(40), 15, null);
		assertThat(LojaDoLider.previsao(item, longe, true, AGORA)).isEqualTo(FormatosDaLoja.diasUteis(AGORA, 2));
		assertThat(LojaDoLider.previsao(item, perto, true, AGORA)).isEqualTo(AGORA.plus(Duration.ofHours(16)));
		assertThat(LojaDoLider.previsao(item, turma(Duration.ofHours(5), 15, null), true, AGORA)).isEqualTo(AGORA);
		assertThat(LojaDoLider.previsao(item, perto, false, AGORA)).isEqualTo(perto.getInicio());
	}

	@Test
	void oQueAPessoaLeDaSalaDependeDeQuantoFalta() {
		assertThat(EncontrosDaLoja.daSala(turma(Duration.ofDays(5), 20, "https://exemplo.test/sala"), AGORA))
			.isEqualTo("O link da sala chega um dia antes, por e-mail e em Meus pedidos.");
		assertThat(EncontrosDaLoja.daSala(turma(Duration.ofHours(20), 20, "https://exemplo.test/sala"), AGORA)).isEqualTo("O link da sala está em Meus pedidos.");
		assertThat(EncontrosDaLoja.daSala(turma(Duration.ofHours(20), 20, null), AGORA))
			.isEqualTo("A equipe manda o link da sala por aqui, antes do início.");
		assertThat(EncontrosDaLoja.escolhida(turma(Duration.ofDays(2), 1, null))).startsWith("Horário de ");
	}

	@Test
	void oQueAPessoaQuerLevarVoltaInteiroParaAEquipe() {
		PedidoDaLoja p = new PedidoDaLoja(7L, encontro(120), false, AGORA);
		p.escolher(1L, "Turma de quinta, 14 de janeiro, às 19h", EncontrosDaLoja.paraOEncontro("Como cobrar quem era meu “colega”?"), null);
		assertThat(EncontrosDaLoja.levar(p)).isEqualTo("Como cobrar quem era meu “colega”?");
		assertThat(PedidosDaLoja.detalhe(p)).isEqualTo("Turma de quinta, 14 de janeiro, às 19h · Para o encontro: “Como cobrar quem era meu “colega”?”");
		p.escolher(1L, "Turma de quinta, 14 de janeiro, às 19h", null, null);
		assertThat(EncontrosDaLoja.levar(p)).isNull();
	}

	@Test
	void hojeAmanhaEODiaDaSemana() {
		assertThat(FormatosDaLoja.quandoE(AGORA.plus(Duration.ofHours(4)), AGORA)).isEqualTo("Hoje");
		assertThat(FormatosDaLoja.quandoE(AGORA.plus(Duration.ofHours(20)), AGORA)).isEqualTo("Amanhã");
		assertThat(FormatosDaLoja.quandoE(AGORA.plus(Duration.ofDays(3)), AGORA)).isEqualTo("Terça");
		assertThat(FormatosDaLoja.hora(Instant.parse("2026-12-12T04:00:00Z"))).isEqualTo("à 1h");
		assertThat(FormatosDaLoja.hora(Instant.parse("2026-12-12T11:30:00Z"))).isEqualTo("às 8h30");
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
