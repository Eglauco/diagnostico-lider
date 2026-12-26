package br.com.diagnosticolider.comunidade;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;

import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;

/**
 * Os erros da comunidade: o problem+json de sempre (o texto em "detail") com o mesmo texto também em "mensagem", o
 * campo que as telas da comunidade leem.
 */
final class ErrosDaComunidade {

	static final String SO_LIDERES = "A comunidade é dos líderes e dos mentores.";

	static final String EQUIPE_SO_LE = "Contas da equipe só leem a comunidade.";

	static final String ACEITE_AS_REGRAS = "Aceite as regras da comunidade antes de escrever.";

	static final String SEM_OFENSA = "Tire as palavras ofensivas do texto para enviar.";

	static final String SEM_APOSTAS = "Aqui não dá para divulgar apostas. Tire o link para enviar.";

	static final String COMUNIDADE_NAO_ENCONTRADA = "Esta comunidade não existe.";

	static final String CONVERSA_NAO_ENCONTRADA = "Esta conversa não existe mais ou não é desta comunidade.";

	static final String RESPOSTA_NAO_ENCONTRADA = "Esta resposta não está mais na conversa.";

	static final String LIDER_NAO_ENCONTRADO = "Este líder não está nesta comunidade.";

	static final String CONTEUDO_NAO_ENCONTRADO = "Este conteúdo não está mais no catálogo.";

	static final String AULA_NAO_ENCONTRADA = "Esta aula não está mais no catálogo.";

	static final String PERGUNTA_NAO_ENCONTRADA = "Esta pergunta não está mais na aula.";

	static final String DENUNCIA_NAO_ENCONTRADA = "Não achamos esta denúncia.";

	static final String DECISAO_NAO_ENCONTRADA = "Não achamos esta decisão.";

	static final String CONTESTACAO_NAO_ENCONTRADA = "Não achamos esta contestação.";

	private ErrosDaComunidade() {
	}

	/** 403: a pessoa não pode fazer isso aqui. */
	static RegraNegocioException proibido(String mensagem) {
		return comMensagem(RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, mensagem), mensagem);
	}

	/** 404. */
	static NaoEncontradoException naoEncontrado(String mensagem) {
		return comMensagem(new NaoEncontradoException(mensagem), mensagem);
	}

	/** 422 num campo do formulário (o front mostra a mensagem nele). */
	static RegraNegocioException invalido(String mensagem, String campo) {
		return comMensagem(new RegraNegocioException(mensagem).noCampo(campo), mensagem);
	}

	/**
	 * 422 em vários campos de uma lista ("perguntas[2].texto"): cada um com a sua mensagem; a primeira vai também em
	 * "detail" e "mensagem".
	 */
	static RegraNegocioException invalidos(Map<String, String> campos) {
		String mensagem = campos.values().iterator().next();
		RegraNegocioException erro = comMensagem(new RegraNegocioException(mensagem), mensagem);
		erro.getBody().setProperty("campos", new LinkedHashMap<>(campos));
		return erro;
	}

	/** 422 sem campo (o painel mostra a mensagem acima do botão). */
	static RegraNegocioException regra(String mensagem) {
		return comMensagem(new RegraNegocioException(mensagem), mensagem);
	}

	/** 409: o que a pessoa quer fazer não cabe mais (já respondida, já decidida, prazo acabado). */
	static RegraNegocioException conflito(String mensagem) {
		return comMensagem(RegraNegocioException.conflito(mensagem), mensagem);
	}

	/** 400: o pedido veio errado (um filtro ou uma página que não existem). */
	static RegraNegocioException pedidoInvalido(String mensagem) {
		return comMensagem(RegraNegocioException.comStatus(HttpStatus.BAD_REQUEST, mensagem), mensagem);
	}

	private static <E extends ErrorResponseException> E comMensagem(E erro, String mensagem) {
		erro.getBody().setProperty("mensagem", mensagem);
		return erro;
	}

}
