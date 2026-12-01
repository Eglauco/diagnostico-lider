package br.com.diagnosticolider.portal;

import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.portal.PortalDtos.Cadastro;
import br.com.diagnosticolider.portal.PortalDtos.Entrar;
import br.com.diagnosticolider.portal.PortalDtos.Estado;
import br.com.diagnosticolider.portal.PortalDtos.NovaSenha;
import br.com.diagnosticolider.portal.PortalDtos.PedirCodigo;
import br.com.diagnosticolider.portal.PortalDtos.PessoaDto;
import br.com.diagnosticolider.portal.PortalDtos.Sessao;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * A API do Portal do Líder. Entrar, criar o acesso e trocar a senha não precisam de conta; o resto
 * recebe a {@link PortalService.Pessoa} do cookie (sem cookie válido, 401). As chamadas que alteram
 * dados levam o token CSRF, como no painel e na página do RH.
 */
@RestController
@RequestMapping("/api/portal")
class PortalController {

	private final PortalService portal;

	PortalController(PortalService portal) {
		this.portal = portal;
	}

	/** Quem está neste aparelho (null: ninguém). Também entrega o cookie XSRF-TOKEN do login. */
	@GetMapping("/sessao")
	Sessao sessao(HttpServletRequest request, HttpServletResponse response, CsrfToken csrf) {
		csrf.getToken();
		String token = CookiePortal.ler(request);
		var pessoa = portal.pessoa(token).orElse(null);
		if (pessoa == null) {
			if (token != null) {
				CookiePortal.apagar(request, response);
			}
			return new Sessao(null);
		}
		if (pessoa.renovado()) {
			CookiePortal.gravar(request, response, token);
		}
		return new Sessao(PessoaDto.de(pessoa));
	}

	/** Manda o código (criar o acesso ou trocar a senha). Para quem não tem acesso, responde igual. */
	@PostMapping("/codigo")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void pedirCodigo(@RequestBody @Validated PedirCodigo pedido, HttpServletRequest request) {
		portal.pedirCodigo(pedido.email(), pedido.finalidade(), request.getRemoteAddr());
	}

	@PostMapping("/cadastro")
	Sessao criar(@RequestBody @Validated Cadastro pedido, HttpServletRequest request, HttpServletResponse response) {
		var entrada = portal.criarConta(pedido.email(), pedido.codigo(), pedido.senha(), pedido.nome(),
				request.getRemoteAddr(), request.getHeader(HttpHeaders.USER_AGENT));
		CookiePortal.gravar(request, response, entrada.token());
		return new Sessao(PessoaDto.de(entrada.pessoa()));
	}

	@PostMapping("/entrar")
	Sessao entrar(@RequestBody @Validated Entrar pedido, HttpServletRequest request, HttpServletResponse response) {
		var entrada = portal.entrar(pedido.email(), pedido.senha(), request.getRemoteAddr(),
				request.getHeader(HttpHeaders.USER_AGENT));
		CookiePortal.gravar(request, response, entrada.token());
		return new Sessao(PessoaDto.de(entrada.pessoa()));
	}

	@PostMapping("/senha")
	Sessao redefinirSenha(@RequestBody @Validated NovaSenha pedido, HttpServletRequest request,
			HttpServletResponse response) {
		var entrada = portal.redefinirSenha(pedido.email(), pedido.codigo(), pedido.senha(), request.getRemoteAddr(),
				request.getHeader(HttpHeaders.USER_AGENT));
		CookiePortal.gravar(request, response, entrada.token());
		return new Sessao(PessoaDto.de(entrada.pessoa()));
	}

	@PostMapping("/sair")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void sair(HttpServletRequest request, HttpServletResponse response) {
		portal.sair(CookiePortal.ler(request));
		CookiePortal.apagar(request, response);
	}

	@GetMapping("/estado")
	Estado estado(PortalService.Pessoa pessoa) {
		return new Estado(portal.estado(pessoa));
	}

	@PutMapping("/estado")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void salvarEstado(PortalService.Pessoa pessoa, @RequestBody Estado estado) {
		portal.salvarEstado(pessoa, estado.dados());
	}

	/** O convite do fim do diagnóstico: o e-mail e o nome já preenchidos, e se a conta já existe. */
	@GetMapping("/convite/{diagnostico}")
	PortalService.Convite convite(@PathVariable UUID diagnostico) {
		return portal.convite(diagnostico);
	}

}
