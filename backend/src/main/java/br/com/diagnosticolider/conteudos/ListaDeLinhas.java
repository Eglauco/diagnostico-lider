package br.com.diagnosticolider.conteudos;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/** Uma lista curta (temas, clima, faixas, prêmios, fileiras) guardada com um item por linha. */
@Converter
class ListaDeLinhas implements AttributeConverter<List<String>, String> {

	@Override
	public String convertToDatabaseColumn(List<String> lista) {
		return lista == null ? "" : String.join("\n", lista);
	}

	@Override
	public List<String> convertToEntityAttribute(String texto) {
		if (texto == null || texto.isBlank()) {
			return new ArrayList<>();
		}
		return new ArrayList<>(Arrays.stream(texto.split("\n")).map(String::strip).filter(s -> !s.isEmpty()).toList());
	}

}
