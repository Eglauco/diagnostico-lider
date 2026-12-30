package br.com.diagnosticolider.pagamentos;

/** O que um provedor sabe fazer. O que ele não sabe, a tela não oferece. */
public enum Recurso {

	/** Parar de cobrar a pedido nosso. Sem ele, só a pessoa cancela, onde assinou ({@link LojaDeAplicativos#gerenciar}). */
	CANCELAR,

	/** Voltar atrás de um cancelamento, enquanto o período pago não acaba. */
	DESFAZER_CANCELAMENTO,

	/** Uma página dele em que a pessoa troca a forma de pagamento. */
	PAGINA_DA_ASSINATURA,

	/** Devolver o dinheiro de uma cobrança a pedido nosso. */
	DEVOLVER

}
