package br.com.diagnosticolider.portal;

import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import br.com.diagnosticolider.compartilhado.TextoEscrito;
import br.com.diagnosticolider.compartilhado.Datas;

/**
 * As regras do push, sem banco nem rede: o que toca o celular, quando e com que texto.
 * <ul>
 * <li>Silêncio das 21h às 8h, no fuso do aparelho: o que chega à noite espera a manhã.</li>
 * <li>Mais de {@value #SEPARADOS} avisos de uma vez viram um só ("Você tem 5 avisos novos").</li>
 * <li>Até {@value #CONVERSAS_POR_DIA} da comunidade por dia em cada aparelho; os outros ficam no sino.</li>
 * <li>A decisão da moderação não vai escrita no push: a tela bloqueada fica à vista de quem está por perto.</li>
 * </ul>
 */
final class RegrasDoPush {

	/** Um aviso mais velho que isto já não é notícia para o celular (e cobre a noite inteira de silêncio). */
	static final Duration VALE_POR = Duration.ofHours(24);

	/** O certificado espera um pouco: quem acabou de concluir costuma abrir na hora, e aí o push não sai. */
	static final Duration ESPERA_DO_CERTIFICADO = Duration.ofMinutes(10);

	static final int SEPARADOS = 3;

	static final int CONVERSAS_POR_DIA = 6;

	static final int TENTATIVAS = 6;

	private static final LocalTime ACORDA = LocalTime.of(8, 0);

	private static final LocalTime DORME = LocalTime.of(21, 0);

	private static final int TITULO = 110;

	private static final int TEXTO = 240;

	private static final String MODERACAO = "comunidade:moderacao:";

	/** O canal do Android sem som, para as mensagens que chegam à noite. */
	static final String CANAL_DA_NOITE = "mensagens-noite";

	private static final Pattern TOKEN = Pattern.compile("Expo(nent)?PushToken\\[[A-Za-z0-9_-]{10,120}]");

	private RegrasDoPush() {
	}

	/** Um aviso do sino que pode tocar um aparelho. sem: os assuntos que a pessoa desligou no celular. */
	record Candidato(long avisoId, long aparelhoId, TipoDeAviso tipo, String chave, String titulo, String texto, String link,
			String conteudo, Instant quando, boolean adiado, Set<TipoDeAviso.Categoria> sinoSem, Set<AssuntoDoPush> sem) {
	}

	/** O que aparece no celular. url: o caminho do portal que o toque abre (o app traduz para a tela dele). */
	record Mensagem(String canal, String titulo, String texto, String url, boolean resumo) {
	}

	/** A decisão sobre um candidato: com mensagem, toca; sem, fica só no sino (motivo). */
	record Decisao(Candidato candidato, Mensagem mensagem, String motivo) {
	}

	/** Decide os avisos de um aparelho, do mais antigo para o mais novo. conversasHoje: quantas da comunidade já tocaram hoje. */
	static List<Decisao> decidir(List<Candidato> doAparelho, int conversasHoje) {
		List<Decisao> decisoes = new ArrayList<>();
		List<Candidato> tocam = new ArrayList<>();
		int conversas = conversasHoje;
		for (Candidato c : doAparelho) {
			AssuntoDoPush assunto = AssuntoDoPush.de(c.tipo(), c.chave(), c.adiado());
			if (assunto == null) {
				decisoes.add(new Decisao(c, null, "só no sino"));
			}
			else if (c.sem().contains(assunto) || c.sinoSem().contains(c.tipo().categoria())) {
				decisoes.add(new Decisao(c, null, "desligado pela pessoa"));
			}
			else if (assunto == AssuntoDoPush.COMUNIDADE && !c.chave().startsWith(MODERACAO) && conversas >= CONVERSAS_POR_DIA) {
				decisoes.add(new Decisao(c, null, "limite do dia"));
			}
			else {
				conversas += assunto == AssuntoDoPush.COMUNIDADE ? 1 : 0;
				tocam.add(c);
			}
		}
		if (tocam.size() <= SEPARADOS) {
			tocam.forEach(c -> decisoes.add(new Decisao(c, mensagem(c), null)));
			return decisoes;
		}
		// O resumo sai no lugar do mais novo; os outros ficam registrados para não voltarem na próxima rodada.
		Candidato ultimo = tocam.getLast();
		tocam.stream().limit(tocam.size() - 1L).forEach(c -> decisoes.add(new Decisao(c, null, "foi no resumo")));
		decisoes.add(new Decisao(ultimo, resumo(tocam), null));
		return decisoes;
	}

	static Mensagem mensagem(Candidato c) {
		String canal = AssuntoDoPush.de(c.tipo(), c.chave(), c.adiado()).canal();
		String url = c.link() != null ? c.link() : c.conteudo() != null ? "/portal-lider?t=" + c.conteudo() : "/portal-lider/avisos";
		if (c.chave().startsWith(MODERACAO)) {
			return new Mensagem(canal, "Uma decisão da equipe da comunidade", "Toque para ver os detalhes.", url, false);
		}
		return new Mensagem(canal, cortar(c.titulo(), TITULO), cortar(c.texto(), TEXTO), url, false);
	}

	/** Uma conversa: à noite ela chega, mas sem som (a não ser a resposta que a pessoa está esperando). */
	static Mensagem daConversa(MensagensNoCelular.Origem origem, MensagensNoCelular.Aviso a, boolean noite) {
		return new Mensagem(noite && !a.acorda() ? CANAL_DA_NOITE : origem.assunto.canal(), cortar(a.titulo(), TITULO), cortar(a.texto(), TEXTO),
				origem.endereco + a.codigo(), false);
	}

	private static Mensagem resumo(List<Candidato> tocam) {
		Candidato ultimo = tocam.getLast();
		String texto = mensagem(ultimo).titulo() + " e mais " + (tocam.size() - 1) + ".";
		return new Mensagem(mensagem(ultimo).canal(), "Você tem " + tocam.size() + " avisos novos", cortar(texto, TEXTO),
				"/portal-lider/avisos", true);
	}

	// ------------------------------------------------------------------ o horário

	static boolean acordado(ZoneId fuso, Instant agora) {
		LocalTime hora = agora.atZone(fuso).toLocalTime();
		return !hora.isBefore(ACORDA) && hora.isBefore(DORME);
	}

	/** A próxima manhã às 8h, no fuso do aparelho. */
	static Instant proximaManha(ZoneId fuso, Instant agora) {
		ZonedDateTime aqui = agora.atZone(fuso);
		ZonedDateTime manha = aqui.with(ACORDA);
		return (manha.isAfter(aqui) ? manha : aqui.plusDays(1).with(ACORDA)).toInstant();
	}

	/** O fuso que o aparelho mandou; o de Brasília se ele não mandou um que exista. */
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

	/** Quanto esperar para tentar de novo, dobrando a cada vez: 30 s, 2 min, 8 min, 32 min, 2 h. */
	static Duration espera(int tentativas) {
		return Duration.ofSeconds(30L << Math.clamp(2L * (tentativas - 1), 0, 8));
	}

	static boolean tokenValido(String token) {
		return token != null && TOKEN.matcher(token).matches();
	}

	private static String cortar(String texto, int maximo) {
		return texto == null ? "" : TextoEscrito.cortado(texto, maximo);
	}

}
