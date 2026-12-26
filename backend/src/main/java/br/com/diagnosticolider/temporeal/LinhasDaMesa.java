package br.com.diagnosticolider.temporeal;

import java.time.Clock;

import br.com.diagnosticolider.acesso.AcessoAoPainel;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * As linhas do painel, de quem atende o Suporte. A sessão do painel que termina derruba a linha na hora (o Tomcat faz isso com as
 * linhas de quem entrou com login); a conferência de 5 em 5 minutos pega o usuário desativado e a senha trocada em outro lugar.
 */
@Component
class LinhasDaMesa extends LinhasVivas {

	private final AcessoAoPainel acesso;

	private final OuvinteDaMesa ouvinte;

	LinhasDaMesa(TempoRealDaMesa tempoReal, AcessoAoPainel acesso, OuvinteDaMesa ouvinte, JsonMapper json, Clock clock) {
		super(tempoReal, json, clock);
		this.acesso = acesso;
		this.ouvinte = ouvinte;
	}

	@Override
	boolean vale(Linha linha) {
		return acesso.aindaVale(linha.conta(), linha.token());
	}

	@Override
	void entrou(Linha linha) {
		ouvinte.entrou(linha.conta());
	}

	@Override
	void saiu(Linha linha) {
		ouvinte.saiu(linha.conta());
	}

	@Override
	void ouviu(Linha linha, String tipo, JsonNode corpo) {
		ouvinte.ouviu(linha.conta(), tipo, corpo);
	}

}
