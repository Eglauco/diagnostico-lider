package br.com.diagnosticolider.mensagens;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/** Os erros das Mensagens: o problem+json de sempre (o texto em "detail"), com o mesmo texto em "mensagem", como na comunidade. */
final class ErrosDasMensagens {

	private ErrosDasMensagens() {
	}

	/** 403: esta pessoa não usa isto (ou falta aceitar as regras). */
	static RegraNegocioException proibido(String mensagem) {
		return comMensagem(RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, mensagem), mensagem);
	}

	/** 404: a mesma resposta para quem não existe, saiu ou não é visto. */
	static NaoEncontradoException naoEncontrada() {
		return naoEncontrada(RegrasDasMensagens.NAO_ENCONTRADA);
	}

	static NaoEncontradoException naoEncontrada(String mensagem) {
		return comMensagem(new NaoEncontradoException(mensagem), mensagem);
	}

	/** 422 num campo (a tela mostra a mensagem nele). */
	static RegraNegocioException invalido(String mensagem, String campo) {
		return comMensagem(new RegraNegocioException(mensagem).noCampo(campo), mensagem);
	}

	/** 409: o que a pessoa quer fazer não cabe mais. */
	static RegraNegocioException conflito(String mensagem) {
		return comMensagem(RegraNegocioException.conflito(mensagem), mensagem);
	}

	/** 409 com o motivo de não dar para escrever: a tela troca o campo pela frase sem precisar de outra consulta. */
	static RegraNegocioException impedido(QuemPodeEscrever.Parada parada) {
		RegraNegocioException erro = conflito(parada.frase());
		erro.getBody().setProperty("impedimento", parada.impedimento().naApi());
		return erro;
	}

	/** 429: rápido demais. */
	static RegraNegocioException demais(String mensagem) {
		return comMensagem(RegraNegocioException.comStatus(HttpStatus.TOO_MANY_REQUESTS, mensagem), mensagem);
	}

	private static <E extends ErrorResponseException> E comMensagem(E erro, String mensagem) {
		erro.getBody().setProperty("mensagem", mensagem);
		return erro;
	}

}
