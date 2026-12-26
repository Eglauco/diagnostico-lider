package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.portal.RegrasDoPush.Candidato;
import br.com.diagnosticolider.portal.RegrasDoPush.Decisao;

/** O que toca o celular, quando e com que texto. */
class RegrasDoPushTest {

	private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

	private static final Instant TARDE = Instant.parse("2026-12-22T18:00:00Z");

	private static Candidato aviso(long id, TipoDeAviso tipo, String chave) {
		return new Candidato(id, 1, tipo, chave, "Título " + id, "Texto " + id, "/portal-lider/x?n=" + id, null, TARDE, false,
				Set.of(), Set.of());
	}

	private static Candidato conversa(long id) {
		return aviso(id, TipoDeAviso.COMUNIDADE, "comunidade:post:" + id + ":2026-12-22");
	}

	private static List<Decisao> comMensagem(List<Decisao> decisoes) {
		return decisoes.stream().filter(d -> d.mensagem() != null).toList();
	}

	@Test
	void cadaTipoTocaNoSeuCanal() {
		assertThat(AssuntoDoPush.de(TipoDeAviso.COMUNIDADE, "comunidade:post:1:2026-12-22", false).canal()).isEqualTo("comunidade");
		assertThat(AssuntoDoPush.de(TipoDeAviso.CERTIFICADO, "certificado:x", false).canal()).isEqualTo("estudos");
		assertThat(AssuntoDoPush.de(TipoDeAviso.ESTREIA, "estreia:x", false).canal()).isEqualTo("estudos");
	}

	/** O app não tem a Loja nem os conteúdos que ainda não estrearam: o toque no aviso levaria a uma tela que não existe. */
	@Test
	void oQueNaoEstaNoAppNaoTocaNemQuandoAPessoaPediuParaLembrar() throws IOException {
		Path loja = Path.of("../app/src/dominio/loja.ts");
		if (Files.exists(loja)) {
			assertThat(Files.readString(loja)).contains("LOJA_NO_APP: boolean = " + AssuntoDoPush.LOJA_NO_APP + ";");
		}
		AssuntoDoPush daLoja = AssuntoDoPush.LOJA_NO_APP ? AssuntoDoPush.LOJA : null;
		assertThat(AssuntoDoPush.de(TipoDeAviso.LOJA, "loja:pedido:1:aprovado", false)).isEqualTo(daLoja);
		assertThat(AssuntoDoPush.de(TipoDeAviso.LOJA, "loja:pedido:1:aprovado", true)).isEqualTo(daLoja);
		assertThat(AssuntoDoPush.de(TipoDeAviso.EM_BREVE, "em-breve:x", true)).isNull();
	}

	/** Numa tela bloqueada, a decisão contaria a quem está por perto que a pessoa denunciou alguém. */
	@Test
	void aDecisaoDeUmaDenunciaFicaSoNoSinoDeQuemDenunciou() {
		assertThat(AssuntoDoPush.de(TipoDeAviso.COMUNIDADE, "comunidade:denuncia:90", false)).isNull();
		assertThat(AssuntoDoPush.de(TipoDeAviso.COMUNIDADE, "comunidade:denuncia:90:mudou", true)).isNull();
		assertThat(AssuntoDoPush.de(TipoDeAviso.COMUNIDADE, "comunidade:moderacao:90:revisao", false)).isNull();
		assertThat(AssuntoDoPush.de(TipoDeAviso.COMUNIDADE, "comunidade:moderacao:90:voltou", false)).isNull();
		assertThat(AssuntoDoPush.de(TipoDeAviso.COMUNIDADE, "comunidade:moderacao:90:removido", false)).isEqualTo(AssuntoDoPush.COMUNIDADE);
	}

	@Test
	void aConversaTemOCanalDelaEANoiteChegaSemSom() {
		var aviso = new MensagensNoCelular.Aviso("Ana Prado", "Escreveu para você", "ana-prado-1", 4);
		var dia = RegrasDoPush.daConversa(MensagensNoCelular.Origem.MENSAGENS, aviso, false);
		assertThat(dia.canal()).isEqualTo("mensagens");
		assertThat(dia.url()).isEqualTo("/portal-lider/mensagens/ana-prado-1");
		assertThat(RegrasDoPush.daConversa(MensagensNoCelular.Origem.MENSAGENS, aviso, true).canal()).isEqualTo(RegrasDoPush.CANAL_DA_NOITE);
	}

