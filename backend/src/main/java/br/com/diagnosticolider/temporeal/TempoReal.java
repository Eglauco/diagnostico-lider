package br.com.diagnosticolider.temporeal;

import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * As linhas abertas do portal (WebSocket em /api/portal/tempo-real): por elas o servidor só avisa que algo mudou. Tudo
 * o que grava passa pela API de sempre, e o banco é a única fonte: uma linha que cai não perde nada, porque quem volta
 * pergunta o que mudou desde a última versão que viu.
 * <p>
 * Em memória, com uma instância só (Railway). Com duas, o aviso precisa passar pelo banco (pg_notify) até a outra.
 */
@Component
public class TempoReal extends LinhasAbertas {

	TempoReal(JsonMapper json) {
		super(json);
	}

}
