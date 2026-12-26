package br.com.diagnosticolider.suporte;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/** Os erros do Suporte: o problem+json de sempre (o texto em "detail"), com o mesmo texto em "mensagem", como nas Mensagens. */
final class ErrosDoSuporte {

	private ErrosDoSuporte() {
	}

	static NaoEncontradoException naoEncontrado() {
		return naoEncontrado("Este atendimento não existe ou não é seu.");
	}

	static NaoEncontradoException naoEncontrado(String mensagem) {
		return comMensagem(new NaoEncontradoException(mensagem), mensagem);
	}

	/** 422 num campo (a tela mostra a mensagem nele). */
	static RegraNegocioException invalido(String mensagem, String campo) {
		return comMensagem(new RegraNegocioException(mensagem).noCampo(campo), mensagem);
	}

	/** 409: o que a pessoa quer fazer não cabe mais (alguém chegou antes, o atendimento já encerrou). */
	static RegraNegocioException conflito(String mensagem) {
		return comMensagem(RegraNegocioException.conflito(mensagem), mensagem);
	}

	/** 429: rápido demais. */
	static RegraNegocioException demais(String mensagem) {
		return comMensagem(RegraNegocioException.comStatus(HttpStatus.TOO_MANY_REQUESTS, mensagem), mensagem);
	}

	static RegraNegocioException grande(String mensagem) {
		return comMensagem(RegraNegocioException.comStatus(HttpStatus.CONTENT_TOO_LARGE, mensagem), mensagem);
	}

	/** 503: alguém da equipe desligou o Suporte. O código diz às telas que não adianta insistir, ao contrário de um 503 da rede. */
	static RegraNegocioException foraDoAr() {
		String mensagem = "O Suporte está fora do ar agora. Tente de novo mais tarde.";
		RegraNegocioException erro = comMensagem(RegraNegocioException.comStatus(HttpStatus.SERVICE_UNAVAILABLE, mensagem), mensagem);
		erro.getBody().setProperty("codigo", "fora-do-ar");
		return erro;
	}

	private static <E extends ErrorResponseException> E comMensagem(E erro, String mensagem) {
		erro.getBody().setProperty("mensagem", mensagem);
		return erro;
	}

}
