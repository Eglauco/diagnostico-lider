package br.com.diagnosticolider.planos;

import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.diagnosticolider.pagamentos.AvisoRecebido;
import br.com.diagnosticolider.pagamentos.AvisoRecusado;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Onde cada provedor de pagamentos avisa que algo mudou. Público (o provedor não tem sessão), mas só aceita o aviso que ele assinou. O corpo
 * é lido inteiro e sem mexer: a assinatura vale para os bytes que chegaram.
 */
@RestController
class AvisosDePagamentoController {

	private static final Logger log = LoggerFactory.getLogger(AvisosDePagamentoController.class);

	private static final int MAXIMO = 512 * 1024;

	private final AvisosDePagamento avisos;

	AvisosDePagamentoController(AvisosDePagamento avisos) {
		this.avisos = avisos;
	}

	@PostMapping(AvisosDePagamento.CAMINHO + "{provedor}")
	ResponseEntity<Void> receber(@PathVariable String provedor, @RequestParam(required = false) String chave, HttpServletRequest request) throws IOException {
		byte[] corpo = request.getInputStream().readNBytes(MAXIMO + 1);
		if (corpo.length > MAXIMO) {
			return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE).build();
		}
		try {
			avisos.receber(provedor, new AvisoRecebido(cabecalhos(request), chave, corpo));
			return ResponseEntity.ok().build();
		}
		catch (AvisoRecusado e) {
			log.warn("Aviso recusado do provedor {}: {}", provedor, e.getMessage());
			return ResponseEntity.badRequest().build();
		}
	}

	private static Map<String, String> cabecalhos(HttpServletRequest request) {
		Map<String, String> todos = new HashMap<>();
		Collections.list(request.getHeaderNames()).forEach(nome -> todos.put(nome.toLowerCase(Locale.ROOT), request.getHeader(nome)));
		return todos;
	}

}
