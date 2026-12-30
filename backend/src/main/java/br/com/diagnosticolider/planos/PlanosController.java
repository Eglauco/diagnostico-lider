package br.com.diagnosticolider.planos;

import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.portal.PortalService;
import jakarta.servlet.http.HttpServletRequest;

/** Os planos no Portal do Líder (/api/portal/planos): só da conta conectada. */
@RestController
@RequestMapping("/api/portal/planos")
class PlanosController {

	private final AssinaturasDoLider assinaturas;

	private final ComprasNaLoja compras;

	PlanosController(AssinaturasDoLider assinaturas, ComprasNaLoja compras) {
		this.assinaturas = assinaturas;
		this.compras = compras;
	}

	/** loja: a do aparelho ("apple" ou "google"), quando quem pergunta é o app. */
	@GetMapping
	PlanosDtos.Pagina pagina(@RequestParam(required = false) String loja, PortalService.Pessoa pessoa) {
		return assinaturas.pagina(pessoa, loja);
	}

	@PostMapping("/assinar")
	PlanosDtos.Ida assinar(@RequestBody PlanosDtos.Assinar pedido, PortalService.Pessoa pessoa, HttpServletRequest request) {
		return assinaturas.assinar(pessoa, pedido, request.getRemoteAddr(), request.getHeader(HttpHeaders.USER_AGENT));
	}

	@PostMapping("/assinaturas/{codigo}/conferir")
	PlanosDtos.Volta conferir(@PathVariable UUID codigo, PortalService.Pessoa pessoa) {
		return assinaturas.conferir(pessoa, codigo);
	}

	@PostMapping("/lojas/{loja}/compra")
	PlanosDtos.CompraAberta comprar(@PathVariable String loja, @RequestBody PlanosDtos.AbrirCompra pedido, PortalService.Pessoa pessoa, HttpServletRequest request) {
		return compras.abrir(pessoa, loja, pedido, request.getRemoteAddr(), request.getHeader(HttpHeaders.USER_AGENT));
	}

	/** O app traz o que a loja entregou ao aparelho, na compra e em "Restaurar compras". */
	@PostMapping("/lojas/{loja}/comprovante")
	PlanosDtos.Comprovada comprovar(@PathVariable String loja, @RequestBody PlanosDtos.Comprovar pedido, PortalService.Pessoa pessoa) {
		return compras.comprovar(pessoa, loja, pedido.comprovante());
	}

	@PostMapping("/assinatura/cancelar")
	PlanosDtos.Feito cancelar(@RequestBody PlanosDtos.Cancelar pedido, PortalService.Pessoa pessoa) {
		return assinaturas.cancelar(pessoa, pedido.motivo());
	}

	@PostMapping("/assinatura/voltar")
	PlanosDtos.MeuPlano voltar(PortalService.Pessoa pessoa) {
		return assinaturas.voltar(pessoa);
	}

	@PostMapping("/assinatura/desistir")
	PlanosDtos.Feito desistir(PortalService.Pessoa pessoa) {
		return assinaturas.desistir(pessoa);
	}

	@PostMapping("/assinatura/pagamento")
	PlanosDtos.Ida trocarPagamento(PortalService.Pessoa pessoa) {
		return assinaturas.trocarPagamento(pessoa);
	}

	@PutMapping("/interesse")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void interesse(@RequestBody PlanosDtos.Interesse pedido, PortalService.Pessoa pessoa) {
		assinaturas.querSaber(pessoa, pedido.ligado(), pedido.conteudo());
	}

	@PostMapping("/procurado")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void procurado(@RequestBody PlanosDtos.Procurado pedido, PortalService.Pessoa pessoa) {
		assinaturas.procurou(pessoa, pedido.conteudo());
	}

}
