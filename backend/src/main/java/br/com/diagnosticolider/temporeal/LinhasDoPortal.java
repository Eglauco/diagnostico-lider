package br.com.diagnosticolider.temporeal;

import java.time.Clock;
import java.util.List;

import br.com.diagnosticolider.portal.PortalService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * As linhas do portal, do site e do app: o acesso é conferido na entrada ({@link EntradaNaLinha}) e de novo de tempos em tempos,
 * porque o portal não tem sessão do servidor que derrube a linha sozinha.
 */
@Component
class LinhasDoPortal extends LinhasVivas {

	private static final Logger log = LoggerFactory.getLogger(LinhasDoPortal.class);

	private final PortalService portal;

	private final List<OuvinteDoTempoReal> ouvintes;

	LinhasDoPortal(TempoReal tempoReal, PortalService portal, List<OuvinteDoTempoReal> ouvintes, JsonMapper json, Clock clock) {
		super(tempoReal, json, clock);
		this.portal = portal;
		this.ouvintes = ouvintes;
	}

	@Override
	boolean vale(Linha linha) {
		return portal.contaDoAcesso(linha.token()).filter(conta -> conta == linha.conta()).isPresent();
	}

	@Override
	void ouviu(Linha linha, String tipo, JsonNode corpo) {
		for (OuvinteDoTempoReal o : ouvintes) {
			try {
				o.ouviu(linha.conta(), tipo, corpo);
			}
			catch (RuntimeException e) {
				log.debug("Uma fala \"{}\" da linha não foi entendida", tipo, e);
			}
		}
	}

}