	@Test
	void oCombinadoTocaComoUmaMensagem() {
		assertThat(AssuntoDoPush.de(TipoDeAviso.COMBINADO, "combinado:7:0", false)).isEqualTo(AssuntoDoPush.MENSAGENS);
	}

	@Test
	void oRestoFicaNoSinoAMenosQueAPessoaTenhaPedidoParaLembrar() {
		for (TipoDeAviso tipo : List.of(TipoDeAviso.NOVIDADE, TipoDeAviso.SEMANA, TipoDeAviso.REVISAO, TipoDeAviso.MEDIR,
				TipoDeAviso.INDICACAO, TipoDeAviso.NOVO_MODULO)) {
			assertThat(AssuntoDoPush.de(tipo, "x", false)).as(tipo.name()).isNull();
			assertThat(AssuntoDoPush.de(tipo, "x", true)).as(tipo.name()).isEqualTo(AssuntoDoPush.ESTUDOS);
		}
	}

	@Test
	void oPedidoQueAPessoaAcabouDeFazerNaoToca() {
		List<Decisao> d = RegrasDoPush.decidir(List.of(aviso(1, TipoDeAviso.LOJA, "loja:pedido:7:criado")), 0);
		assertThat(d).singleElement().satisfies(x -> {
			assertThat(x.mensagem()).isNull();
			assertThat(x.motivo()).isEqualTo("só no sino");
		});
	}

	@Test
	void oAssuntoDesligadoNoCelularOuNoSinoNaoToca() {
		Candidato c = conversa(1);
		Candidato noCelular = new Candidato(1, 1, c.tipo(), c.chave(), c.titulo(), c.texto(), c.link(), null, TARDE, false, Set.of(),
				Set.of(AssuntoDoPush.COMUNIDADE));
		Candidato noSino = new Candidato(2, 1, c.tipo(), c.chave(), c.titulo(), c.texto(), c.link(), null, TARDE, false,
				Set.of(TipoDeAviso.Categoria.COMUNIDADE), Set.of());
		assertThat(RegrasDoPush.decidir(List.of(noCelular, noSino), 0)).extracting(Decisao::motivo)
			.containsOnly("desligado pela pessoa");
	}

	@Test
	void ateTresAvisosSaemSeparadosEMaisQueIssoViramUm() {
		assertThat(comMensagem(RegrasDoPush.decidir(List.of(conversa(1), conversa(2), conversa(3)), 0))).hasSize(3)
			.noneMatch(d -> d.mensagem().resumo());

		List<Decisao> cinco = RegrasDoPush.decidir(IntStream.rangeClosed(1, 5).mapToObj(RegrasDoPushTest::conversa).toList(), 0);
		assertThat(cinco).hasSize(5);
		assertThat(comMensagem(cinco)).singleElement().satisfies(d -> {
			assertThat(d.candidato().avisoId()).isEqualTo(5);
			assertThat(d.mensagem().titulo()).isEqualTo("Você tem 5 avisos novos");
			assertThat(d.mensagem().texto()).isEqualTo("Título 5 e mais 4.");
			assertThat(d.mensagem().url()).isEqualTo("/portal-lider/avisos");
			assertThat(d.mensagem().resumo()).isTrue();
		});
	}

	@Test
	void aComunidadeTemLimitePorDiaMasOsEstudosEAModeracaoPassam() {
		List<Decisao> d = RegrasDoPush.decidir(List.of(conversa(1), conversa(2), aviso(3, TipoDeAviso.CERTIFICADO, "certificado:x"),
				aviso(4, TipoDeAviso.COMUNIDADE, "comunidade:moderacao:9:removido")), RegrasDoPush.CONVERSAS_POR_DIA - 1);
		assertThat(comMensagem(d)).extracting(x -> x.candidato().avisoId()).containsExactly(1L, 3L, 4L);
		assertThat(d).filteredOn(x -> x.mensagem() == null).extracting(Decisao::motivo).containsExactly("limite do dia");
	}

