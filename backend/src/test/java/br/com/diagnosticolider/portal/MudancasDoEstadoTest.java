package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.conteudos.CatalogoService.AulaParaVer;
import br.com.diagnosticolider.portal.MudancasDoEstado.Mudanca;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Vários aparelhos na mesma conta: cada um manda só o que mudou e nenhum apaga o que o outro fez. */
class MudancasDoEstadoTest {

	private final JsonMapper json = JsonMapper.builder().build();

	/** O conteúdo x tem quatro aulas. Os outros dos testes saíram do catálogo. */
	private static final Map<String, List<AulaParaVer>> AULAS = Map.of("x", List.of(new AulaParaVer("a1", 100, true),
			new AulaParaVer("a2", 200, true), new AulaParaVer("a3", 300, true), new AulaParaVer("a4", 400, true)));

	@Test
	void oProgressoDeUmAparelhoNaoApagaAListaNemOProgressoDoOutro() {
		String guardado = """
				{"lista":["fora-do-plato"],"progresso":{"fora-do-plato":{"aula":"a12","segundos":1,"duracao":60,"quando":5,"foraDoContinuar":true}}}""";

		JsonNode depois = juntar(guardado, "progresso",
				por("{\"conversas-dificeis\":{\"aula\":\"a1\",\"segundos\":30,\"duracao\":60,\"quando\":9}}"));

		assertThat(depois.at("/lista/0").asString()).isEqualTo("fora-do-plato");
		assertThat(depois.at("/progresso/fora-do-plato/foraDoContinuar").asBoolean()).isTrue();
		assertThat(depois.at("/progresso/conversas-dificeis/segundos").asInt()).isEqualTo(30);
	}

	@Test
	void naMinhaListaONovoVemPrimeiroESoSaiQuemFoiTirado() {
		JsonNode depois = juntar("{\"lista\":[\"a\",\"b\",\"c\"]}", "lista",
				new Mudanca(json.readTree("[\"novo\",\"a\"]"), List.of("b", "nao-existe")));

		assertThat(depois.get("lista").toString()).isEqualTo("[\"novo\",\"a\",\"c\"]");
	}

	@Test
	void osAvisosFechadosEntramNoFim() {
		assertThat(juntar("{\"avisos\":[\"a\"]}", "avisos", por("[\"b\",\"a\"]")).get("avisos").toString())
			.isEqualTo("[\"a\",\"b\"]");
	}

	@Test
	void quemConcluiuContinuaConcluidoComADataDaPrimeiraVez() {
		String guardado = "{\"progresso\":{\"x\":{\"aula\":\"a2\",\"segundos\":60,\"duracao\":60,\"quando\":100,\"concluido\":true,\"concluidoEm\":90}}}";

		JsonNode x = juntar(guardado, "progresso", por("{\"x\":{\"aula\":\"a1\",\"segundos\":10,\"duracao\":60,\"quando\":200}}"))
			.at("/progresso/x");

		assertThat(x.get("segundos").asInt()).isEqualTo(10);
		assertThat(x.get("concluido").asBoolean()).isTrue();
		assertThat(x.get("concluidoEm").asLong()).isEqualTo(90);
	}

	@Test
	void tirarAAvaliacaoEOHorarioNaoMexeNoResto() {
		String guardado = "{\"avaliacoes\":{\"x\":\"amei\",\"y\":\"nao\"},\"jornada\":{\"horario\":{\"hora\":\"07:30\"},\"metas\":[1]}}";
		String depois = MudancasDoEstado.juntar(guardado,
				Map.of("avaliacoes", new Mudanca(null, List.of("x")), "jornada", por("{\"horario\":null}")), AULAS, json);

		assertThat(json.readTree(depois))
			.isEqualTo(json.readTree("{\"avaliacoes\":{\"y\":\"nao\"},\"jornada\":{\"horario\":null,\"metas\":[1]}}"));
	}

	@Test
	void oQueEstaVersaoNaoConheceFicaGuardado() {
		assertThat(juntar("{\"futuro\":{\"a\":1}}", "lista", por("[\"x\"]")).at("/futuro/a").asInt()).isEqualTo(1);
	}

	@Test
	void comecaDoVazioQuandoAindaNaoHaNada() {
		assertThat(MudancasDoEstado.juntar(null, Map.of("lista", por("[\"x\"]")), AULAS, json)).isEqualTo("{\"lista\":[\"x\"]}");
	}

	@Test
	void recusaCampoDesconhecidoOuForaDoFormato() {
		for (Map<String, Mudanca> errada : List.of(Map.of("outro", por("[]")), Map.of("lista", por("{}")),
				Map.of("lista", por("[1]")), Map.of("avaliacoes", por("[]")), Map.of("progresso", por("{\"x\":\"y\"}")))) {
			assertThatThrownBy(() -> MudancasDoEstado.juntar("{}", errada, AULAS, json)).isInstanceOf(IllegalArgumentException.class);
		}
	}

