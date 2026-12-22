package br.com.diagnosticolider.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.diagnosticolider.portal.MudancasDoEstado.Mudanca;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Vários aparelhos na mesma conta: cada um manda só o que mudou e nenhum apaga o que o outro fez. */
class MudancasDoEstadoTest {

	private final JsonMapper json = JsonMapper.builder().build();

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
				Map.of("avaliacoes", new Mudanca(null, List.of("x")), "jornada", por("{\"horario\":null}")), json);

		assertThat(json.readTree(depois))
			.isEqualTo(json.readTree("{\"avaliacoes\":{\"y\":\"nao\"},\"jornada\":{\"horario\":null,\"metas\":[1]}}"));
	}

	@Test
	void oQueEstaVersaoNaoConheceFicaGuardado() {
		assertThat(juntar("{\"futuro\":{\"a\":1}}", "lista", por("[\"x\"]")).at("/futuro/a").asInt()).isEqualTo(1);
	}

	@Test
	void comecaDoVazioQuandoAindaNaoHaNada() {
		assertThat(MudancasDoEstado.juntar(null, Map.of("lista", por("[\"x\"]")), json)).isEqualTo("{\"lista\":[\"x\"]}");
	}

	@Test
	void recusaCampoDesconhecidoOuForaDoFormato() {
		for (Map<String, Mudanca> errada : List.of(Map.of("outro", por("[]")), Map.of("lista", por("{}")),
				Map.of("lista", por("[1]")), Map.of("avaliacoes", por("[]")), Map.of("progresso", por("{\"x\":\"y\"}")))) {
			assertThatThrownBy(() -> MudancasDoEstado.juntar("{}", errada, json)).isInstanceOf(IllegalArgumentException.class);
		}
	}

	private Mudanca por(String valor) {
		return new Mudanca(json.readTree(valor), null);
	}

	private JsonNode juntar(String guardado, String campo, Mudanca mudanca) {
		return json.readTree(MudancasDoEstado.juntar(guardado, Map.of(campo, mudanca), json));
	}

}
