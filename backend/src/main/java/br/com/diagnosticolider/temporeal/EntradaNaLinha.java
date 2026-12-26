package br.com.diagnosticolider.temporeal;

import java.time.Clock;
import java.util.Map;

import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.portal.CookiePortal;
import br.com.diagnosticolider.portal.MarcaDaConta;
import br.com.diagnosticolider.portal.PortalService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

/**
 * Quem pode abrir uma linha. O app manda o acesso no cabeçalho, como na API. O navegador manda o cookie sozinho em
 * qualquer página, até na de outro site: com cookie, a origem precisa ser a do portal (o WebSocket não passa pelo CORS nem
 * pelo token CSRF). O navegador também diz de qual conta é a aba ({@link MarcaDaConta}, no endereço, porque a linha não leva
 * cabeçalhos): os avisos de uma conta nunca chegam à tela de outra.
 */
@Component
class EntradaNaLinha implements HandshakeInterceptor {

	/** Todos os aparelhos e abas da pessoa somados. */
	static final int ABERTURAS_POR_MINUTO = PortaDasLinhas.ABERTURAS_POR_MINUTO;

	/** De qual conta é a aba (o mesmo nome está em linha-do-portal.ts, no site). */
	static final String DA_CONTA = "conta";

	private final PortalService portal;

	private final PortaDasLinhas porta;

	EntradaNaLinha(PortalService portal, AppProperties propriedades, @Value("${app.cors-origens:}") String cors, Clock clock) {
		this.portal = portal;
		this.porta = new PortaDasLinhas(propriedades.urlPublica(), cors, clock);
	}

	@Override
	public boolean beforeHandshake(ServerHttpRequest pedido, ServerHttpResponse resposta, WebSocketHandler handler,
			Map<String, Object> atributos) {
		HttpServletRequest request = ((ServletServerHttpRequest) pedido).getServletRequest();
		if (!CookiePortal.peloApp(request) && !porta.daCasa(pedido)) {
			resposta.setStatusCode(HttpStatus.FORBIDDEN);
			return false;
		}
		String token = CookiePortal.ler(request);
		Long conta = portal.contaDoAcesso(token).orElse(null);
		if (conta == null) {
			resposta.setStatusCode(HttpStatus.UNAUTHORIZED);
			return false;
		}
		if (!MarcaDaConta.confere(request.getParameter(DA_CONTA), conta)) {
			resposta.setStatusCode(HttpStatus.PRECONDITION_FAILED);
			return false;
		}
		if (porta.demais(conta)) {
			resposta.setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
			return false;
		}
		atributos.put(LinhasDoPortal.CONTA, conta);
		atributos.put(LinhasDoPortal.TOKEN, token);
		return true;
	}

	@Override
	public void afterHandshake(ServerHttpRequest pedido, ServerHttpResponse resposta, WebSocketHandler handler, Exception erro) {
		// Nada a fazer: a linha começa em LinhasDoPortal.
	}

}
