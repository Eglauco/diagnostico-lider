package br.com.diagnosticolider.temporeal;

import tools.jackson.databind.JsonNode;

/** Quem recebe o que o aparelho fala pela linha ("digitando"). Nada do que chega por aqui grava. */
public interface OuvinteDoTempoReal {

	/** tipo: o campo "t" da mensagem. */
	void ouviu(long conta, String tipo, JsonNode mensagem);

}
