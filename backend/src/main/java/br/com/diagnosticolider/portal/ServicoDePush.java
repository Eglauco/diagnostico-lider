package br.com.diagnosticolider.portal;

import java.util.Collection;
import java.util.List;
import java.util.Map;

/** Quem entrega o push nos aparelhos: o serviço da Expo ({@link ExpoPush}) ou, em desenvolvimento, só o registro ({@link LogPush}). */
interface ServicoDePush {

	/** Quantas mensagens cabem num envio e quantos tickets numa consulta de recibos (os limites da Expo). */
	int MENSAGENS = 100;

	int RECIBOS = 1000;

	/**
	 * numero: o número no ícone do app no iPhone. agrupar: o mesmo valor substitui a notificação anterior na tela. conversa: o
	 * endereço da conversa, nas mensagens entre líderes (nulo: um aviso do sino). semSom: chega sem tocar nem acender a tela.
	 */
	record Envio(String token, RegrasDoPush.Mensagem mensagem, Long avisoId, int numero, String agrupar, String conversa, boolean semSom) {

		/** Um aviso do sino. */
		Envio(String token, RegrasDoPush.Mensagem mensagem, Long avisoId, int numero, String agrupar) {
			this(token, mensagem, avisoId, numero, agrupar, null, false);
		}

	}

	enum Resultado {

		/** Aceito. No envio, falta o recibo; no recibo, a Apple ou o Google aceitou. */
		ACEITO,

		/** O app saiu do aparelho ou as notificações foram desligadas: não mandar mais para ele. */
		APARELHO_SAIU,

		/** Não adianta repetir (a mensagem ou a credencial está errada). */
		RECUSADO,

		/** O serviço está fora, sem rede ou acima do limite: tentar mais tarde. */
		TENTAR_DE_NOVO

	}

	record Resposta(Resultado resultado, String ticket, String erro) {

		static Resposta aceito(String ticket) {
			return new Resposta(Resultado.ACEITO, ticket, null);
		}

	}

	/** Envia até {@value #MENSAGENS} mensagens; as respostas vêm na mesma ordem. Nunca lança: a falha vem na resposta. */
	List<Resposta> enviar(List<Envio> envios);

	/** Os recibos que já existem, pelo ticket (os que faltam ficam de fora). Nunca lança. */
	Map<String, Resposta> recibos(Collection<String> tickets);

	/** Se o push sai de verdade (o de desenvolvimento só escreve no console). */
	boolean deVerdade();

}
