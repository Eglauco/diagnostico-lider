package br.com.diagnosticolider.notificacao;

import java.util.List;
import java.util.Map;

public interface EmailSender {

	/**
	 * Envia ou lança {@link FalhaEnvio} (com o motivo em português). Devolve o id do e-mail no
	 * provedor (o Resend avisa entrega e devolução por ele); null quando não há provedor.
	 */
	String enviar(Mensagem mensagem);

	/**
	 * Envia de verdade? Falso no modo de log (sem provedor configurado): aí o que depende de
	 * e-mail, como o disparo de convites, fica desligado em vez de fingir que enviou.
	 */
	default boolean ativo() {
		return true;
	}

	/** para: um ou mais destinatários no mesmo e-mail (ex.: os gestores da empresa). */
	record Mensagem(List<String> para, String assunto, String html, List<Anexo> anexos, Extras extras) {

		public Mensagem {
			extras = extras == null ? Extras.NENHUM : extras;
		}

		public Mensagem(List<String> para, String assunto, String html, List<Anexo> anexos) {
			this(para, assunto, html, anexos, Extras.NENHUM);
		}

		public Mensagem(String para, String assunto, String html, List<Anexo> anexos) {
			this(List.of(para), assunto, html, anexos, Extras.NENHUM);
		}

		/** O mesmo e-mail com outros destinatários, assunto, corpo ou anexos, sem perder os extras. */
		public Mensagem com(List<String> para, String assunto, String html, List<Anexo> anexos) {
			return new Mensagem(para, assunto, html, anexos, extras);
		}

	}

	/**
	 * O que só alguns e-mails têm. texto: a versão em texto puro (quem lê sem HTML e os filtros de spam
	 * agradecem). cabecalhos: os do e-mail, como o List-Unsubscribe do descadastro em um clique (RFC 8058).
	 * chave: a chave de idempotência no provedor; o mesmo e-mail com a mesma chave não sai duas vezes,
	 * nem se o servidor cair entre o envio e o registro.
	 */
	record Extras(String texto, Map<String, String> cabecalhos, String chave) {

		public static final Extras NENHUM = new Extras(null, Map.of(), null);

		public Extras {
			cabecalhos = cabecalhos == null ? Map.of() : Map.copyOf(cabecalhos);
		}

	}

	/**
	 * cid: imagem embutida no corpo (o HTML usa {@code <img src="cid:...">}, como a logo); null para
	 * um anexo comum (o PDF, a planilha).
	 */
	record Anexo(String nome, byte[] conteudo, String cid) {

		public Anexo(String nome, byte[] conteudo) {
			this(nome, conteudo, null);
		}

	}

	/**
	 * O e-mail não saiu. A mensagem já vem pronta para o painel ("A cota diária acabou…").
	 * barraOsProximos: o mesmo erro vale para qualquer destinatário (cota, chave, domínio, provedor
	 * fora do ar), então não adianta seguir com o resto do lote.
	 */
	final class FalhaEnvio extends RuntimeException {

		private final boolean barraOsProximos;

		public FalhaEnvio(String mensagem, boolean barraOsProximos, Throwable causa) {
			super(mensagem, causa);
			this.barraOsProximos = barraOsProximos;
		}

		public boolean barraOsProximos() {
			return barraOsProximos;
		}

	}

}
