package br.com.diagnosticolider.portal;

import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.StreamSupport;

import br.com.diagnosticolider.conteudos.CatalogoService.AulaParaVer;
import br.com.diagnosticolider.portal.AtividadeNoPortal.Progresso;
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

	private static final String PROGRESSO = "progresso";

	private static final Set<String> MAPAS = Set.of("avaliacoes", PROGRESSO, "provas", "jornada");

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

	/** Os conteúdos em que a pessoa andou: é das aulas deles que {@link #juntar} precisa. */
	static List<String> conteudosComProgresso(Map<String, Mudanca> mudancas) {
		Mudanca mudanca = mudancas == null ? null : mudancas.get(PROGRESSO);
		return mudanca != null && mudanca.por() instanceof ObjectNode por ? List.copyOf(por.propertyNames()) : List.of();
	}

	/**
	 * O estado com as mudanças. O que ninguém mudou fica como está, inclusive os campos que esta versão não conhece.
	 * @param aulas as aulas dos conteúdos em que a pessoa andou, na ordem (falta o que foi excluído)
	 * @throws IllegalArgumentException com um campo desconhecido ou fora do formato
	 */
	static String juntar(String guardado, Map<String, Mudanca> mudancas, Map<String, List<AulaParaVer>> aulas, JsonMapper json) {
		ObjectNode estado = ler(guardado, json);
		mudancas.forEach((campo, mudanca) -> {
			if (mudanca == null) {
				throw new IllegalArgumentException("Mudança vazia: " + campo);
			}
			if (LISTAS.contains(campo)) {
				estado.set(campo, lista(estado.get(campo), mudanca, campo, json));
			}
			else if (MAPAS.contains(campo)) {
				estado.set(campo, mapa(estado.get(campo), mudanca, campo, aulas, json));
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

	private static ObjectNode mapa(JsonNode antes, Mudanca mudanca, String campo, Map<String, List<AulaParaVer>> aulas, JsonMapper json) {
		ObjectNode depois = antes instanceof ObjectNode guardado ? guardado : json.createObjectNode();
		mudanca.tirar().forEach(depois::remove);
		if (temValor(mudanca.por())) {
			if (!(mudanca.por() instanceof ObjectNode por)) {
				throw new IllegalArgumentException("Esperava os valores por chave: " + campo);
			}
			por.properties()
				.forEach(e -> depois.set(e.getKey(),
						PROGRESSO.equals(campo) ? progresso(depois.get(e.getKey()), e.getValue(), aulas.getOrDefault(e.getKey(), List.of()), json)
								: e.getValue()));
		}
		return depois;
	}

	/**
	 * O registro de um conteúdo com o que os dois aparelhos sabem. A aula vista em qualquer um deles continua vista, e quem concluiu continua
	 * concluído, com a data da primeira vez. Só conclui quem viu todas as aulas, num aparelho só ou na soma dos dois.
	 */
	private static JsonNode progresso(JsonNode antes, JsonNode novo, List<AulaParaVer> aulas, JsonMapper json) {
		if (!(novo instanceof ObjectNode registro)) {
			throw new IllegalArgumentException("Esperava o registro do progresso");
		}
		if (!aulas.isEmpty()) {
			Set<String> vistas = vistas(antes, registro, aulas.stream().map(AulaParaVer::id).toList());
			ArrayNode lista = json.createArrayNode();
			vistas.forEach(lista::add);
			registro.set("vistas", lista);
		}
		if (antes != null && antes.path("concluido").asBoolean(false)) {
			registro.put("concluido", true);
			JsonNode desde = temValor(antes.get("concluidoEm")) ? antes.get("concluidoEm") : antes.get("quando");
			if (temValor(desde)) {
				registro.set("concluidoEm", desde);
			}
		}
		else if (!aulas.isEmpty()) {
			conferirAConclusao(antes, registro, aulas);
		}
		return registro;
	}

	/** As que o aparelho mandou e, depois, as que só o servidor sabia. */
	private static Set<String> vistas(JsonNode antes, ObjectNode registro, List<String> aulas) {
		Progresso agora = ler(registro);
		Set<String> vistas = new LinkedHashSet<>();
		if (agora.vistas() != null) {
			vistas.addAll(agora.vistas());
		}
		if (antes != null) {
			Progresso guardado = ler(antes);
			vistas.addAll(guardado.vistas() != null ? guardado.vistas() : AulasVistas.de(guardado, aulas));
		}
		if (agora.vistas() == null) {
			queTerminou(agora, aulas).ifPresent(vistas::add);
		}
		return vistas;
	}

	/**
	 * A aula que terminou, num registro sem as aulas vistas: o app até a versão 1.3.0 e as abas abertas de antes só mandam o ponto, que no fim
	 * de uma aula já passou para o começo da seguinte.
	 */
	private static Optional<String> queTerminou(Progresso p, List<String> aulas) {
		int atual = aulas.indexOf(p.aula());
		if (p.duracao() > 0) {
			return atual >= 0 && AulasVistas.viu(p.segundos(), p.duracao()) ? Optional.of(p.aula()) : Optional.empty();
		}
		return atual > 0 ? Optional.of(aulas.get(atual - 1)) : Optional.empty();
	}

	/** Conclui quem viu todas as aulas que já têm vídeo: numa sem vídeo, ninguém chega ao fim. */
	private static void conferirAConclusao(JsonNode antes, ObjectNode registro, List<AulaParaVer> aulas) {
		boolean disse = registro.path("concluido").asBoolean(false);
		Set<String> vistas = new HashSet<>(ler(registro).vistas());
		List<AulaParaVer> comVideo = aulas.stream().filter(AulaParaVer::comVideo).toList();
		Optional<AulaParaVer> falta = (comVideo.isEmpty() ? aulas : comVideo).stream().filter(a -> !vistas.contains(a.id())).findFirst();
		if (falta.isPresent()) {
			registro.remove("concluido");
			registro.remove("concluidoEm");
			if (disse) {
				// Chegou ao fim da última, mas pulou alguma: o portal retoma na que falta.
				ponto(registro, falta.get().id(), 0);
			}
		}
		else if (!disse) {
			// Só a soma dos dois aparelhos fechou o conteúdo.
			registro.put("concluido", true);
			registro.put("concluidoEm", Math.max(antes == null ? 0 : antes.path("quando").asLong(0), registro.path("quando").asLong(0)));
			if (registro.path("duracao").asDouble(0) <= 0) {
				// Este aparelho ia para mais uma aula, que o outro já viu: o ponto fica no fim dela.
				String aula = registro.path("aula").asString("");
				ponto(registro, aula, aulas.stream().filter(a -> a.id().equals(aula)).mapToInt(a -> Math.max(1, a.segundos())).findFirst().orElse(1));
			}
		}
	}

	/** O começo de uma aula (zero) ou o fim dela (a duração). */
	private static void ponto(ObjectNode registro, String aula, int segundos) {
		registro.put("aula", aula);
		registro.put("segundos", segundos);
		registro.put("duracao", segundos);
	}

	private static Progresso ler(JsonNode p) {
		List<String> vistas = p.get("vistas") instanceof ArrayNode ids
				? StreamSupport.stream(ids.spliterator(), false).filter(JsonNode::isString).map(JsonNode::asString).toList() : null;
		return new Progresso(p.path("aula").asString(""), p.path("segundos").asDouble(0), p.path("duracao").asDouble(0), p.path("quando").asLong(0),
				p.path("concluido").asBoolean(false), null, vistas);
	}

	private static boolean temValor(JsonNode no) {
		return no != null && !no.isNull() && !no.isMissingNode();
	}

}
