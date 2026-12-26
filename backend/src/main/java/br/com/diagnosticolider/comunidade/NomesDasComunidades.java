package br.com.diagnosticolider.comunidade;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.stereotype.Component;

/**
 * O título da comunidade pela chave, para o painel. Desde 19/12/2026 há uma só, a de todos os líderes ("Comunidade do
 * Portal do Líder"); as denúncias e as perguntas antigas foram para ela. As contas de teste têm a delas (V64).
 */
@Component
class NomesDasComunidades {

	/** Os títulos das chaves dadas. */
	Map<String, String> titulos(Collection<String> chaves) {
		Map<String, String> titulos = new LinkedHashMap<>();
		chaves.forEach(chave -> titulos.put(chave, titulo(chave)));
		return titulos;
	}

	String titulo(String chave) {
		return RegrasDaComunidade.deTeste(chave) ? "Comunidade das contas de teste" : RegrasDaComunidade.TITULO;
	}

}
