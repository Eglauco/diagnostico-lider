package br.com.diagnosticolider.mensagens;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.UUID;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.compartilhado.PalavrasOfensivas;
import br.com.diagnosticolider.compartilhado.TextoEscrito;

/** Confere o que a pessoa escreveu antes de gravar: o tamanho, os links, as ofensas, o dia. Os erros apontam o campo da tela. */
final class Conferencia {

	private static final String SEM_LINKS = "Os links estão desligados no momento. Tire o link para enviar.";

	private static final String SEM_OFENSA = "Tire as palavras ofensivas do texto para enviar.";

	private Conferencia() {
	}

	/** Um texto que não pode faltar. */
	static String texto(String bruto, String campo, int maximo, String faltou) {
		String t = opcional(bruto, campo, maximo);
		if (t == null) {
			throw ErrosDasMensagens.invalido(faltou, campo);
		}
		return t;
	}

	/** Um texto que pode faltar (nulo: veio vazio). */
	static String opcional(String bruto, String campo, int maximo) {
		String t = limpo(bruto);
		if (t.isEmpty()) {
			return null;
		}
		if (t.length() > maximo) {
			throw ErrosDasMensagens.invalido("Use até " + Numeros.milhar(maximo) + " caracteres.", campo);
		}
		return t;
	}

	/** Sem espaço nas pontas, sem caracteres de controle e com uma quebra de linha só de cada vez (até duas seguidas). */
	static String limpo(String bruto) {
		return TextoEscrito.limpo(bruto);
	}

	/** O primeiro contato: curto, sem link, e-mail nem telefone, e sem palavrão. */
	static String primeiroContato(String bruto) {
		String t = limpo(bruto);
		if (t.isEmpty()) {
			throw ErrosDasMensagens.invalido("Escreva a mensagem.", "texto");
		}
		if (t.length() > RegrasDasMensagens.TEXTO_DO_PEDIDO) {
			throw ErrosDasMensagens.invalido("O primeiro contato tem até " + RegrasDasMensagens.TEXTO_DO_PEDIDO + " caracteres.", "texto");
		}
		if (ContatoNoTexto.tem(t)) {
			throw ErrosDasMensagens.invalido(RegrasDasMensagens.SEM_CONTATO_NO_PEDIDO, "texto");
		}
		if (PalavrasOfensivas.palavrao(t)) {
			throw ErrosDasMensagens.invalido(RegrasDasMensagens.SEM_OFENSA_NO_PEDIDO, "texto");
		}
		return t;
	}

	/** Os links, quando a equipe os desligou para todos. */
	static void links(ChavesGerais.Geral geral, String texto, String campo) {
		if (!geral.links() && ContatoNoTexto.temLink(texto)) {
			throw ErrosDasMensagens.invalido(SEM_LINKS, campo);
		}
	}

	/** Os cartões (combinado, dois olhares, "Como foi?") não têm como chegar cobertos: a ofensa pesada não entra. */
	static void semOfensa(String texto, String campo) {
		if (PalavrasOfensivas.pesada(texto)) {
			throw ErrosDasMensagens.invalido(SEM_OFENSA, campo);
		}
	}

	/** Um código que veio no endereço ou no pedido (vazio: não é um). Com um caractere de controle, o banco nem aceita procurar. */
	static String codigo(String bruto) {
		String c = bruto == null ? "" : bruto.strip();
		return c.length() > 120 || c.chars().anyMatch(Character::isISOControl) ? "" : c;
	}

	/** O id que o aparelho deu à mensagem. */
	static UUID chave(String bruta) {
		try {
			return UUID.fromString(bruta == null ? "" : bruta.strip());
		}
		catch (IllegalArgumentException e) {
			throw ErrosDasMensagens.invalido("A mensagem veio sem a chave dela. Atualize a página e tente de novo.", "chave");
		}
	}

	/** O fuso do aparelho (o de Brasília se ele não mandou um que exista). */
	static ZoneId fuso(String nome) {
		if (nome == null || nome.isBlank() || nome.length() > 60) {
			return Datas.FUSO;
		}
		try {
			return ZoneId.of(nome.strip());
		}
		catch (DateTimeException e) {
			return Datas.FUSO;
		}
	}

	/** O dia de um combinado: de hoje a 60 dias, onde a pessoa está. */
	static LocalDate dia(String bruto, ZoneId fuso, Instant agora) {
		LocalDate hoje = agora.atZone(fuso).toLocalDate();
		LocalDate dia;
		try {
			dia = LocalDate.parse(bruto == null ? "" : bruto.strip());
		}
		catch (DateTimeParseException e) {
			throw ErrosDasMensagens.invalido("Escolha o dia.", "dia");
		}
		if (dia.isBefore(hoje)) {
			throw ErrosDasMensagens.invalido("Escolha hoje ou um dia que ainda vem.", "dia");
		}
		if (dia.isAfter(hoje.plusDays(RegrasDasMensagens.DIAS_DO_COMBINADO))) {
			throw ErrosDasMensagens.invalido("Escolha um dia daqui a no máximo " + RegrasDasMensagens.DIAS_DO_COMBINADO + " dias.", "dia");
		}
		return dia;
	}

}
