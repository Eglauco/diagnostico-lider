package br.com.diagnosticolider.temporeal;

import tools.jackson.databind.JsonNode;

/** Quem sabe quando alguém do painel chega, sai e fala pela linha. Nada do que chega por aqui grava uma mensagem. */
public interface OuvinteDaMesa {

	/** Abriu uma linha (a primeira ou mais uma: outra aba). */
	void entrou(long usuario);

	/** Não sobrou nenhuma linha aberta desta pessoa. */
	void saiu(long usuario);

	/** tipo: o campo "t" da mensagem. */
	void ouviu(long usuario, String tipo, JsonNode mensagem);

}
