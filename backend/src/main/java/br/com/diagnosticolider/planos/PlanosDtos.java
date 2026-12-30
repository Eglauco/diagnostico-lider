package br.com.diagnosticolider.planos;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Motivo;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.VendaDosPlanos.Situacao;

/** O que as telas do líder trocam com {@code /api/portal/planos}. */
final class PlanosDtos {

	private PlanosDtos() {
	}

	/**
	 * A tela dos planos inteira.
	 *
	 * @param conteudos quantos estão no ar
	 * @param querSaber pediu para ser avisada quando der para assinar
	 * @param provedor quem recebe o pagamento, para a pessoa saber para onde vai (nulo: não está à venda). No app, a loja do aparelho
	 * @param noApp as lojas de aplicativos em que dá para assinar agora, para o site contar que o app já vende
	 * @param queria o conteúdo que ela tentou abrir há pouco, aqui ou no app: quem entra no site logo depois vai direto para a tela do plano
	 */
	record Pagina(Situacao situacao, Plano gratuito, Plano pago, List<Preco> precos, Contagem conteudos, MeuPlano meu, boolean querSaber, String provedor,
			List<String> noApp, String queria) {
	}

	record Plano(String codigo, String nome, String frase, List<String> beneficios) {
	}

	/**
	 * @param texto "R$ 49,90 por mês"
	 * @param porMes quanto dá por mês no anual (nulo no mensal)
	 * @param autorizacao a frase da caixa que a pessoa marca: volta igual no pedido. No app, a que fica ao lado do botão
	 * @param produto o código dele na loja de aplicativos, que diz o preço de verdade (nulo no site)
	 */
	record Preco(long id, Periodo periodo, int centavos, String texto, String porMes, String autorizacao, String produto) {
	}

	record Contagem(int abertos, int exclusivos) {
	}

	/**
	 * @param ate até quando o acesso vale, quando tem fim marcado
	 * @param podeAssinar o botão aparece
	 * @param emAnalise ela já pagou, e o provedor segura o pagamento para conferir: não precisa pagar de novo
	 */
	record MeuPlano(String nome, boolean completo, Motivo motivo, Instant ate, boolean podeAssinar, boolean emAnalise, MinhaAssinatura assinatura) {
	}

	/**
	 * @param abreAte até quando os exclusivos ficam abertos numa assinatura em atraso ou cancelada
	 * @param desisteAte o último instante para desistir com o dinheiro de volta (nulo: passou)
	 * @param devolucao quanto volta se ela desistir agora, "R$ 49,90" (nulo: passou)
	 * @param podeVoltar dá para desfazer o cancelamento
	 * @param trocaPagamento o provedor tem a página da forma de pagamento
	 * @param trocaPagando nessa página, trocar é pagar já a próxima cobrança
	 * @param trocaDesde enquanto ela não abriu, o dia em que dá para trocar: "amanhã", "20 de janeiro" (nulo: já dá)
	 * @param marcaDoPagamento muda quando a troca do cartão dá certo, mesmo que o novo termine nos mesmos números
	 * @param loja a loja de aplicativos em que ela foi feita (nula: no site)
	 */
	record MinhaAssinatura(UUID codigo, Estado estado, Periodo periodo, String preco, String pagamento, Instant comecouEm, Instant valeAte, Instant abreAte,
			boolean renova, Instant desisteAte, String devolucao, boolean podeCancelar, boolean podeVoltar, boolean trocaPagamento, boolean trocaPagando,
			String trocaDesde, String marcaDoPagamento, List<Cobranca> cobrancas, NaLoja loja) {
	}

	/**
	 * @param onde "na App Store", "no Google Play"
	 * @param gerenciar a página em que a pessoa troca a forma de pagamento, cancela e volta a renovar
	 * @param pedirDeVolta onde ela pede o dinheiro de volta (nulo: a devolução é por aqui, em até 7 dias)
	 * @param produto o código do que ela assinou, para o app abrir a folha da própria loja
	 */
	record NaLoja(String codigo, String nome, String onde, String gerenciar, String pedirDeVolta, String produto) {
	}

	/** @param venceria o dia em que ela venceria, quando foi paga antes dele, como na troca do cartão (nulo: paga no dia) */
	record Cobranca(Instant em, Instant venceria, String valor, CobrancaNoProvedor.Situacao estado, String pagamento, String recibo) {
	}

	/** @param aceite a frase da caixa que ela marcou, como a tela mostrou. conteudo: o que a levou a assinar */
	record Assinar(Long preco, String aceite, String conteudo) {
	}

	/** Para onde o navegador vai agora: a página do provedor. codigo: a assinatura que ela paga, para a tela conferir se a pessoa voltar sozinha. */
	record Ida(String endereco, UUID codigo) {
	}

	/**
	 * A volta do pagamento: como ficou. conteudo: para onde ela ia. emDobro: já tinha uma, e o dinheiro volta. naoAprovado: a análise do provedor
	 * recusou este pagamento, e ela pode tentar com outro cartão.
	 */
	record Volta(Estado estado, boolean emDobro, boolean naoAprovado, String conteudo, MeuPlano meu) {
	}

	/** No app, ao tocar em assinar. aceite: a frase que estava ao lado do botão, com o preço da loja */
	record AbrirCompra(Long preco, String aceite, String conteudo) {
	}

	/** A compra que o aparelho pode fazer agora. codigo: vai junto dela à loja, e é por ele que ela volta */
	record CompraAberta(UUID codigo, String produto) {
	}

	/** O que o aparelho recebeu da loja: o número da transação (App Store) ou o código da compra (Google Play). */
	record Comprovar(String comprovante) {
	}

	enum Comprovacao {
		/** Confirmada: o plano é da pessoa. */
		VALENDO,
		/** A loja ainda espera o pagamento. Abre sozinho quando ele chegar. */
		ESPERANDO,
		/** É de outra conta daqui. */
		DE_OUTRA_CONTA,
		/** Existiu, e já terminou. */
		ACABOU,
		/** A loja não a conhece. */
		DESCONHECIDA
	}

	/** @param conteudo para onde ela ia quando assinou */
	record Comprovada(Comprovacao situacao, String conteudo, MeuPlano meu) {
	}

	record Cancelar(String motivo) {
	}

	/** O que ela pediu está feito. protocolo: o número que comprova. */
	record Feito(String protocolo, MeuPlano meu) {
	}

	record Interesse(boolean ligado, String conteudo) {
	}

	record Procurado(String conteudo) {
	}

}
