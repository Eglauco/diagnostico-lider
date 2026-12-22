package br.com.diagnosticolider.portal;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import jakarta.servlet.http.HttpServletRequest;

/**
 * O push no aparelho de quem está conectado, só pelo app Liderança Adulta (o token do acesso no cabeçalho): ligar, desligar
 * e mandar um teste. Os assuntos ficam com as outras preferências, em /api/portal/avisos/preferencias.
 */
@RestController
@RequestMapping("/api/portal/push")
class PushController {

	/** token: o ExpoPushToken; fuso: o do aparelho ("America/Manaus"), para o silêncio da noite. */
	record Aparelho(String token, String plataforma, String fuso, String versao) {
	}

	record SoOToken(String token) {
	}

	/** deVerdade: falso em desenvolvimento, quando o push só aparece no console do servidor. */
	record Teste(boolean deVerdade) {
	}

	private final PushDoPortal push;

	private final PortalService portal;

	PushController(PushDoPortal push, PortalService portal) {
		this.push = push;
		this.portal = portal;
	}

	@PostMapping("/aparelho")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void ligar(PortalService.Pessoa pessoa, @RequestBody Aparelho corpo, HttpServletRequest request) {
		long acesso = portal.acessoDoApp(CookiePortal.peloApp(request) ? CookiePortal.ler(request) : null)
			.orElseThrow(() -> RegraNegocioException.comStatus(HttpStatus.UNPROCESSABLE_CONTENT,
					"As notificações são ligadas pelo app Liderança Adulta."));
		push.ligar(pessoa, acesso, corpo.token(), corpo.plataforma(), corpo.fuso(), corpo.versao());
	}

	@PostMapping("/aparelho/desligar")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void desligar(PortalService.Pessoa pessoa, @RequestBody SoOToken corpo) {
		push.desligar(pessoa, corpo.token());
	}

	@PostMapping("/teste")
	Teste testar(PortalService.Pessoa pessoa, @RequestBody SoOToken corpo) {
		return new Teste(push.testar(pessoa, corpo.token()));
	}

}
