package br.com.diagnosticolider.mensagens;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

/**
 * As regras fixas das Mensagens entre líderes (23/12/2026): os limites, os prazos e as frases. O site e o app repetem os limites
 * em frontend/src/app/portal/mensagens/regras-das-mensagens.ts e em app/src/dominio/mensagens.ts: mude os três juntos.
 * <p>
 * A conversa começa por um pedido: uma mensagem só, de texto, sem link nem telefone. A outra pessoa aceita ou não, e quem pediu
 * nunca fica sabendo da recusa.
 */
final class RegrasDasMensagens {

	// ------------------------------------------------------------------ o texto

	static final int TEXTO = 4000;

	static final int TEXTO_DO_PEDIDO = 300;

	/** Editar vale por 15 minutos; apagar para os dois, a qualquer hora. */
	static final Duration EDITAR_ATE = Duration.ofMinutes(15);

	/** Quantas vezes uma mensagem pode ser corrigida: cada texto de antes fica guardado (cifrado) para uma denúncia. */
	static final int EDICOES = 20;

	/** O texto apagado, ou o de antes de uma edição, fica guardado (cifrado) só para uma denúncia, e depois sai de vez. */
	static final Duration APAGADA_GUARDADA_POR = Duration.ofDays(14);

	/** O que uma conta excluída escreveu: some para os dois na hora e fica guardado por mais tempo, só para uma denúncia. */
	static final Duration EXCLUIDA_GUARDADA_POR = Duration.ofDays(30);

	/** As reações (uma por pessoa em cada mensagem): as seis que aparecem primeiro e as do "+". */
	static final Set<String> REACOES = Set.of("👏", "❤️", "💡", "😄", "😮", "🙏", "👍", "🎉", "🔥", "💪", "🤝", "✅", "👀", "🤔", "😅", "😢", "🙌",
			"🚀", "☕", "📌", "🧠", "😍", "😬", "💯");

	/** Quantas letras do texto a linha da lista e a resposta citada mostram. */
	static final int RESUMO = 140;

	// ------------------------------------------------------------------ os pedidos

	/** Quantos pedidos sem resposta uma pessoa pode ter ao mesmo tempo. */
	static final int PEDIDOS_ABERTOS = 20;

	static final int PEDIDOS_POR_DIA = 10;

	/** Nos primeiros 30 dias da conta, menos pedidos por dia. */
	static final int PEDIDOS_POR_DIA_NO_COMECO = 5;

	static final Duration CONTA_NOVA = Duration.ofDays(30);

	/** Depois disto o pedido sai do contador e da conta de quem pediu (continua na lista de quem recebeu). */
	static final Duration PEDIDO_CONTA_POR = Duration.ofDays(30);

	/** Quem apagou o próprio pedido só manda outro à mesma pessoa no dia seguinte. */
	static final Duration OUTRO_PEDIDO_DEPOIS_DE = Duration.ofDays(1);

	// ------------------------------------------------------------------ o ritmo e as páginas

	/** 20 mensagens em 30 segundos é mais do que alguém escreve. */
	static final int RAJADA = 20;

	static final Duration JANELA_DA_RAJADA = Duration.ofSeconds(30);

	static final int POR_PAGINA = 30;

	/** A conversa abre com todas as não lidas e mais estas antes delas, para a pessoa se situar. */
	static final int ANTES_DAS_NAO_LIDAS = 10;

	static final int POR_PAGINA_MAXIMO = 200;

	/** "Ir até a mensagem": o quanto a conversa volta de uma vez. */
	static final int PULO_MAXIMO = 1000;

	/** Quem ficou muito para trás recarrega a conversa em vez de receber as mudanças uma a uma. */
	static final int MUDANCAS = 200;

	/** Quantas conversas a lista traz. */
	static final int CONVERSAS = 300;

	/** A busca abre (decifra) no máximo as últimas mensagens da pessoa. */
	static final int NA_BUSCA = 5000;

	static final int ACHADAS = 30;

	/** Quantas pessoas cada grupo de "Nova conversa" sugere. */
	static final int SUGERIDAS = 12;

	static final int TEMAS_SUGERIDOS = 12;

	/** Entre quantos conhecidos do mural a "Nova conversa" procura, quando só dá para falar com eles. */
	static final int CONHECIDOS = 200;

	/** Quantas aulas trocadas e quantos combinados a ficha da conversa mostra. */
	static final int AULAS_NA_FICHA = 6;

	static final int COMBINADOS_NA_FICHA = 10;

	// ------------------------------------------------------------------ o contato novo

	/** Nos primeiros dias da conversa, quem recebe um link, um pix ou um convite para outro app vê um aviso. */
	static final Duration CONTATO_NOVO = Duration.ofDays(3);

	// ------------------------------------------------------------------ o combinado e os dois olhares

	static final int TEXTO_DO_COMBINADO = 140;

	/** Cada campo do "Como foi?": o que aconteceu e o que faria diferente. */
	static final int COMO_FOI = 1000;

	static final int DIAS_DO_COMBINADO = 60;

	/** Quantos combinados abertos cada pessoa tem numa conversa: mais do que isso, nenhum é para valer. */
	static final int COMBINADOS_ABERTOS = 3;