	// ------------------------------------------------------------------ as aulas vistas

	@Test
	void aAulaVistaEmUmAparelhoContinuaVistaNoOutro() {
		JsonNode x = andar("{\"aula\":\"a4\",\"segundos\":20,\"duracao\":400,\"quando\":5,\"vistas\":[\"a1\",\"a3\"]}",
				"{\"aula\":\"a2\",\"segundos\":10,\"duracao\":200,\"quando\":9,\"vistas\":[\"a1\"]}");

		assertThat(x.get("vistas").toString()).isEqualTo("[\"a1\",\"a3\"]");
		assertThat(x.get("aula").asString()).isEqualTo("a2");
		assertThat(x.has("concluido")).isFalse();
	}

	@Test
	void semNadaNovoDevolveIgualAoQueOAparelhoMandou() {
		String novo = "{\"aula\":\"a4\",\"segundos\":399.5,\"duracao\":400,\"quando\":9,\"vistas\":[\"a4\",\"a1\",\"a2\",\"a3\"],\"concluido\":true,\"concluidoEm\":9}";

		assertThat(andar("{\"aula\":\"a3\",\"segundos\":1,\"duracao\":300,\"quando\":5,\"vistas\":[\"a4\",\"a1\",\"a2\"]}", novo).toString())
			.isEqualTo(novo);
	}

	@Test
	void chegarAoFimDaUltimaSemVerAsOutrasNaoConclui() {
		JsonNode x = andar(null, "{\"aula\":\"a4\",\"segundos\":400,\"duracao\":400,\"quando\":9,\"concluido\":true,\"concluidoEm\":9}");

		assertThat(x.has("concluido")).isFalse();
		assertThat(x.has("concluidoEm")).isFalse();
		assertThat(x.get("vistas").toString()).isEqualTo("[\"a4\"]");
		// O portal retoma na primeira que falta.
		assertThat(x.get("aula").asString()).isEqualTo("a1");
		assertThat(x.get("duracao").asInt()).isZero();
	}

	@Test
	void aSomaDosDoisAparelhosConclui() {
		// O celular viu a 1ª e a 2ª; o computador, sem saber delas, a 3ª e a 4ª, e ainda ia para a 1ª.
		JsonNode x = andar("{\"aula\":\"a3\",\"segundos\":0,\"duracao\":0,\"quando\":70,\"vistas\":[\"a1\",\"a2\"]}",
				"{\"aula\":\"a1\",\"segundos\":0,\"duracao\":0,\"quando\":60,\"vistas\":[\"a3\",\"a4\"]}");

		assertThat(x.get("concluido").asBoolean()).isTrue();
		assertThat(x.get("concluidoEm").asLong()).isEqualTo(70);
		assertThat(x.get("vistas").toString()).isEqualTo("[\"a3\",\"a4\",\"a1\",\"a2\"]");
		// O ponto fica no fim: o conteúdo sai do Continuar assistindo.
		assertThat(x.get("segundos").asInt()).isEqualTo(100);
		assertThat(x.get("duracao").asInt()).isEqualTo(100);
	}

	@Test
	void aSomaQueConcluiNaoTiraAPessoaDaAulaQueEstaRevendo() {
		JsonNode x = andar("{\"aula\":\"a4\",\"segundos\":0,\"duracao\":0,\"quando\":70,\"vistas\":[\"a1\",\"a2\",\"a3\"]}",
				"{\"aula\":\"a2\",\"segundos\":30,\"duracao\":200,\"quando\":80,\"vistas\":[\"a2\",\"a4\"]}");

		assertThat(x.get("concluido").asBoolean()).isTrue();
		assertThat(x.get("segundos").asInt()).isEqualTo(30);
	}

	@Test
	void oRegistroDeAntesContaAsAnterioresAoPonto() {
		JsonNode x = andar("{\"aula\":\"a3\",\"segundos\":20,\"duracao\":300,\"quando\":5}",
				"{\"aula\":\"a1\",\"segundos\":10,\"duracao\":100,\"quando\":9,\"vistas\":[\"a1\",\"a2\"]}");

		assertThat(x.get("vistas").toString()).isEqualTo("[\"a1\",\"a2\"]");
	}