	@Test
	void aDecisaoDaModeracaoNaoVaiEscritaNaTelaBloqueada() {
		var c = new Candidato(1, 1, TipoDeAviso.COMUNIDADE, "comunidade:moderacao:9:removido", "Removemos uma publicação sua",
				"Motivo: assédio.", "/portal-lider/comunidade/moderacao/9", null, TARDE, false, Set.of(), Set.of());
		RegrasDoPush.Mensagem m = RegrasDoPush.mensagem(c);
		assertThat(m.titulo() + m.texto()).doesNotContain("Removemos", "Motivo", "assédio");
		assertThat(m.url()).isEqualTo("/portal-lider/comunidade/moderacao/9");
	}

	@Test
	void semLinkOToqueAbreOConteudoEOTextoCompridoECortado() {
		var c = new Candidato(1, 1, TipoDeAviso.ESTREIA, "estreia:foco", "Estreou: Foco", "a".repeat(600), null, "foco", TARDE, false,
				Set.of(), Set.of());
		RegrasDoPush.Mensagem m = RegrasDoPush.mensagem(c);
		assertThat(m.url()).isEqualTo("/portal-lider?t=foco");
		assertThat(m.texto()).hasSize(240).endsWith("…");
	}

	@Test
	void oSilencioVaiDas21hAs8hNoFusoDoAparelho() {
		assertThat(RegrasDoPush.acordado(BRASILIA, Instant.parse("2026-12-22T10:59:59Z"))).isFalse();
		assertThat(RegrasDoPush.acordado(BRASILIA, Instant.parse("2026-12-22T11:00:00Z"))).isTrue();
		assertThat(RegrasDoPush.acordado(BRASILIA, Instant.parse("2026-12-22T23:59:59Z"))).isTrue();
		assertThat(RegrasDoPush.acordado(BRASILIA, Instant.parse("2026-12-23T00:00:00Z"))).isFalse();
		// Às 8h de Brasília, em Manaus ainda são 7h.
		assertThat(RegrasDoPush.acordado(ZoneId.of("America/Manaus"), Instant.parse("2026-12-22T11:00:00Z"))).isFalse();
	}

	@Test
	void aProximaManhaEHojeDeMadrugadaEAmanhaDeNoite() {
		assertThat(RegrasDoPush.proximaManha(BRASILIA, Instant.parse("2026-12-22T05:00:00Z"))).isEqualTo("2026-12-22T11:00:00Z");
		assertThat(RegrasDoPush.proximaManha(BRASILIA, Instant.parse("2026-12-23T00:30:00Z"))).isEqualTo("2026-12-23T11:00:00Z");
	}

	@Test
	void umFusoQueNaoExisteViraODeBrasilia() {
		assertThat(RegrasDoPush.fuso("America/Manaus").getId()).isEqualTo("America/Manaus");
		assertThat(RegrasDoPush.fuso("Marte/Olimpo")).isEqualTo(BRASILIA);
		assertThat(RegrasDoPush.fuso(null)).isEqualTo(BRASILIA);
		assertThat(RegrasDoPush.fuso("'; drop table x")).isEqualTo(BRASILIA);
	}

	@Test
	void aEsperaCresceEParaEmDuasHoras() {
		assertThat(IntStream.rangeClosed(1, 7).mapToObj(RegrasDoPush::espera)).containsExactly(Duration.ofSeconds(30),
				Duration.ofMinutes(2), Duration.ofMinutes(8), Duration.ofMinutes(32), Duration.ofMinutes(128), Duration.ofMinutes(128),
				Duration.ofMinutes(128));
	}

	@Test
	void soOTokenDaExpoVale() {
		assertThat(RegrasDoPush.tokenValido("ExponentPushToken[abcdefghijklmnopqrstuv]")).isTrue();
		assertThat(RegrasDoPush.tokenValido("ExpoPushToken[abcdefghijklmnopqrstuv]")).isTrue();
		assertThat(RegrasDoPush.tokenValido("ExponentPushToken[]")).isFalse();
		assertThat(RegrasDoPush.tokenValido("abcdefghijklmnopqrstuv")).isFalse();
		assertThat(RegrasDoPush.tokenValido(null)).isFalse();
	}

}