	/** A pergunta "Como foi?" chega no fim da tarde do dia combinado, na hora de onde a pessoa está. */
	static final LocalTime PERGUNTAR_AS = LocalTime.of(17, 30);

	/** O combinado feito no fim da tarde para o mesmo dia ganha pelo menos este tempo antes da pergunta. */
	static final Duration PERGUNTAR_NO_MINIMO_EM = Duration.ofHours(2);

	/** Sem resposta, um lembrete só. */
	static final Duration LEMBRAR_DEPOIS_DE = Duration.ofDays(2);

	/** Um combinado que passou disto sem pergunta (as mensagens estavam desligadas) não é mais perguntado. */
	static final Duration PERGUNTA_VALE = Duration.ofDays(10);

	/** Por quantos dias o cartão "É hoje" continua esperando a resposta de quem combinou. */
	static final int DIAS_DO_CARTAO_HOJE = 7;

	static final int PERGUNTA_DOS_OLHARES = 300;

	static final int RESPOSTA_DOS_OLHARES = 1000;

	/** O ponto do vídeo de um trecho vai até 24 horas (em segundos). */
	static final int SEGUNDOS_MAXIMO = 86_400;

	// ------------------------------------------------------------------ a denúncia

	static final int NOTA_DA_DENUNCIA = 500;

	/** Quantas mensagens cabem numa denúncia. */
	static final int MENSAGENS_NA_DENUNCIA = 30;

	/** Três pessoas diferentes em 30 dias (ou uma denúncia grave): a pessoa não começa conversa nova até a revisão. */
	static final int PESSOAS_PARA_CONTER = 3;

	static final Duration JANELA_DA_CONTENCAO = Duration.ofDays(30);

	/** A cópia das mensagens denunciadas sai depois disto, contado da decisão. O "Como cuidamos das suas mensagens" diz o mesmo. */
	static final Duration COPIA_GUARDADA_POR = Duration.ofDays(180);

	/** Num motivo grave que a equipe confirmou, a cópia fica 3 anos. */
	static final Duration COPIA_GRAVE_GUARDADA_POR = Duration.ofDays(3 * 365);

	/** A pausa "sem prazo" da equipe: vale até ela liberar. As telas mostram "até a equipe liberar". */
	static final Instant SEM_PRAZO = Instant.parse("9999-12-31T00:00:00Z");

	// ------------------------------------------------------------------ os avisos

	/** Quem está lendo não precisa do celular tocando: espera um pouco e confere de novo. */
	static final Duration ESPERA_DO_PUSH = Duration.ofSeconds(6);

	/** Quem aceitou costuma escrever em seguida: a mensagem dela já conta do aceite. */
	static final Duration ESPERA_DO_ACEITE = Duration.ofSeconds(60);

	/** O e-mail só sai se a mensagem ficou este tempo sem ser aberta, no máximo um por dia. */
	static final Duration EMAIL_DEPOIS_DE = Duration.ofHours(6);

	static final Duration ENTRE_EMAILS = Duration.ofHours(20);

	/** Mensagem mais velha do que isto não gera mais e-mail. */
	static final Duration EMAIL_ATE = Duration.ofDays(3);

	// ------------------------------------------------------------------ as frases

	/** A mesma frase para quem desligou, bloqueou ou foi pausado: ninguém descobre qual foi. (A conta excluída não se esconde.) */
	static final String INDISPONIVEL = "%s não está recebendo mensagens.";

	static final String CONTA_EXCLUIDA = "Conta excluída";

	static final String FORA_DO_AR = "As mensagens estão fora do ar no momento. Volte mais tarde.";

	static final String NAO_ENCONTRADA = "Esta conversa não está mais aqui.";

	static final String MENSAGEM_NAO_ENCONTRADA = "Esta mensagem não está mais na conversa.";

	static final String SEM_CONTATO_NO_PEDIDO = "O primeiro contato vai sem link, e-mail nem telefone. Tire do texto para enviar.";

	static final String SEM_OFENSA_NO_PEDIDO = "Tire as palavras ofensivas para enviar o pedido.";

	private RegrasDasMensagens() {
	}

	/** A hora de perguntar "Como foi?": 17h30 do dia, no fuso da pessoa, e nunca antes de 2 horas depois de combinar. */
	static Instant perguntarEm(LocalDate dia, ZoneId fuso, Instant agora) {
		Instant noDia = dia.atTime(PERGUNTAR_AS).atZone(fuso).toInstant();
		Instant minimo = agora.plus(PERGUNTAR_NO_MINIMO_EM);
		return noDia.isBefore(minimo) ? minimo : noDia;
	}

	/** O link do sino, do push e do e-mail para uma conversa. */
	static String link(String codigo) {
		return "/portal-lider/mensagens/" + codigo;
	}

	/** Uma lista curta para quem lê: "Ana", "Ana e Bruno", "Ana, Bruno e mais 3". */
	static String nomes(List<String> nomes) {
		return switch (nomes.size()) {
			case 0 -> "";
			case 1 -> nomes.getFirst();
			case 2 -> nomes.getFirst() + " e " + nomes.getLast();
			case 3 -> nomes.get(0) + ", " + nomes.get(1) + " e " + nomes.get(2);
			default -> nomes.get(0) + ", " + nomes.get(1) + " e mais " + (nomes.size() - 2);
		};
	}

}
