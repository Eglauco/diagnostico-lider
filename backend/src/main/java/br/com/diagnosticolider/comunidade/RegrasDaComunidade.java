package br.com.diagnosticolider.comunidade;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * As regras fixas da Comunidade: as chaves (uma comunidade por empresa, "empresa-12", e a aberta, dos líderes sem
 * empresa), os títulos, os combinados, os limites de cada campo, a cor de cada líder e o endereço do perfil.
 */
final class RegrasDaComunidade {

	/** A comunidade dos líderes sem empresa (o link geral). */
	static final String ABERTA = "aberta";

	static final String PREFIXO_DA_EMPRESA = "empresa-";

	/** Os números da comunidade (líderes, ativos, quem faz um conteúdo) só aparecem a partir de 5, como os do RH. */
	static final int MINIMO_PARA_CONTAR = 5;

	static final int TEXTO_DO_POST = 3000;

	static final int TEXTO_DA_RESPOSTA = 2000;

	static final int LINHA = 120;

	static final int SOBRE = 1000;

	static final int TEMAS = 5;

	static final int TEMA = 40;

	static final int CARGOS = 10;

	static final int CARGO = 80;

	static final int DETALHE_DO_CARGO = 120;

	/** O ano mais antigo que a trajetória aceita. */
	static final int PRIMEIRO_ANO = 1950;

	/** Ativo: escreveu ou reagiu nos últimos 30 dias. */
	static final Duration JANELA_DOS_ATIVOS = Duration.ofDays(30);

	/** Em alta: conversas dos últimos 30 dias com respostas × 5 + "Ajudou" de pelo menos 10, até 3. */
	static final Duration JANELA_EM_ALTA = Duration.ofDays(30);

	static final int PONTOS_EM_ALTA = 10;

	static final int PESO_DA_RESPOSTA = 5;

	static final int EM_ALTA = 3;

	/** Quantos posts por página do mural (o padrão e o teto). */
	static final int POR_PAGINA = 6;

	static final int POR_PAGINA_MAXIMO = 30;

	/** Quantas conversas e respostas o perfil mostra. */
	static final int NO_PERFIL = 20;

	/** Quantos rostos a página do conteúdo mostra. */
	static final int ROSTOS = 3;

	static final int SUGERIDOS = 4;

	static final int SUGERIDOS_MAXIMO = 12;

	static final int NA_BUSCA = 5;

	static final int NA_BUSCA_MAXIMO = 20;

	/** A pergunta ao mentor e a resposta dele. */
	static final int TEXTO_DA_PERGUNTA = 600;

	static final int TEXTO_DA_RESPOSTA_DO_MENTOR = 4000;

	/** O ponto do vídeo de uma pergunta vai até 24 horas (em segundos). */
	static final int NO_VIDEO_MAXIMO = 86_400;

	/** A fila "respondidas" do painel mostra as respostas dos últimos 90 dias. */
	static final Duration JANELA_DAS_RESPONDIDAS = Duration.ofDays(90);

	/** A nota de quem denuncia, o argumento da contestação e a nota da decisão da equipe. */
	static final int NOTA_DA_DENUNCIA = 500;

	static final int ARGUMENTO_DA_CONTESTACAO = 1000;

	static final int NOTA_DA_DECISAO = 500;

	/** A cópia do texto denunciado que o painel lê (mesmo depois de apagado). */
	static final int TRECHO_DA_DENUNCIA = 280;

	/** A lista de denúncias e contestações decididas do painel mostra as dos últimos 90 dias. */
	static final Duration JANELA_DAS_DECIDIDAS = Duration.ofDays(90);

	static final List<String> REGRAS = List.of("Fale da situação, não da pessoa. Não diga quem disse nem de que área é.",
			"Aqui ninguém vende nada nem cobra participação.",
			"Viu algo errado? Toque em ⋯ e denuncie: o post some para você na hora e alguém revê.");

	/** O momento de liderança que o próprio líder declara. */
	static final Set<String> MOMENTOS = Set.of("primeira", "lideres", "gerencia", "transicao");

	/** As cores dos avatares sem foto: a mesma lista CORES da comunidade no front, na mesma ordem. */
	static final List<String> CORES = List.of("#3d5a8a", "#6f4a86", "#2f6e62", "#85553a", "#4f6a2c", "#8a3f52", "#3f6380", "#6b5a2a");

