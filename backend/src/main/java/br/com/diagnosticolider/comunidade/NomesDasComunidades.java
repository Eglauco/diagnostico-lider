package br.com.diagnosticolider.comunidade;

import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.springframework.stereotype.Component;

import br.com.diagnosticolider.empresa.EmpresaRepository;

/** O título de cada comunidade pela chave ("Comunidade da Vale Norte", "Comunidade aberta"), para o painel. */
@Component
class NomesDasComunidades {

	private final EmpresaRepository empresas;

	NomesDasComunidades(EmpresaRepository empresas) {
		this.empresas = empresas;
	}

	/** Os títulos das chaves dadas, numa consulta só. Empresa que não existe mais: "Comunidade da empresa 12". */
	Map<String, String> titulos(Collection<String> chaves) {
		Map<Long, String> nomes = new HashMap<>();
		List<Long> ids = chaves.stream()
			.filter(c -> !RegrasDaComunidade.ABERTA.equals(c))
			.map(RegrasDaComunidade::empresaDaChave)
			.filter(Objects::nonNull)
			.distinct()
			.toList();
		if (!ids.isEmpty()) {
			empresas.findAllById(ids).forEach(e -> nomes.put(e.getId(), e.getNome()));
		}
		Map<String, String> titulos = new LinkedHashMap<>();
		for (String chave : chaves) {
			Long empresa = RegrasDaComunidade.ABERTA.equals(chave) ? null : RegrasDaComunidade.empresaDaChave(chave);
			titulos.put(chave, empresa == null ? RegrasDaComunidade.titulo(null)
					: RegrasDaComunidade.titulo(nomes.getOrDefault(empresa, "empresa " + empresa)));
		}
		return titulos;
	}

	String titulo(String chave) {
		return titulos(List.of(chave)).get(chave);
	}

}
