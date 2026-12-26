package br.com.diagnosticolider.mensagens;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.comunidade.LideresDaComunidade;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Impedimento;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Parada;
import br.com.diagnosticolider.mensagens.QuemPodeEscrever.Situacao;

/** Se dá para escrever numa conversa e o que a pessoa lê quando não dá. */
class QuemPodeEscreverTest {

	private static final Instant AGORA = Instant.parse("2026-12-23T15:00:00Z");

	private static final long EU = 1;

	private static final long ELA = 2;

	private static final Ajuste LIGADA = new Ajuste(true, false, false, true, null, null);

	private static final Ajuste DESLIGADA = new Ajuste(false, false, false, true, null, null);

	private static final Ajuste SUSPENSA = new Ajuste(true, false, false, true, null, AGORA.plus(Duration.ofDays(7)));

	private static final ChavesGerais.Geral TUDO = new ChavesGerais.Geral(true, true, true, ChavesGerais.QuemComeca.TODOS, null, null);

	private final BancoDasConversas conversas = mock(BancoDasConversas.class);

	private final LideresDaComunidade lideres = mock(LideresDaComunidade.class);

	private final QuemPodeEscrever regra = new QuemPodeEscrever(conversas, lideres);

	/** A situação de cada teste: muda só o que ele quer mostrar. */
	private Ajuste meu = LIGADA;

	private Ajuste dela = LIGADA;

	private boolean aceitouRegras = true;

	private boolean elaMentora;

	private boolean aVista = true;

	private boolean bloqueei;

	private boolean bloqueou;

	private boolean contaDelaSaiu;

	private Conversa conversa;

	private ChavesGerais.Geral geral = TUDO;

	@BeforeEach
	void contaAntigaESemPedidos() {
		when(conversas.contaCriadaEm(anyLong())).thenReturn(AGORA.minus(Duration.ofDays(200)));
	}

	private Vista vista() {
		var eu = new LideresDaComunidade.Eu(EU, "eu-1", "Lia Souza", aceitouRegras, false);
		var cartao = new LideresDaComunidade.Lider("ana-2", "Ana Prado", null, null, "#fff", null, null, null);
		var outra = contaDelaSaiu ? null
				: new LideresDaComunidade.Outra(new LideresDaComunidade.Conta(ELA, "ana-2", elaMentora), cartao, aVista, bloqueei, bloqueou);
		return new Vista(new EntradaNasMensagens.Contexto(eu, meu, geral, AGORA), "ana-2", conversa, null, outra, dela);
	}

	private Parada parada() {
		return regra.parada(vista());
	}

	private Impedimento impedimento() {
		Parada p = parada();
		return p == null ? null : p.impedimento();
	}

	private static Conversa conversa(Conversa.Situacao situacao, long pedidaPor, Instant pedidoApagadoEm) {
		return new Conversa(9, EU, ELA, pedidaPor, situacao, null, null, 1, 1, 0, AGORA.minus(Duration.ofHours(3)), null, pedidoApagadoEm,
				AGORA.minus(Duration.ofHours(3)), null);
	}

	@Test
	void aSituacaoDizDeQuemEAVez() {
		assertThat(QuemPodeEscrever.situacao(null, EU)).isEqualTo(Situacao.NOVA);
		Conversa pedido = conversa(Conversa.Situacao.PEDIDO, EU, null);
		assertThat(QuemPodeEscrever.situacao(pedido, EU)).isEqualTo(Situacao.PEDIDO_ENVIADO);
		assertThat(QuemPodeEscrever.situacao(pedido, ELA)).isEqualTo(Situacao.PEDIDO_RECEBIDO);
		assertThat(QuemPodeEscrever.situacao(conversa(Conversa.Situacao.ACEITA, EU, null), ELA)).isEqualTo(Situacao.ACEITA);
		assertThat(QuemPodeEscrever.situacao(conversa(Conversa.Situacao.PEDIDO, EU, AGORA), ELA)).as("quem pediu apagou o pedido").isEqualTo(Situacao.NOVA);
	}

	@Test
	void quemPediuNaoDescobreQueFoiRecusado() {
		conversa = conversa(Conversa.Situacao.RECUSADA, EU, null);
		assertThat(QuemPodeEscrever.situacao(conversa, EU)).isEqualTo(Situacao.PEDIDO_ENVIADO);
		Parada recusada = parada();
		conversa = conversa(Conversa.Situacao.PEDIDO, EU, null);
		assertThat(parada()).isEqualTo(recusada);
		assertThat(recusada.frase()).isEqualTo("Pedido enviado. Se Ana aceitar, vocês continuam por aqui.");
	}

