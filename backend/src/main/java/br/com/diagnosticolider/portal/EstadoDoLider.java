package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import tools.jackson.databind.json.JsonMapper;

/** Grava o que a pessoa fez no portal, de um ou de vários aparelhos ao mesmo tempo. */
@Service
class EstadoDoLider {

	private final EstadoPortalRepository estados;

	private final JsonMapper json;

	private final Clock clock;

	EstadoDoLider(EstadoPortalRepository estados, JsonMapper json, Clock clock) {
		this.estados = estados;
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
		estados.garantir(contaId, agora);
		EstadoPortal estado = estados.travar(contaId).orElseThrow(EstadoDoLider::naoGuardou);
		if (mudancas == null || mudancas.isEmpty()) {
			return estado.getDados();
		}
		String juntos;
		try {
			juntos = MudancasDoEstado.juntar(estado.getDados(), mudancas, json);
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

	private static RegraNegocioException naoGuardou() {
		return RegraNegocioException.comStatus(HttpStatus.BAD_REQUEST, "Não deu para guardar o que você fez no portal.");
	}

}
