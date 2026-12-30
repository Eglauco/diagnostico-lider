package br.com.diagnosticolider.planos;

import java.time.Instant;
import java.time.ZonedDateTime;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.pagamentos.LojaDeAplicativos;
import br.com.diagnosticolider.pagamentos.Periodo;

/** O dinheiro e as datas dos planos como a pessoa lê. No site: {@code frontend/src/app/compartilhado/planos.ts}, com as mesmas regras. */
final class FrasesDosPlanos {

	/** Prende o valor ao "R$", e o número ao que vem depois: a linha não quebra no meio. */
	private static final String JUNTO = "\u00A0";

	private FrasesDosPlanos() {
	}

	/** "R$ 49,90", "R$ 1.200,00". */
	static String reais(int centavos) {
		return "R$" + JUNTO + Numeros.milhar(centavos / 100) + "," + "%02d".formatted(centavos % 100);
	}

	/** "R$ 49,90 por mês". */
	static String preco(int centavos, Periodo periodo) {
		return reais(centavos) + " " + (periodo == Periodo.ANUAL ? "por ano" : "por mês");
	}

	/** "todo mês", "todo ano". */
	static String cadaPeriodo(Periodo periodo) {
		return periodo == Periodo.ANUAL ? "todo ano" : "todo mês";
	}

	/** "27 de janeiro" e, em outro ano, "27 de janeiro de 2027". O primeiro dia do mês é "1º". */
	static String dia(Instant quando, Instant agora) {
		ZonedDateTime d = quando.atZone(Datas.FUSO);
		String texto = Datas.diaPorExtenso(quando);
		if (d.getDayOfMonth() == 1) {
			texto = "1º" + texto.substring(1);
		}
		return texto.replaceFirst(" ", JUNTO) + (d.getYear() == agora.atZone(Datas.FUSO).getYear() ? "" : " de " + d.getYear());
	}

	/** A frase que a pessoa marca antes de assinar. A tela mostra esta, e ela fica guardada com a assinatura. */
	static String autorizacao(String plano, int centavos, Periodo periodo) {
		return "Autorizo a cobrança automática de " + reais(centavos) + " " + cadaPeriodo(periodo) + " pelo plano " + plano + ", até eu cancelar.";
	}

	/** "na App Store", "no Google Play". */
	static String naLoja(LojaDeAplicativos loja) {
		return ("google".equals(loja.codigo()) ? "no " : "na ") + loja.nome();
	}

	/** "pela App Store", "pelo Google Play". */
	static String pelaLoja(LojaDeAplicativos loja) {
		return ("google".equals(loja.codigo()) ? "pelo " : "pela ") + loja.nome();
	}

	/** Ao lado do botão de assinar, no app: ali o preço e a confirmação são da loja. Fica guardada com o preço que a pessoa viu. */
	static String renovacaoNaLoja(Periodo periodo, LojaDeAplicativos loja) {
		return "Renova " + cadaPeriodo(periodo) + ", até você cancelar " + naLoja(loja) + ".";
	}

	/** Quem perde a conta (excluiu ou foi suspensa) lê que não paga mais. devolve: o que volta, em centavos (nulo: nada). */
	static String naoPagaMais(String plano, Integer devolve) {
		return "Sua assinatura do plano " + plano + " foi cancelada: não haverá novas cobranças."
				+ (devolve == null ? "" : " O valor de " + reais(devolve) + " volta inteiro, pela mesma forma de pagamento.");
	}

	/** A App Store só ouve a própria pessoa: como ela cancela por lá. */
	static String soVoceCancela(String plano) {
		return "Sua assinatura do plano " + plano + " foi feita na App Store, e só você pode cancelar por lá: no iPhone, abra Ajustes, toque no seu nome "
				+ "e em Assinaturas. Até você cancelar, a Apple continua cobrando.";
	}

	/** O número que comprova um pedido da pessoa (cancelar, desistir): o ano e a linha do histórico. */
	static String protocolo(long evento, Instant quando) {
		return "%d%06d".formatted(quando.atZone(Datas.FUSO).getYear(), evento);
	}

	/** O primeiro nome ("Clara Vasconcelos" vira "Clara"). */
	static String primeiroNome(String nome) {
		return nome == null || nome.isBlank() ? null : nome.strip().split("\\s+")[0];
	}

}