	@Test
	void oAppDeAntesContaUmaAulaPorVezSemPerderAsOutras() {
		String viuTres = "{\"aula\":\"a4\",\"segundos\":20,\"duracao\":400,\"quando\":5,\"vistas\":[\"a1\",\"a2\",\"a3\"]}";

		// Voltou para rever a 1ª.
		assertThat(andar(viuTres, "{\"aula\":\"a1\",\"segundos\":10,\"duracao\":100,\"quando\":9}").get("vistas").toString())
			.isEqualTo("[\"a1\",\"a2\",\"a3\"]");
		// Terminou a 1ª, e o ponto dele passou para o começo da 2ª.
		assertThat(andar(null, "{\"aula\":\"a2\",\"segundos\":0,\"duracao\":0,\"quando\":9}").get("vistas").toString()).isEqualTo("[\"a1\"]");
		// Terminou a última, com as outras já vistas: conclui, com a data do aparelho.
		JsonNode fim = andar(viuTres, "{\"aula\":\"a4\",\"segundos\":400,\"duracao\":400,\"quando\":9,\"concluido\":true,\"concluidoEm\":9}");
		assertThat(fim.get("concluido").asBoolean()).isTrue();
		assertThat(fim.get("concluidoEm").asLong()).isEqualTo(9);
		assertThat(fim.get("vistas")).hasSize(4);
	}

	@Test
	void aUltimaQueFaltavaPodeSerUmaDoMeio() {
		JsonNode x = andar("{\"aula\":\"a2\",\"segundos\":0,\"duracao\":0,\"quando\":5,\"vistas\":[\"a1\",\"a3\",\"a4\"]}",
				"{\"aula\":\"a3\",\"segundos\":0,\"duracao\":0,\"quando\":9}");

		assertThat(x.get("concluido").asBoolean()).isTrue();
		assertThat(x.get("concluidoEm").asLong()).isEqualTo(9);
	}

	@Test
	void aulaNovaNumConteudoConcluidoNaoTiraAConclusao() {
		JsonNode x = andar(
				"{\"aula\":\"a3\",\"segundos\":300,\"duracao\":300,\"quando\":100,\"vistas\":[\"a1\",\"a2\",\"a3\"],\"concluido\":true,\"concluidoEm\":90}",
				"{\"aula\":\"a1\",\"segundos\":10,\"duracao\":100,\"quando\":200,\"concluido\":true,\"concluidoEm\":90}");

		assertThat(x.get("concluido").asBoolean()).isTrue();
		assertThat(x.get("concluidoEm").asLong()).isEqualTo(90);
		assertThat(x.get("vistas").toString()).isEqualTo("[\"a1\",\"a2\",\"a3\"]");
	}

	@Test
	void aAulaAindaSemVideoNaoSeguraAConclusao() {
		Map<String, List<AulaParaVer>> comUmaSemVideo = Map.of("x", List.of(new AulaParaVer("a1", 100, true), new AulaParaVer("a2", 0, false)));
		String novo = "{\"aula\":\"a1\",\"segundos\":100,\"duracao\":100,\"quando\":9,\"vistas\":[\"a1\"],\"concluido\":true,\"concluidoEm\":9}";

		JsonNode x = json.readTree(MudancasDoEstado.juntar(null, Map.of("progresso", por("{\"x\":" + novo + "}")), comUmaSemVideo, json));

		assertThat(x.at("/progresso/x").toString()).isEqualTo(novo);
	}

	@Test
	void noConteudoQueSaiuDoCatalogoValeOQueOAparelhoMandou() {
		String novo = "{\"aula\":\"a9\",\"segundos\":60,\"duracao\":60,\"quando\":9,\"concluido\":true,\"concluidoEm\":9}";

		assertThat(juntar("{}", "progresso", por("{\"saiu\":" + novo + "}")).at("/progresso/saiu").toString()).isEqualTo(novo);
	}

	@Test
	void soPerguntaPelasAulasDosConteudosEmQueAPessoaAndou() {
		assertThat(MudancasDoEstado.conteudosComProgresso(Map.of("lista", por("[\"y\"]"), "progresso", por("{\"x\":{},\"z\":{}}"))))
			.containsExactly("x", "z");
		assertThat(MudancasDoEstado.conteudosComProgresso(Map.of("lista", por("[\"y\"]")))).isEmpty();
		assertThat(MudancasDoEstado.conteudosComProgresso(null)).isEmpty();
	}

	private JsonNode andar(String antes, String novo) {
		String guardado = antes == null ? "{}" : "{\"progresso\":{\"x\":" + antes + "}}";
		return juntar(guardado, "progresso", por("{\"x\":" + novo + "}")).at("/progresso/x");
	}

	private Mudanca por(String valor) {
		return new Mudanca(json.readTree(valor), null);
	}

	private JsonNode juntar(String guardado, String campo, Mudanca mudanca) {
		return json.readTree(MudancasDoEstado.juntar(guardado, Map.of(campo, mudanca), AULAS, json));
	}

}
