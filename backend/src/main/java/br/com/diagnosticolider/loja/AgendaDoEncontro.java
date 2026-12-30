package br.com.diagnosticolider.loja;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Um encontro na agenda da pessoa: o arquivo .ics (Apple, Outlook e as outras) e o link do Google Agenda. Nenhum dos dois leva o link da
 * sala, que fica em Meus pedidos: o arquivo se abre sem senha e costuma ser repassado.
 *
 * O UID é sempre o mesmo para o mesmo pedido, e a sequência sobe a cada mudança de data: quem abre o arquivo novo vê o compromisso
 * mudar de lugar, e não um segundo compromisso.
 */
record AgendaDoEncontro(UUID codigo, int sequencia, String titulo, Instant inicio, Instant fim, String meusPedidos, String dominio) {

	private static final DateTimeFormatter UTC = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'", Locale.ROOT).withZone(ZoneOffset.UTC);

	private static final String DESCRICAO = "Encontro ao vivo, on-line. O link da sala fica em Meus pedidos: ";

	/** O começo do convite: o que a pessoa lê antes do link. */
	private String descricao() {
		return DESCRICAO + meusPedidos;
	}

	/** O arquivo de agenda (RFC 5545): linhas com CRLF, no máximo 75 bytes cada uma. */
	String ics(Instant agora) {
		List<String> linhas = new ArrayList<>(List.of("BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lideranca Adulta//Loja//PT-BR", "CALSCALE:GREGORIAN",
				"METHOD:PUBLISH", "BEGIN:VEVENT", "UID:encontro-" + codigo + "@" + dominio, "SEQUENCE:" + sequencia, "DTSTAMP:" + UTC.format(agora),
				"DTSTART:" + UTC.format(inicio), "DTEND:" + UTC.format(fim), "SUMMARY:" + escapar(titulo), "DESCRIPTION:" + escapar(descricao()),
				"LOCATION:On-line", "URL:" + meusPedidos, "STATUS:CONFIRMED", "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY",
				"DESCRIPTION:" + escapar("Começa em 15 minutos: " + titulo), "END:VALARM", "END:VEVENT", "END:VCALENDAR"));
		StringBuilder saida = new StringBuilder();
		linhas.forEach(l -> saida.append(dobrar(l)).append("\r\n"));
		return saida.toString();
	}

	/** O Google Agenda com tudo preenchido: a pessoa só salva. */
	String google() {
		return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + url(titulo) + "&dates=" + UTC.format(inicio) + "/" + UTC.format(fim)
				+ "&details=" + url(descricao()) + "&location=" + url("On-line");
	}

	private static String url(String texto) {
		return URLEncoder.encode(texto, StandardCharsets.UTF_8).replace("+", "%20");
	}

	private static String escapar(String texto) {
		return texto.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r\n", "\\n").replace("\n", "\\n");
	}

	/** Uma linha comprida continua na seguinte, que começa com um espaço. A conta é em bytes, sem partir uma letra acentuada. */
	private static String dobrar(String linha) {
		StringBuilder saida = new StringBuilder();
		int bytes = 0;
		for (int i = 0; i < linha.length();) {
			int letra = linha.codePointAt(i);
			String s = new String(Character.toChars(letra));
			int tamanho = s.getBytes(StandardCharsets.UTF_8).length;
			if (bytes + tamanho > 75) {
				saida.append("\r\n ");
				bytes = 1;
			}
			saida.append(s);
			bytes += tamanho;
			i += Character.charCount(letra);
		}
		return saida.toString();
	}

}
