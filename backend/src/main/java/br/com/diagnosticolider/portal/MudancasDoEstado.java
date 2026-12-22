package br.com.diagnosticolider.portal;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Junta ao que está guardado só o que a pessoa mudou. O celular, o tablet e o computador ficam abertos ao mesmo tempo
 * na mesma conta: se cada um mandasse tudo, o último a gravar apagaria o que os outros fizeram.
 *
 * <p>A mesma regra existe no site ({@code frontend/src/app/portal/mudancas-do-estado.ts}) e no app
 * ({@code app/src/dominio/mudancas-do-estado.ts}): mude as três juntas.
 */
final class MudancasDoEstado {

	/** Na Minha lista, o mais novo vem primeiro; nas outras, por último. */
	private static final String MINHA_LISTA = "lista";

	private static final Set<String> LISTAS = Set.of(MINHA_LISTA, "lembretes", "avisos");

	private static final Set<String> MAPAS = Set.of("avaliacoes", "progresso", "provas", "jornada");

	/**
	 * O que mudou num campo.
	 * @param por o que entrou ou mudou: os ids (listas) ou os valores por chave (mapas)
	 * @param tirar os ids ou as chaves que saíram
	 */
	record Mudanca(JsonNode por, List<String> tirar) {

		Mudanca {
			tirar = tirar == null ? List.of() : tirar;
		}

	}

	private MudancasDoEstado() {
	}

	/**
	 * O estado com as mudanças. O que ninguém mudou fica como está, inclusive os campos que esta versão não conhece.
	 * @throws IllegalArgumentException com um campo desconhecido ou fora do formato
	 */
	static String juntar(String guardado, Map<String, Mudanca> mudancas, JsonMapper json) {
		ObjectNode estado = ler(guardado, json);
		mudancas.forEach((campo, mudanca) -> {
			if (mudanca == null) {
				throw new IllegalArgumentException("Mudança vazia: " + campo);
			}
			if (LISTAS.contains(campo)) {
				estado.set(campo, lista(estado.get(campo), mudanca, campo, json));
			}
			else if (MAPAS.contains(campo)) {
				estado.set(campo, mapa(estado.get(campo), mudanca, campo, json));
			}
			else {
				throw new IllegalArgumentException("Campo desconhecido: " + campo);
			}
		});
		return json.writeValueAsString(estado);
	}

	private static ObjectNode ler(String guardado, JsonMapper json) {
		if (guardado != null && !guardado.isBlank() && json.readTree(guardado) instanceof ObjectNode estado) {
			return estado;
		}
		return json.createObjectNode();
	}

	private static ArrayNode lista(JsonNode antes, Mudanca mudanca, String campo, JsonMapper json) {
		Set<String> ids = new LinkedHashSet<>();
		if (antes instanceof ArrayNode guardados) {
			guardados.forEach(id -> ids.add(id.asString()));
		}
		mudanca.tirar().forEach(ids::remove);
		Set<String> novos = new LinkedHashSet<>();
		if (temValor(mudanca.por())) {
			if (!(mudanca.por() instanceof ArrayNode por)) {
				throw new IllegalArgumentException("Esperava uma lista: " + campo);
			}
			por.forEach(id -> {
				if (!id.isString()) {
					throw new IllegalArgumentException("Esperava ids: " + campo);
				}
				if (!ids.contains(id.asString())) {
					novos.add(id.asString());
				}
			});
		}
		ArrayNode depois = json.createArrayNode();
		(MINHA_LISTA.equals(campo) ? novos : ids).forEach(depois::add);
		(MINHA_LISTA.equals(campo) ? ids : novos).forEach(depois::add);
		return depois;
	}

	private static ObjectNode mapa(JsonNode antes, Mudanca mudanca, String campo, JsonMapper json) {
		ObjectNode depois = antes instanceof ObjectNode guardado ? guardado : json.createObjectNode();
		mudanca.tirar().forEach(depois::remove);
		if (temValor(mudanca.por())) {
			if (!(mudanca.por() instanceof ObjectNode por)) {
				throw new IllegalArgumentException("Esperava os valores por chave: " + campo);
			}
			por.properties()
				.forEach(e -> depois.set(e.getKey(),
						"progresso".equals(campo) ? progresso(depois.get(e.getKey()), e.getValue()) : e.getValue()));
		}
		return depois;
	}

	/**
	 * Quem concluiu continua concluído, com a data da primeira vez: um aparelho que ainda não sabia da conclusão (a aula
	 * terminou no outro) não a desfaz.
	 */
	private static JsonNode progresso(JsonNode antes, JsonNode novo) {
		if (!(novo instanceof ObjectNode registro)) {
			throw new IllegalArgumentException("Esperava o registro do progresso");
		}
		if (antes == null || !antes.path("concluido").asBoolean(false)) {
			return registro;
		}
		registro.put("concluido", true);
		JsonNode desde = temValor(antes.get("concluidoEm")) ? antes.get("concluidoEm") : antes.get("quando");
		if (temValor(desde)) {
			registro.set("concluidoEm", desde);
		}
		return registro;
	}

	private static boolean temValor(JsonNode no) {
		return no != null && !no.isNull() && !no.isMissingNode();
	}

}
