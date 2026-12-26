package br.com.diagnosticolider.temporeal;

import java.time.Clock;
import java.util.Map;

import br.com.diagnosticolider.acesso.UsuarioLogado;
import br.com.diagnosticolider.config.AppProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

/**
 * Quem pode abrir a linha do painel: quem está com a sessão do painel (a segurança de /api/admin/** já conferiu) e numa página da
 * casa. O navegador manda o cookie da sessão sozinho, então a origem é conferida aqui.
 */
@Component
class EntradaDaMesa implements HandshakeInterceptor {

	private final PortaDasLinhas porta;

	EntradaDaMesa(AppProperties propriedades, @Value("${app.cors-origens:}") String cors, Clock clock) {
		this.porta = new PortaDasLinhas(propriedades.urlPublica(), cors, clock);
	}

	@Override
	public boolean beforeHandshake(ServerHttpRequest pedido, ServerHttpResponse resposta, WebSocketHandler handler,
			Map<String, Object> atributos) {
		if (!porta.daCasa(pedido)) {
			resposta.setStatusCode(HttpStatus.FORBIDDEN);
			return false;
		}
		Authentication a = SecurityContextHolder.getContext().getAuthentication();
		if (a == null || !(a.getPrincipal() instanceof UsuarioLogado usuario)) {
			resposta.setStatusCode(HttpStatus.UNAUTHORIZED);
			return false;
		}
		if (porta.demais(usuario.getId())) {
			resposta.setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
			return false;
		}
		atributos.put(LinhasVivas.CONTA, usuario.getId());
		atributos.put(LinhasVivas.TOKEN, usuario.getCredenciaisEm().toString());
		return true;
	}

	@Override
	public void afterHandshake(ServerHttpRequest pedido, ServerHttpResponse resposta, WebSocketHandler handler, Exception erro) {
		// Nada a fazer: a linha começa em LinhasDaMesa.
	}

}