	@Test
	void quemRecebeuEscreveEComIssoAceita() {
		conversa = conversa(Conversa.Situacao.PEDIDO, ELA, null);
		assertThat(parada()).isNull();
		conversa = conversa(Conversa.Situacao.RECUSADA, ELA, null);
		assertThat(parada()).as("mudou de ideia depois de recusar").isNull();
	}

	@Test
	void oQueEMeuVemAntesDoQueEDela() {
		dela = DESLIGADA;
		meu = Ajuste.SEM_ESCOLHA;
		assertThat(impedimento()).isEqualTo(Impedimento.ATIVAR);
		meu = DESLIGADA;
		assertThat(impedimento()).isEqualTo(Impedimento.DESLIGADAS);
		meu = SUSPENSA;
		assertThat(impedimento()).isEqualTo(Impedimento.SUSPENSA);
		meu = LIGADA;
		aceitouRegras = false;
		assertThat(impedimento()).isEqualTo(Impedimento.REGRAS);
	}

	@Test
	void quemNaoRecebeTemSempreAMesmaFrase() {
		conversa = conversa(Conversa.Situacao.ACEITA, EU, null);
		dela = DESLIGADA;
		Parada desligou = parada();
		assertThat(desligou).isEqualTo(new Parada(Impedimento.INDISPONIVEL, "Ana Prado não está recebendo mensagens."));
		dela = SUSPENSA;
		assertThat(parada()).isEqualTo(desligou);
		dela = LIGADA;
		bloqueou = true;
		assertThat(parada()).isEqualTo(desligou);
		bloqueou = false;
		aVista = false;
		assertThat(parada()).isEqualTo(desligou);
	}

	@Test
	void oQueSeMostraDelaNaoMudaComOMotivo() {
		assertThat(QuemPodeEscrever.disponivel(vista())).isTrue();
		bloqueou = true;
		assertThat(QuemPodeEscrever.disponivel(vista())).as("bloqueou").isFalse();
		bloqueou = false;
		dela = DESLIGADA;
		assertThat(QuemPodeEscrever.disponivel(vista())).as("desligou").isFalse();
		dela = SUSPENSA;
		assertThat(QuemPodeEscrever.disponivel(vista())).as("a equipe pausou").isFalse();
		dela = LIGADA;
		aVista = false;
		assertThat(QuemPodeEscrever.disponivel(vista())).as("o perfil não está à vista").isFalse();
		aVista = true;
		contaDelaSaiu = true;
		assertThat(QuemPodeEscrever.disponivel(vista())).as("a conta saiu").isFalse();
		contaDelaSaiu = false;
		bloqueei = true;
		assertThat(QuemPodeEscrever.disponivel(vista())).as("eu bloqueei: ela continua recebendo").isTrue();
	}

	@Test
	void oMentorSoRecebeDepoisDeLigarEOLiderRecebeAteDizerQueNao() {
		dela = Ajuste.SEM_ESCOLHA;
		assertThat(parada()).as("um líder que ainda não escolheu recebe o pedido").isNull();
		elaMentora = true;
		assertThat(impedimento()).isEqualTo(Impedimento.INDISPONIVEL);
		dela = LIGADA;
		assertThat(parada()).isNull();
	}

	@Test
	void quemBloqueouLeQueFoiEleENaoAFraseNeutra() {
		bloqueei = true;
		assertThat(parada()).isEqualTo(new Parada(Impedimento.BLOQUEADA, "Você bloqueou Ana Prado. Desbloqueie para voltar a conversar."));
	}

	@Test
	void aContaExcluidaDeixaAConversaParaLer() {
		contaDelaSaiu = true;
		conversa = conversa(Conversa.Situacao.ACEITA, EU, null);
		assertThat(parada().impedimento()).isEqualTo(Impedimento.INDISPONIVEL);
		assertThat(parada().frase()).startsWith("Esta conta foi excluída.");
	}

	@Test
	void osLimitesSaoSoParaComecar() {
		when(conversas.pedidosAbertos(anyLong(), any())).thenReturn(RegrasDasMensagens.PEDIDOS_ABERTOS);
		assertThat(impedimento()).isEqualTo(Impedimento.COTA);
		conversa = conversa(Conversa.Situacao.ACEITA, EU, null);
		assertThat(parada()).as("a conversa que já existe continua").isNull();
	}