	/** O endereço de um conteúdo (o slug do catálogo). */
	static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9-]{0,119}");

	private static final Pattern CHAVE_DA_EMPRESA = Pattern.compile("empresa-([1-9][0-9]{0,17})");

	private static final Pattern FORA_DO_SLUG = Pattern.compile("[^a-z0-9]+");

	private static final String LETRAS_DO_CODIGO = "abcdefghijklmnopqrstuvwxyz0123456789";

	private static final SecureRandom ACASO = new SecureRandom();

	private RegrasDaComunidade() {
	}

	/** A chave da comunidade de uma empresa (nula: a aberta). */
	static String chave(Long empresaId) {
		return empresaId == null ? ABERTA : PREFIXO_DA_EMPRESA + empresaId;
	}

	/**
	 * A empresa de uma chave: nula na aberta. Uma chave que não é de comunidade nenhuma vira 404 (só a equipe escolhe a
	 * chave, pelo ?comunidade=).
	 */
	static Long empresaDaChave(String chave) {
		if (ABERTA.equals(chave)) {
			return null;
		}
		var m = chave == null ? null : CHAVE_DA_EMPRESA.matcher(chave);
		if (m == null || !m.matches()) {
			throw ErrosDaComunidade.naoEncontrado(ErrosDaComunidade.COMUNIDADE_NAO_ENCONTRADA);
		}
		return Long.valueOf(m.group(1));
	}

	/** "Comunidade da Vale Norte" ou "Comunidade aberta". */
	static String titulo(String empresa) {
		return empresa == null ? "Comunidade aberta" : "Comunidade da " + empresa;
	}

	/**
	 * Quem lê o que se escreve aqui, na linha de baixo do título: os líderes e a equipe do painel, que lê para cuidar
	 * das regras e das denúncias (só leitura).
	 */
	static String quemLe(String empresa) {
		return empresa == null
				? "Só líderes que entraram pelo link aberto, sem empresa, e a equipe que cuida da comunidade leem o que se escreve aqui."
				: "Só líderes da " + empresa + " e a equipe que cuida da comunidade leem o que se escreve aqui. O RH não lê.";
	}

	/** O número só a partir de 5 (nulo abaixo disso). */
	static Integer contagem(long n) {
		return n >= MINIMO_PARA_CONTAR ? Math.toIntExact(n) : null;
	}

	/**
	 * A cor fixa de cada líder: a mesma conta do front (soma × 31 + letra, em 32 bits sem sinal) sobre o código do
	 * perfil, na lista CORES.
	 */
	static String cor(String codigo) {
		long soma = 0;
		String texto = codigo == null ? "" : codigo;
		for (int i = 0; i < texto.length(); i += Character.charCount(texto.codePointAt(i))) {
			soma = (soma * 31 + texto.charAt(i)) & 0xFFFF_FFFFL;
		}
		return CORES.get((int) (soma % CORES.size()));
	}

	/** O endereço do perfil: o nome sem acento ("juliana-rocha") e 4 letras ou números ao acaso. */
	static String novoCodigo(String nome) {
		String base = FORA_DO_SLUG.matcher(TermosDaBusca.semAcento(nome)).replaceAll("-").replaceAll("^-+|-+$", "");
		if (base.length() > 40) {
			base = base.substring(0, 40).replaceAll("-+$", "");
		}
		if (base.isEmpty()) {
			base = "lider";
		}
		StringBuilder codigo = new StringBuilder(base).append('-');
		for (int i = 0; i < 4; i++) {
			codigo.append(LETRAS_DO_CODIGO.charAt(ACASO.nextInt(LETRAS_DO_CODIGO.length())));
		}
		return codigo.toString();
	}

	/** O link do sino para uma conversa. */
	static String link(Long postId) {
		return "/portal-lider/comunidade?post=" + postId;
	}

	/** O link do sino para as perguntas de uma aula: o player abre a aula com as perguntas abertas. */
	static String linkDaAula(String conteudo, String aula) {
		return "/portal-lider/assistir/" + conteudo + "?aula=" + aula + "&perguntas=1";
	}

	/** O link do sino para a decisão sobre uma publicação sua (com o pedido de revisão). */
	static String linkDaModeracao(Long denuncia) {
		return "/portal-lider/comunidade/moderacao/" + denuncia;
	}

	/** O começo de um texto numa linha só, com reticências quando corta (no fim de uma palavra). */
	static String comeco(String texto, int maximo) {
		String t = texto == null ? "" : texto.strip().replaceAll("\\s+", " ");
		if (t.length() <= maximo) {
			return t;
		}
		int corte = t.lastIndexOf(' ', maximo - 1);
		if (corte < maximo / 2) {
			corte = maximo - 1;
		}
		return t.substring(0, corte).strip() + "…";
	}

	/** O primeiro nome ("Juliana Rocha" vira "Juliana"); sem nome, "Um colega". */
	static String primeiroNome(String nome) {
		String t = nome == null ? "" : nome.strip();
		return t.isEmpty() ? "Um colega" : t.split("\\s+")[0];
	}

}
