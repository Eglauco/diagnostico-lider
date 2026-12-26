package br.com.diagnosticolider.portal;

import java.time.Duration;
import java.time.ZoneId;
import java.util.Optional;

/**
 * O que toca o celular sem passar pelo sino: as Mensagens entre líderes e o Suporte. Quem sabe o que dizer é cada pacote; o portal só
 * entrega ({@link PushDasConversas}).
 */
public interface MensagensNoCelular {

	/** De onde é a conversa. */
	enum Origem {

		MENSAGENS("conversa_id", AssuntoDoPush.MENSAGENS, "conversa-", "/portal-lider/mensagens/", Duration.ofMinutes(10)),

		SUPORTE("atendimento_id", AssuntoDoPush.SUPORTE, "suporte-", "/portal-lider/suporte/", Duration.ofMinutes(2));

		/** A coluna dela na fila do push (portal_push). */
		final String coluna;

		final AssuntoDoPush assunto;

		/** O começo da etiqueta: um aviso novo troca o anterior da mesma conversa (o app reconhece por ela, em app/src/dominio/push.ts). */
		final String etiqueta;

		final String endereco;

		/** Depois de alguns avisos seguidos sem a pessoa abrir, quanto o próximo espera. */
		final Duration entreSeguidos;

		Origem(String coluna, AssuntoDoPush assunto, String etiqueta, String endereco, Duration entreSeguidos) {
			this.coluna = coluna;
			this.assunto = assunto;
			this.etiqueta = etiqueta;
			this.endereco = endereco;
			this.entreSeguidos = entreSeguidos;
		}

	}

	/**
	 * O push de uma conversa, montado na hora de sair. codigo: o endereço da conversa para quem recebe; ate: a última mensagem que
	 * ele conta. acorda: toca mesmo à noite (a pessoa acabou de escrever e espera a resposta).
	 */
	record Aviso(String titulo, String texto, String codigo, long ate, boolean acorda) {

		public Aviso(String titulo, String texto, String codigo, long ate) {
			this(titulo, texto, codigo, ate, false);
		}

	}

	Origem origem();

	/**
	 * Vazio: não toca mais (a pessoa já abriu, silenciou a conversa, desligou as mensagens ou um bloqueou o outro). fuso: o do aparelho, para
	 * uma hora escrita no aviso ser a do relógio de quem lê.
	 */
	Optional<Aviso> aviso(long conta, long conversa, ZoneId fuso);

	/** Quantas esperam a pessoa: soma com o sino no número do ícone do app. */
	int novas(long conta);

}
