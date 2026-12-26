package br.com.diagnosticolider.temporeal;

import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * As linhas abertas de quem está no painel (WebSocket em /api/admin/suporte/tempo-real), pelo id do usuário. Também só avisam que algo
 * mudou, sem nenhum texto de conversa: a página busca o que mudou pela API.
 */
@Component
public class TempoRealDaMesa extends LinhasAbertas {

	TempoRealDaMesa(JsonMapper json) {
		super(json);
	}

}