	@Test
	void aContaNovaComecaMenosConversasPorDia() {
		when(conversas.comecadas(anyLong(), any())).thenReturn(RegrasDasMensagens.PEDIDOS_POR_DIA_NO_COMECO);
		assertThat(parada()).as("conta de 200 dias").isNull();
		when(conversas.contaCriadaEm(anyLong())).thenReturn(AGORA.minus(Duration.ofDays(3)));
		assertThat(parada().frase()).isEqualTo("Você já começou 5 conversas hoje. Amanhã você pode começar outras.");
	}

	@Test
	void quemApagouOPedidoEsperaUmDia() {
		conversa = conversa(Conversa.Situacao.PEDIDO, EU, AGORA.minus(Duration.ofHours(2)));
		assertThat(parada().frase()).isEqualTo("Você apagou o seu pedido. Amanhã você pode mandar outro.");
		conversa = conversa(Conversa.Situacao.PEDIDO, EU, AGORA.minus(Duration.ofHours(25)));
		assertThat(parada()).isNull();
	}

	@Test
	void aDenunciaEmRevisaoSoImpedeDeComecarENaoDizQueHaUma() {
		geral = new ChavesGerais.Geral(true, false, true, ChavesGerais.QuemComeca.TODOS, null, null);
		Parada daChave = parada();
		geral = TUDO;
		meu = new Ajuste(true, false, false, true, AGORA, null);
		assertThat(parada()).isEqualTo(daChave);
		assertThat(daChave.impedimento()).isEqualTo(Impedimento.PAUSADAS);
		assertThat(daChave.frase()).doesNotContainIgnoringCase("denúncia");
		conversa = conversa(Conversa.Situacao.ACEITA, EU, null);
		assertThat(parada()).isNull();
	}

	@Test
	void asChavesDaEquipe() {
		geral = new ChavesGerais.Geral(true, false, true, ChavesGerais.QuemComeca.TODOS, null, null);
		assertThat(impedimento()).isEqualTo(Impedimento.PAUSADAS);
		geral = new ChavesGerais.Geral(true, true, true, ChavesGerais.QuemComeca.JA_SE_FALARAM, null, null);
		assertThat(impedimento()).isEqualTo(Impedimento.SO_CONHECIDOS);
		when(lideres.conversaram(EU, ELA)).thenReturn(true);
		assertThat(parada()).isNull();
	}

	@Test
	void aNovaMensagemAvisaQuandoNaoDaParaComecarConversaNenhuma() {
		assertThat(regra.paraComecarAlguma(vista().de())).isNull();
		geral = new ChavesGerais.Geral(true, false, true, ChavesGerais.QuemComeca.TODOS, null, null);
		assertThat(regra.paraComecarAlguma(vista().de())).isEqualTo(parada());
		geral = TUDO;
		when(conversas.comecadas(anyLong(), any())).thenReturn(RegrasDasMensagens.PEDIDOS_POR_DIA);
		assertThat(regra.paraComecarAlguma(vista().de())).isEqualTo(parada());
		assertThat(parada().impedimento()).isEqualTo(Impedimento.COTA);
	}

	@Test
	void oQueDependeDeComQuemNaoFechaANovaMensagem() {
		geral = new ChavesGerais.Geral(true, true, true, ChavesGerais.QuemComeca.JA_SE_FALARAM, null, null);
		assertThat(regra.paraComecarAlguma(vista().de())).as("ainda dá para falar com um conhecido").isNull();
		geral = TUDO;
		conversa = conversa(Conversa.Situacao.PEDIDO, EU, AGORA.minus(Duration.ofHours(2)));
		assertThat(regra.paraComecarAlguma(vista().de())).as("o pedido apagado é só com esta pessoa").isNull();
	}

	@Test
	void aPausaSemPrazoNaoMostraUmaDataDoAno9999() {
		assertThat(QuemPodeEscrever.suspensa(RegrasDasMensagens.SEM_PRAZO, AGORA)).isEqualTo("A equipe pausou as suas mensagens até liberar de novo.");
		assertThat(QuemPodeEscrever.suspensa(AGORA.plus(Duration.ofDays(7)), AGORA)).contains("30 de dezembro").doesNotContain("9999");
	}

}
