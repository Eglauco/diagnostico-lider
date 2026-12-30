package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.conteudos.CatalogoService.AulaParaVer;
import tools.jackson.databind.json.JsonMapper;

/** Grava o que a pessoa fez no portal, de um ou de vários aparelhos ao mesmo tempo. */
@Service
class EstadoDoLider {

	/** Muito mais conteúdos do que alguém muda de uma vez: um pedido assim não vem do portal. */
	private static final int CONTEUDOS_POR_VEZ = 500;

	private final EstadoPortalRepository estados;

	private final CatalogoService catalogo;

	private final JsonMapper json;

	private final Clock clock;

	EstadoDoLider(EstadoPortalRepository estados, CatalogoService catalogo, JsonMapper json, Clock clock) {
		this.estados = estados;
		this.catalogo = catalogo;
		this.json = json;
		this.clock = clock;
	}

	/**
	 * Junta as mudanças ao que está guardado e devolve o resultado: o aparelho que mandou fica sabendo também do que os
	 * outros fizeram. O registro fica travado até o fim, para dois envios juntos não se perderem.
	 */
	@Transactional
	String mudar(Long contaId, Map<String, MudancasDoEstado.Mudanca> mudancas) {
		Instant agora = clock.instant();
		// Antes de travar o registro: quem espera por ele não espera também pelo catálogo.
		Map<String, List<AulaParaVer>> aulas = aulas(MudancasDoEstado.conteudosComProgresso(mudancas));
		estados.garantir(contaId, agora);
		EstadoPortal estado = estados.travar(contaId).orElseThrow(EstadoDoLider::naoGuardou);
		if (mudancas == null || mudancas.isEmpty()) {
			return estado.getDados();
		}
		String juntos;
		try {
			juntos = MudancasDoEstado.juntar(estado.getDados(), mudancas, aulas, json);
		}
		catch (IllegalArgumentException e) {
			throw naoGuardou();
		}
		if (juntos.length() > PortalService.ESTADO_MAXIMO) {
			throw naoGuardou();
		}
		estado.atualizar(juntos, agora);
		return juntos;
	}

	private Map<String, List<AulaParaVer>> aulas(List<String> conteudos) {
		if (conteudos.size() > CONTEUDOS_POR_VEZ) {
			throw naoGuardou();
		}
		return catalogo.aulasDe(conteudos);
	}

	private static RegraNegocioException naoGuardou() {
		return RegraNegocioException.comStatus(HttpStatus.BAD_REQUEST, "Não deu para guardar o que você fez no portal.");
	}

}
