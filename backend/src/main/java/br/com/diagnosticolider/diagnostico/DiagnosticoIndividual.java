package br.com.diagnosticolider.diagnostico;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * O diagnóstico individual (o do link geral, de quem não responde por uma empresa) está ligado? Desde 30/12/2026, não: decisão do dono,
 * "por enquanto". Desligado, ninguém começa um novo, "/diagnostico" leva ao portal, o cadastro no portal é direto, como no app, e o
 * resultado não aparece no portal, no app nem no Desenvolvimento do painel. O das empresas, feito pelo link delas, não muda em nada.
 *
 * <p>Nada foi apagado: as respostas antigas continuam no painel, e cada resultado abre pelo link que a pessoa recebeu por e-mail. Quem estava
 * com um aberto termina. Para voltar, mude na mesma entrega aqui (app.diagnostico-individual), em DIAGNOSTICO_INDIVIDUAL, do site
 * (frontend/src/app/compartilhado/nomes.ts), e em DIAGNOSTICO_NO_APP, do app (app/src/dominio/diagnostico.ts): o TextosIguaisTest compara os
 * três.
 */
@Component
public class DiagnosticoIndividual {

	private final boolean ligado;

	public DiagnosticoIndividual(@Value("${app.diagnostico-individual:false}") boolean ligado) {
		this.ligado = ligado;
	}

	public boolean ligado() {
		return ligado;
	}

}
