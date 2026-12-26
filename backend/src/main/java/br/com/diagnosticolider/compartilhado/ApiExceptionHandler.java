package br.com.diagnosticolider.compartilhado;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Todas as respostas de erro saem como application/problem+json (RFC 9457). Erros de
 * validação trazem o mapa "campos" para o front mostrar a mensagem no campo certo. A exceção é um
 * endereço que o site não tem, aberto no navegador: sai a página que explica isso.
 */
@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		Map<String, String> campos = new LinkedHashMap<>();
		ex.getBindingResult().getFieldErrors().forEach(erro -> campos.putIfAbsent(erro.getField(), erro.getDefaultMessage()));

		ProblemDetail problema = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Revise os campos destacados.");
		problema.setProperty("campos", campos);
		return ResponseEntity.badRequest().body(problema);
	}

	/** O corpo do pedido não deu para ler (JSON quebrado ou campo com nome errado): a mensagem em português. */
	@Override
	protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex, HttpHeaders headers,
			HttpStatusCode status, WebRequest request) {
		ProblemDetail problema = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST,
				"Não entendemos os dados enviados. Atualize a página e tente de novo.");
		return ResponseEntity.badRequest().body(problema);
	}

	/**
	 * Um endereço que o site não tem. Para quem abriu no navegador, o Angular mostra "Não encontramos esta
	 * página", e a resposta é 404 de verdade: o Google não guarda. Um arquivo que falta e a API respondem o
	 * 404 de sempre.
	 */
	@Override
	protected ResponseEntity<Object> handleNoResourceFoundException(NoResourceFoundException ex, HttpHeaders headers,
			HttpStatusCode status, WebRequest request) {
		String caminho = ex.getResourcePath();
		boolean ehPagina = HttpMethod.GET.equals(ex.getHttpMethod()) && !caminho.startsWith("api/") && !caminho.contains(".");
		if (!ehPagina || !CascaDoSite.ARQUIVO.exists()) {
			return super.handleNoResourceFoundException(ex, headers, status, request);
		}
		try {
			return ResponseEntity.status(HttpStatus.NOT_FOUND)
				.cacheControl(CacheControl.noCache())
				.contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
				.body(CascaDoSite.ARQUIVO.getContentAsString(StandardCharsets.UTF_8));
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
