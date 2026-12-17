package br.com.diagnosticolider.comunidade;

import java.util.Arrays;
import java.util.List;
import java.util.Objects;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import br.com.diagnosticolider.comunidade.ComunidadeDtos.Cargo;

/** Os temas ("Pergunte-me sobre") e a trajetória do perfil, guardados em JSON no membro. */
final class JsonDoPerfil {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private JsonDoPerfil() {
	}

	static List<String> temas(String json) {
		try {
			String[] lista = JSON.readValue(json == null || json.isBlank() ? "[]" : json, String[].class);
			return Arrays.stream(lista).filter(Objects::nonNull).toList();
		}
		catch (JacksonException e) {
			return List.of();
		}
	}

	static String temas(List<String> temas) {
		return JSON.writeValueAsString(temas);
	}

	static List<Cargo> trajetoria(String json) {
		try {
			Cargo[] lista = JSON.readValue(json == null || json.isBlank() ? "[]" : json, Cargo[].class);
			return Arrays.stream(lista).filter(Objects::nonNull).toList();
		}
		catch (JacksonException e) {
			return List.of();
		}
	}

	static String trajetoria(List<Cargo> cargos) {
		return JSON.writeValueAsString(cargos);
	}

}
