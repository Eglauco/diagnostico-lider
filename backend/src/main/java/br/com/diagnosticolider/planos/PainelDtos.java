package br.com.diagnosticolider.planos;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import br.com.diagnosticolider.pagamentos.CobrancaNoProvedor;
import br.com.diagnosticolider.pagamentos.Periodo;
import br.com.diagnosticolider.planos.AcessoAosExclusivos.Motivo;
import br.com.diagnosticolider.planos.Assinatura.Estado;
import br.com.diagnosticolider.planos.Assinatura.Quem;
import br.com.diagnosticolider.planos.VendaDosPlanos.Situacao;

/** O que o painel troca com {@code /api/admin/planos}. */
final class PainelDtos {

	private PainelDtos() {
	}

	/**
	 * A tela dos planos inteira.
	 *
	 * @param provedor quem recebe os pagamentos do site (nulo: nenhum ligado neste servidor)
	 * @param deMentira é o provedor de teste: nenhum dinheiro de verdade passa por ele
	 * @param lojas as de aplicativos, que vendem dentro do app
	 * @param procurados os exclusivos que mais gente sem o plano tentou abrir
	 * @param levaram os conteúdos de onde as pessoas saíram para assinar
	 */
	record Painel(Situacao situacao, Configuracao configuracao, String provedor, boolean deMentira, List<LojaNoPainel> lojas, List<PlanoNoPainel> planos, Numeros numeros,
			Pendencias pendencias, List<Procurado> procurados, List<Procurado> levaram) {
	}

	record Configuracao(boolean exclusivosValem, boolean vendasAbertas, int diasDeTolerancia, Instant alteradaEm, String alteradaPor) {
	}

	/** @param ligada as chaves dela estão neste servidor. produto: o código da assinatura mensal, que precisa existir na loja (nulo: desligada) */
	record LojaNoPainel(String codigo, String nome, boolean ligada, String produto) {
	}

	/** @param pago é o que abre os exclusivos */
	record PlanoNoPainel(String codigo, String nome, String frase, List<String> beneficios, boolean pago, Instant atualizadoEm, String atualizadoPor,
			List<PrecoNoPainel> precos) {
	}

	record PrecoNoPainel(Periodo periodo, int centavos, String texto, Instant criadoEm, String criadoPor) {
	}

	/**
	 * Do lado que o painel está vendo (os líderes ou as contas de teste).
	 *
	 * @param receitaPorMes o que as assinaturas de hoje pagam por mês, com o anual dividido por 12, antes das tarifas
	 * @param naoPagaram foram para o pagamento nos últimos 90 dias e não pagaram
	 * @param abertos quantos conteúdos publicados todos assistem
	 */
	record Numeros(int assinando, int emAtraso, int cancelando, int encerradas, int naoPagaram, int cortesias, int interessados, String receitaPorMes,
			int comecaramNoMes, int cancelaramNoMes, int abertos, int exclusivos) {
	}

	/** O que espera a equipe, dos dois lados. Uma parte também sai por e-mail ({@link AvisosAEquipe}). */
	record Pendencias(List<Contestada> contestadas, List<Pendencia> devolucoes, List<Pendencia> semResposta, List<AvisosDePagamento.ComErro> avisos) {
	}

	/**
	 * Uma cobrança contestada no banco que ainda dá para responder, no painel do provedor.
	 *
	 * @param conta nula: a pessoa excluiu a conta
	 * @param ate "7 de janeiro, às 17h"
	 * @param referencia o código da cobrança lá
	 */
	record Contestada(long assinatura, Long conta, String nome, boolean teste, String valor, String ate, String provedor, String referencia) {
	}

	/**
	 * Uma assinatura com algo por fazer no provedor.
	 *
	 * @param conta nula: a pessoa excluiu a conta
	 * @param naMao o provedor não devolve por aqui: a equipe devolve no painel dele
	 * @param erro o que ele respondeu na última vez
	 */
	record Pendencia(long assinatura, Long conta, String nome, boolean teste, String valor, Instant desde, String provedor, String referencia, boolean naMao,
			int tentativas, String erro) {
	}

	record Procurado(String conteudo, int pessoas) {
	}

	record DadosDoPlano(String nome, String frase, List<String> beneficios) {
	}

	record NovoPreco(Integer centavos) {
	}

	record Configurar(Boolean exclusivosValem, Boolean vendasAbertas, Integer diasDeTolerancia) {
	}

	// ------------------------------------------------------------------ as pessoas

	/** Uma página da lista. total: quantas há no filtro. */
	record Pessoas(List<PessoaNaLista> pessoas, int total) {
	}

	/**
	 * @param conta nula: a pessoa excluiu a conta, e ficou só a cobrança
	 * @param estado o da assinatura (nulo nas cortesias e em quem pediu para saber)
	 * @param preco o que ela paga (nulo: não assina)
	 * @param detalhe o motivo da cortesia ou do cancelamento, ou o conteúdo que ela queria ver
	 * @param ate quando renova, ou até quando vale
	 */
	record PessoaNaLista(Long conta, String nome, String email, Estado estado, String preco, String detalhe, Instant desde, Instant ate) {
	}

	record ContaAchada(long conta, String nome, String email) {
	}

	/**
	 * O plano de uma pessoa, com tudo o que já aconteceu.
	 *
	 * @param motivo por que ela tem o plano que tem (nulo: a chave dos exclusivos está desligada, e todos assistem a tudo)
	 */
	record Ficha(long conta, String nome, String email, boolean teste, Instant desde, String plano, boolean completo, Motivo motivo, Instant ate,
			CortesiaNoPainel cortesia, List<AssinaturaNoPainel> assinaturas) {
	}

	record CortesiaNoPainel(long id, String motivo, Instant desde, Instant ate, String dadaPor) {
	}

	/**
	 * @param veioDe o conteúdo de onde ela saiu para assinar
	 * @param aceite a frase que ela marcou, e com que versão dos Termos de uso
	 * @param aDevolverDesde o dinheiro ainda não voltou para ela
	 * @param devolucao quanto a pessoa recebe se a equipe devolver agora, "R$ 49,90" (nulo: não há o que devolver)
	 * @param soNaLoja a loja em que só a pessoa cancela e pede o dinheiro de volta (nula: dá para fazer daqui)
	 */
	record AssinaturaNoPainel(long id, UUID codigo, Estado estado, String preco, String pagamento, String provedor, String referencia, String veioDe,
			Instant criadaEm, Instant comecouEm, Instant valeAte, Instant canceladaEm, Quem canceladaPor, String motivo, Instant encerradaEm,
			Instant aDevolverDesde, boolean emAnalise, boolean naoAprovada, Instant conferidaEm, String aceite, String termos, boolean podeCancelar,
			String devolucao, String soNaLoja,
			List<CobrancaNoPainel> cobrancas, List<Passagem> historico) {
	}

	/** @param venceria o dia em que ela venceria, quando foi paga antes dele (nulo: paga no dia) */
	record CobrancaNoPainel(Instant em, Instant venceria, String valor, CobrancaNoProvedor.Situacao estado, String pagamento, String recibo, String referencia) {
	}

	/** @param nome quem da equipe fez (nulo: não foi a equipe) */
	record Passagem(Instant em, String passo, Quem quem, String nome, String texto) {
	}

	/** @param ate o último dia que vale (nulo: sem prazo) */
	record DarCortesia(Long conta, String motivo, LocalDate ate) {
	}

	record Porque(String motivo) {
	}

}
