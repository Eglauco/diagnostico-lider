package br.com.diagnosticolider.comunidade;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import br.com.diagnosticolider.portal.PortalService;

/**
 * As regras fixas da Comunidade, uma só para todos os líderes do portal (desde 19/12/2026), sem empresa (desde
 * 20/12/2026): a chave, o título, os combinados, os limites de cada campo, a cor de cada líder e o endereço do perfil.
 */
final class RegrasDaComunidade {

	/**
	 * A chave da comunidade de todos ("aberta" ficou do tempo em que cada empresa tinha a sua e esta era só dos líderes
	 * sem empresa).
	 */
	static final String ABERTA = "aberta";

	/**
	 * A comunidade das contas de teste (V64): os revisores das lojas e os líderes da demonstração. É igual à outra, em
	 * separado: quem está numa não vê a outra, e só o painel vê as duas.
	 */
	static final String TESTE = "teste";

	/** A comunidade em que esta pessoa lê e escreve. */
	static String de(PortalService.Pessoa pessoa) {
		return pessoa.teste() ? TESTE : ABERTA;
	}

	/** O que está nesta comunidade é de uma conta de teste (no painel, a etiqueta "Teste"). */
	static boolean deTeste(String comunidade) {
		return TESTE.equals(comunidade);
	}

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

	/** Quantas dúvidas respondidas nas aulas a página do mentor mostra. */
	static final int DUVIDAS_DO_MENTOR = 30;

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

	/** "Perguntar de novo": quantas perguntas cabem numa conversa (a primeira conta). */
	static final int PERGUNTAS_POR_CONVERSA = 10;

	/** A fila "respondidas" do painel mostra as respostas dos últimos 90 dias. */
	static final Duration JANELA_DAS_RESPONDIDAS = Duration.ofDays(90);

	/** A nota de quem denuncia, o argumento da contestação e a nota da decisão da equipe. */
	static final int NOTA_DA_DENUNCIA = 500;

	static final int ARGUMENTO_DA_CONTESTACAO = 1000;

	static final int NOTA_DA_DECISAO = 500;

	/** O que a equipe conta a quem recebe a decisão (cabe no aviso do sino). */
	static final int EXPLICACAO_DA_DECISAO = 300;

	/** O que a pessoa fez, no e-mail da conta suspensa. */
	static final int EXPLICACAO_DA_SUSPENSAO = 500;

	/** O painel mostra quem foi bloqueado nos últimos 90 dias. */
	static final Duration JANELA_DOS_BLOQUEIOS = Duration.ofDays(90);

	/** A cópia do texto denunciado que o painel lê (mesmo depois de apagado). */
	static final int TRECHO_DA_DENUNCIA = 280;

	/** A lista de denúncias e contestações decididas do painel mostra as dos últimos 90 dias. */
	static final Duration JANELA_DAS_DECIDIDAS = Duration.ofDays(90);

	/**
	 * Como se conversa aqui, o que não pode e o que acontece com quem descumpre (a Apple e o Google pedem os três à vista). São os mesmos
	 * textos dos Termos de uso: REGRAS_DA_COMUNIDADE de frontend/src/app/compartilhado/regras-da-comunidade.ts (o teste confere).
	 */
	static final List<String> REGRAS = List.of("Fale da situação, não da pessoa. Não diga quem disse nem de que área é.",
			"Aqui há líderes de várias empresas: salários, reajustes, benefícios e planos da sua empresa ficam fora.",
			"Aqui ninguém vende nada, nem recruta, nem cobra participação.",
			"Viu algo errado? Use o ⋯ para denunciar: some para você na hora, e a equipe revê em até 24 horas.");

	static final List<String> PROIBIDO = List.of("Assédio, ameaça, humilhação ou perseguição.",
			"Ódio ou discriminação por raça, cor, gênero, orientação sexual, religião, origem, idade ou deficiência.",
			"Conteúdo sexual ou nudez, cantada insistente e imagem íntima de qualquer pessoa.",
			"Qualquer conteúdo que sexualize, exponha ou ponha em risco criança ou adolescente. Sai na hora, a conta é encerrada e as autoridades são avisadas.",
			"Violência, crime, terrorismo, armas ou drogas: mostrar para incentivar, ensinar ou vender.",
			"Incentivo ao suicídio ou à automutilação. Se você está passando por isso, ligue 188 (CVV): é de graça e funciona 24 horas.",
			"Golpe, spam, venda, recrutamento e divulgação de apostas.",
			"Dados pessoais de outra pessoa e informação confidencial de empresa.",
			"Perfil falso ou se passar por outra pessoa.",
			"Textos, imagens e vídeos de outra pessoa sem permissão.");

	static final String CONSEQUENCIAS = "Não toleramos conteúdo ofensivo nem quem desrespeita os outros. A equipe revê cada denúncia em até 24 horas "
			+ "(os casos graves, em poucas horas), tira do ar o que descumpre as regras e pode suspender ou encerrar a conta. Quem publicou recebe o "
			+ "motivo e pode pedir a revisão em até 30 dias.";

	/** O momento de liderança que o próprio líder declara. */
	static final Set<String> MOMENTOS = Set.of("primeira", "lideres", "gerencia", "transicao");

	/** As cores dos avatares sem foto: a mesma lista CORES da comunidade no front, na mesma ordem. */
	static final List<String> CORES = List.of("#3d5a8a", "#6f4a86", "#2f6e62", "#85553a", "#4f6a2c", "#8a3f52", "#3f6380", "#6b5a2a");

	/** O endereço de um conteúdo (o slug do catálogo). */
	static final Pattern SLUG = Pattern.compile("[a-z0-9][a-z0-9-]{0,119}");

	private static final Pattern FORA_DO_SLUG = Pattern.compile("[^a-z0-9]+");

	private static final String LETRAS_DO_CODIGO = "abcdefghijklmnopqrstuvwxyz0123456789";

	private static final SecureRandom ACASO = new SecureRandom();

	private RegrasDaComunidade() {
	}

	/** "Comunidade do Portal do Líder": a de todos. */
	static final String TITULO = "Comunidade do Portal do Líder";

	/**
	 * Quem lê o que se escreve aqui, na linha de baixo do título: os líderes do portal e a equipe do painel, que lê para
	 * cuidar das regras e das denúncias (só leitura). Nenhuma empresa lê.
	 */
	static final String QUEM_LE = "Os líderes e os mentores do Portal do Líder e a equipe que cuida da comunidade leem o que se escreve aqui. Nenhuma empresa lê.";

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

	/** O link do sino para uma pergunta de uma aula: o player abre a aula com as perguntas abertas, nesta. */
	static String linkDaAula(String conteudo, String aula, Long pergunta) {
		return "/portal-lider/assistir/" + conteudo + "?aula=" + aula + "&perguntas=1&pergunta=" + pergunta;
	}

	/** O link do sino do mentor: a tela dele, com a pergunta à vista. */
	static String linkDoMentor(Long pergunta) {
		return "/portal-lider/mentor?pergunta=" + pergunta;
	}

	/** O link do sino do mentor para uma resposta que ele já deu. */
	static String linkDaRespostaDoMentor(Long resposta) {
		return "/portal-lider/mentor?resposta=" + resposta;
	}

	/** O link do sino para uma pergunta sua à equipe (ela não aparece para os outros na aula). */
	static String linkDaMinhaPergunta(Long pergunta) {
		return "/portal-lider/minhas-perguntas?pergunta=" + pergunta;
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
