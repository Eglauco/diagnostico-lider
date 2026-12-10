package br.com.diagnosticolider.portal;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoDoAviso;
import br.com.diagnosticolider.conteudos.CatalogoService.ModuloAvaliado;
import br.com.diagnosticolider.conteudos.Conteudo;

/**
 * O que gera os avisos do sino a partir do que aconteceu de verdade: o certificado pronto, a indicação
 * da empresa, a estreia que a pessoa pediu para lembrar, a revisão sugerida, a semana que acabou, os
 * marcos de constância, a hora de medir a curva de novo e as novidades do portal. Cada produtor olha o
 * retrato do líder e diz quais avisos devem estar no sino agora; o que deixou de valer se resolve
 * sozinho (ver {@link TipoDeAviso.AoResolver}).
 *
 * <p>
 * O tom segue a pesquisa sobre lembretes: informar sem cobrar, comparar só com o próprio passado e
 * nunca destacar semana perdida.
 */
final class ProdutoresDeAvisos {

	private static final Logger log = LoggerFactory.getLogger(ProdutoresDeAvisos.class);

	/** As novidades do portal ficam no sino por 30 dias (como no sino antigo, só do navegador). */
	static final int DIAS_DE_NOVIDADE = 30;

	/** A indicação da empresa e a estreia lembrada deixam de ser notícia depois de 60 dias. */
	static final int DIAS_DE_INDICACAO = 60;

	/** A revisão sugerida: dois dias depois de uma avaliação com nota abaixo de 8,0. */
	static final Duration REVISAO_DEPOIS = Duration.ofDays(2);

	/** Uma avaliação mais antiga que isto não vira revisão sugerida. */
	static final int DIAS_DE_REVISAO = 30;

	/** Medir a curva de novo: 3 meses depois do diagnóstico (o mesmo DIAS_PARA_MEDIR_DE_NOVO do front). */
	static final int DIAS_PARA_MEDIR_DE_NOVO = 90;

	/** Um marco aparece se foi alcançado nas últimas 2 semanas (os antigos não viram aviso de uma vez). */
	static final int DIAS_DO_MARCO = 14;

	/** A semana que acabou aparece no sino na segunda às 7h, junto com o e-mail. */
	static final int HORA_DA_SEMANA = 7;

	static final String JORNADA = "/portal-lider/minha-jornada";

	/** O texto da novidade que combina com a faixa do diagnóstico da pessoa (só no portal: o e-mail não leva). */
	static final String INDICADO = "Indicado para o seu diagnóstico";

	/** Quantas novidades do portal ficam no sino: as mais recentes (o resto está na página inicial). */
	static final int NOVIDADES_NO_SINO = 5;

	private static final DateTimeFormatter DIA_E_MES = DateTimeFormatter.ofPattern("d 'de' MMMM",
			Locale.forLanguageTag("pt-BR"));

	private ProdutoresDeAvisos() {
	}

	/**
	 * Um aviso que deve estar no sino. chave: o assunto, único por conta. link nulo: abre os detalhes do
	 * conteúdo. quando nulo: agora (o assunto não tem data própria); no futuro, o aviso espera a hora dele.
	 */
	record Desejado(TipoDeAviso tipo, String chave, String titulo, String texto, String link, String conteudo,
			Instant quando) {
	}

	/**
	 * O que os produtores disseram: os avisos desejados e os tipos que eles cobriram. Só os tipos cobertos
	 * se resolvem sozinhos: se o produtor dos certificados falhar, os avisos de certificado ficam como
	 * estão (em vez de parecerem resolvidos).
	 */
	record Producao(List<Desejado> desejados, Set<TipoDeAviso> cobertos) {
	}

	private record Produtor(TipoDeAviso tipo, Function<RetratoDoLider.Retrato, List<Desejado>> gerar) {
	}

	private static final List<Produtor> PRODUTORES = List.of(new Produtor(TipoDeAviso.CERTIFICADO, ProdutoresDeAvisos::certificados),
			new Produtor(TipoDeAviso.INDICACAO, ProdutoresDeAvisos::indicacoes),
			new Produtor(TipoDeAviso.ESTREIA, ProdutoresDeAvisos::estreias),
			new Produtor(TipoDeAviso.REVISAO, ProdutoresDeAvisos::revisoes),
			new Produtor(TipoDeAviso.SEMANA, ProdutoresDeAvisos::semana), new Produtor(TipoDeAviso.MARCO, ProdutoresDeAvisos::marco),
			new Produtor(TipoDeAviso.MEDIR, ProdutoresDeAvisos::medir),
			new Produtor(TipoDeAviso.NOVIDADE, ProdutoresDeAvisos::novidades),
			new Produtor(TipoDeAviso.NOVO_MODULO, ProdutoresDeAvisos::novosModulos),
			new Produtor(TipoDeAviso.EM_BREVE, ProdutoresDeAvisos::emBreve));

	/** Todos os avisos que devem estar no sino agora. Um produtor com problema não derruba os outros. */
	static Producao todos(RetratoDoLider.Retrato r) {
		Map<String, Desejado> porChave = new LinkedHashMap<>();
		Set<TipoDeAviso> cobertos = EnumSet.noneOf(TipoDeAviso.class);
		for (Produtor produtor : PRODUTORES) {
			try {
				produtor.gerar().apply(r).forEach(d -> porChave.putIfAbsent(d.chave(), d));
				cobertos.add(produtor.tipo());
			}
			catch (RuntimeException e) {
				log.warn("O produtor de avisos {} falhou para a conta {}", produtor.tipo(), r.pessoa().contaId(), e);
			}
		}
		return new Producao(List.copyOf(porChave.values()), cobertos);
	}

	// ------------------------------------------------------------------ para você

	/** O certificado ganho que a pessoa ainda não abriu. Abriu: o aviso fica lido. */
	static List<Desejado> certificados(RetratoDoLider.Retrato r) {
		return r.certificados()
			.stream()
			.filter(c -> c.codigo() == null)
			.map(c -> new Desejado(TipoDeAviso.CERTIFICADO, "certificado:" + c.conteudo(), "Seu certificado está pronto",
					c.nome() + ". Abra para baixar e compartilhar.", JORNADA + "/certificados", c.conteudo(), c.concluidoEm()))
			.toList();
	}

	/**
	 * O conteúdo que a empresa indicou e a pessoa ainda não começou. Indicar de novo cria outro aviso (a
	 * data entra na chave); começar o conteúdo deixa o aviso lido.
	 */
	static List<Desejado> indicacoes(RetratoDoLider.Retrato r) {
		Instant limite = r.agora().minus(Duration.ofDays(DIAS_DE_INDICACAO));
		String quem = vazio(r.pessoa().empresaDoLider()) ? "Sua empresa" : r.pessoa().empresaDoLider().strip();
		List<Desejado> lista = new ArrayList<>();
		for (JornadaDoLider.Indicacao i : r.jornada().indicacoes()) {
			ConteudoDoAviso c = r.catalogo().get(i.conteudo());
			if (c == null || c.estado() != Conteudo.Estado.PUBLICADO || i.em() == null || i.em().isBefore(limite)
					|| r.comecou(i.conteudo())) {
				continue;
			}
			LocalDate dia = i.em().atZone(Datas.FUSO).toLocalDate();
			lista.add(new Desejado(TipoDeAviso.INDICACAO, "indicacao:" + i.conteudo() + ":" + dia, quem + " indicou para você",
					c.nome() + " · " + c.categoria(), null, i.conteudo(), i.em()));
		}
		return lista;
	}

	/** Estreou o que a pessoa pediu para lembrar ("Lembrar-me"). Começou: o aviso fica lido. */
	static List<Desejado> estreias(RetratoDoLider.Retrato r) {
		Instant limite = r.agora().minus(Duration.ofDays(DIAS_DE_INDICACAO));
		List<Desejado> lista = new ArrayList<>();
		for (String slug : r.estado().lembretes()) {
			ConteudoDoAviso c = r.catalogo().get(slug);
			if (c == null || c.estado() != Conteudo.Estado.PUBLICADO || c.publicadoEm() == null || c.publicadoEm().isBefore(limite)
					|| r.comecou(slug)) {
				continue;
			}
			lista.add(new Desejado(TipoDeAviso.ESTREIA, "estreia:" + slug, "Estreou: " + c.nome(),
					"Você ativou o lembrete, e já dá para assistir.", null, slug, c.publicadoEm()));
		}
		return lista;
	}

	/**
	 * A revisão sugerida: enquanto a revisão espaçada não existe, uma só, dois dias depois da última
	 * tentativa de um módulo com nota abaixo de 8,0 (rever depois de um intervalo fixa mais do que rever
	 * logo). Uma tentativa nova no módulo tira o aviso do sino. Sem a nota 7,0 num conteúdo concluído, o
	 * texto lembra que falta ela para o certificado.
	 */
	static List<Desejado> revisoes(RetratoDoLider.Retrato r) {
		Instant limite = r.agora().minus(Duration.ofDays(DIAS_DE_REVISAO));
		Map<String, JornadaDoLider.Nota> ultimas = new LinkedHashMap<>();
		for (JornadaDoLider.Nota n : r.jornada().notas()) {
			String chave = n.conteudo() + ":" + n.modulo();
			JornadaDoLider.Nota antes = ultimas.get(chave);
			if (antes == null || n.numero() > antes.numero()) {
				ultimas.put(chave, n);
			}
		}
		List<Desejado> lista = new ArrayList<>();
		for (JornadaDoLider.Nota n : ultimas.values()) {
			ConteudoDoAviso c = r.catalogo().get(n.conteudo());
			if (c == null || n.total() <= 0 || n.em() == null || n.em().isBefore(limite) || n.acertos() * 10 >= n.total() * 8) {
				continue;
			}
			int erros = n.total() - n.acertos();
			String modulo = nomeDoModulo(c, n.modulo());
			boolean semNota = n.acertos() * 10 < n.total() * 7 && r.concluiu(n.conteudo());
			String texto = semNota
					? "Falta a nota 7,0 neste módulo para o certificado de " + c.nome() + ". Reveja os pontos de atenção e refaça a avaliação."
					: "Na avaliação de " + c.nome() + ", " + (erros == 1 ? "1 questão ficou" : erros + " questões ficaram")
							+ " para rever. Rever depois de uns dias ajuda a fixar.";
			lista.add(new Desejado(TipoDeAviso.REVISAO, "revisao:" + n.conteudo() + ":" + n.modulo() + ":" + n.numero(),
					"Hora de rever: " + modulo, texto, JORNADA + "/avaliacoes", n.conteudo(), n.em().plus(REVISAO_DEPOIS)));
		}
		return lista;
	}

	/**
	 * A semana que acabou, o check-in da segunda (o mesmo resumo do e-mail "Sua semana"). Semana vazia ou
	 * em pausa não vira aviso: nada de lembrar o que não aconteceu.
	 */
	static List<Desejado> semana(RetratoDoLider.Retrato r) {
		SemanasDoLider.Semana s = r.ritmo().passada().orElse(null);
		if (s == null || s.situacao() == SemanasDoLider.Situacao.PAUSA || s.minutosRedondos() <= 0) {
			return List.of();
		}
		boolean contagem = !r.estado().jornada().contagemOculta();
		// Conta até o domingo dessa semana, como o e-mail (a semana atual, já no ritmo, não entra antes da hora).
		int noRitmo = r.ritmo().noRitmoAntesDaPassada() + 1;
		String titulo;
		String texto;
		if (s.situacao() == SemanasDoLider.Situacao.NO_RITMO) {
			titulo = "Sua semana: meta cumprida";
			texto = tempo(s.minutosRedondos()) + " de estudo, para uma meta de " + s.meta() + " min."
					+ (contagem && noRitmo > 1 ? " São " + noRitmo + " semanas no ritmo." : "");
		}
		else {
			titulo = "Sua semana: " + tempo(s.minutosRedondos()) + " de estudo";
			texto = "Sua meta é de " + s.meta() + " min por semana. Esta semana começa agora, no seu ritmo.";
		}
		Instant quando = s.domingo().plusDays(1).atTime(HORA_DA_SEMANA, 0).atZone(Datas.FUSO).toInstant();
		return List.of(new Desejado(TipoDeAviso.SEMANA, "semana:" + s.segunda(), titulo, texto, JORNADA + "/ritmo", null, quando));
	}

	/** O marco mais recente de semanas no ritmo, se foi alcançado há pouco (e a contagem está à mostra). */
	static List<Desejado> marco(RetratoDoLider.Retrato r) {
		if (r.estado().jornada().contagemOculta()) {
			return List.of();
		}
		Integer marco = r.ritmo().constancia().ultimoMarco();
		if (marco == null) {
			return List.of();
		}
		int contadas = 0;
		SemanasDoLider.Semana alcancou = null;
		for (SemanasDoLider.Semana s : r.ritmo().semanas()) {
			if (s.situacao() == SemanasDoLider.Situacao.NO_RITMO && ++contadas == marco) {
				alcancou = s;
				break;
			}
		}
		if (alcancou == null) {
			return List.of();
		}
		Instant quando = alcancou.k() == 0 ? null : alcancou.domingo().atTime(20, 0).atZone(Datas.FUSO).toInstant();
		if (quando != null && quando.isBefore(r.agora().minus(Duration.ofDays(DIAS_DO_MARCO)))) {
			return List.of();
		}
		Integer proximo = r.ritmo().constancia().proximoMarco();
		String texto = "São " + marco + " semanas cumprindo a sua meta: " + nomeDoMarco(marco) + " de constância."
				+ (proximo == null ? "" : " O próximo marco é " + proximo + " semanas.");
		return List.of(new Desejado(TipoDeAviso.MARCO, "marco:" + marco, marco + " semanas no ritmo", texto, JORNADA + "/ritmo", null,
				quando));
	}

	/**
	 * Faz 3 meses do diagnóstico: quando o convite para refazer chegar, vale responder. O aviso nasce com o
	 * diagnóstico e espera a data; um diagnóstico novo tira o antigo do sino.
	 */
	static List<Desejado> medir(RetratoDoLider.Retrato r) {
		JornadaDoLider.DiagnosticoDaJornada d = r.jornada().diagnostico();
		if (d == null || d.concluidoEm() == null) {
			return List.of();
		}
		return List.of(new Desejado(TipoDeAviso.MEDIR, "medir:" + d.id(), "Faz 3 meses do seu diagnóstico",
				"Quando o convite para refazer chegar, responda e veja o quanto a sua curva andou.", JORNADA + "/curva", null,
				d.concluidoEm().plus(Duration.ofDays(DIAS_PARA_MEDIR_DE_NOVO))));
	}

	// ------------------------------------------------------------------ novidades do portal

	/**
	 * Os conteúdos publicados nos últimos 30 dias que a pessoa ainda não começou, só os 5 mais recentes (um
	 * catálogo novo não enche o sino). O título é o nome do conteúdo; o texto diz "Indicado para o seu
	 * diagnóstico" quando a faixa dela está entre as do conteúdo. O que já tem aviso da empresa ou da estreia
	 * lembrada não aparece duas vezes, e o que já está na Minha lista não é novidade para ela.
	 */
	static List<Desejado> novidades(RetratoDoLider.Retrato r) {
		Instant limite = r.agora().minus(Duration.ofDays(DIAS_DE_NOVIDADE));
		Set<String> jaAvisados = new HashSet<>(r.estado().lembretes());
		jaAvisados.addAll(r.estado().lista());
		r.jornada().indicacoes().forEach(i -> jaAvisados.add(i.conteudo()));
		String faixa = r.pessoa().faixa();
		return r.catalogo()
			.values()
			.stream()
			.filter(c -> c.estado() == Conteudo.Estado.PUBLICADO && c.publicadoEm() != null && !c.publicadoEm().isBefore(limite))
			.filter(c -> !jaAvisados.contains(c.id()) && !r.comecou(c.id()))
			.sorted(Comparator.comparing(ConteudoDoAviso::publicadoEm).reversed())
			.limit(NOVIDADES_NO_SINO)
			.map(c -> new Desejado(TipoDeAviso.NOVIDADE, "novidade:" + c.id(), c.nome(),
					(faixa != null && c.faixas().contains(faixa) ? INDICADO : "Novo no portal") + " · " + c.categoria(), null,
					c.id(), c.publicadoEm()))
			.toList();
	}

	/**
	 * Um módulo novo num conteúdo (o selo "Novo módulo" do painel) que a pessoa começou ou guardou na Minha
	 * lista: para quem nunca abriu, o conteúdo inteiro é que é novo. O número de módulos entra na chave.
	 */
	static List<Desejado> novosModulos(RetratoDoLider.Retrato r) {
		return r.catalogo()
			.values()
			.stream()
			.filter(c -> c.estado() == Conteudo.Estado.PUBLICADO && c.selo() == Conteudo.Selo.NOVO_MODULO && !c.modulos().isEmpty())
			.filter(c -> r.comecou(c.id()) || r.estado().lista().contains(c.id()))
			.map(c -> new Desejado(TipoDeAviso.NOVO_MODULO, "modulo:" + c.id() + ":" + c.modulos().size(), "Novo módulo em " + c.nome(),
					c.modulos().getLast().nome(), null, c.id(), null))
			.toList();
	}

	/** O que estreia em breve (o sino oferece o "Lembrar-me"). Estreou: sai do sino. */
	static List<Desejado> emBreve(RetratoDoLider.Retrato r) {
		return r.catalogo()
			.values()
			.stream()
			.filter(c -> c.estado() == Conteudo.Estado.EM_BREVE)
			.map(c -> new Desejado(TipoDeAviso.EM_BREVE, "em-breve:" + c.id(), "Em breve: " + c.nome(),
					c.estreia() == null ? "Estreia em breve." : "Estreia em " + DIA_E_MES.format(c.estreia()) + ".", null, c.id(), null))
			.toList();
	}

	// ------------------------------------------------------------------ apoio

	/** "Módulo 2 · Feedback que funciona"; sem o nome, "Módulo 2". */
	static String nomeDoModulo(ConteudoDoAviso c, int numero) {
		return c.modulos()
			.stream()
			.filter(m -> m.numero() == numero)
			.map(ModuloAvaliado::nome)
			.filter(n -> !vazio(n))
			.findFirst()
			.map(n -> "Módulo " + numero + " · " + n)
			.orElse("Módulo " + numero);
	}

	/** O tamanho de cada marco, em palavras. */
	static String nomeDoMarco(int semanas) {
		return switch (semanas) {
			case 4 -> "um mês";
			case 12 -> "um trimestre";
			case 26 -> "um semestre";
			case 52 -> "um ano";
			case 104 -> "dois anos";
			default -> semanas + " semanas";
		};
	}

	/** "45 min", "1 h", "1 h 20 min", "12 h": igual ao tempo() da Minha jornada (contas-da-jornada.ts). */
	static String tempo(int minutos) {
		int m = Math.max(0, minutos);
		if (m < 60) {
			return m + " min";
		}
		int h = m / 60;
		int resto = m % 60;
		if (h >= 10 || resto == 0) {
			return Numeros.milhar(h) + " h";
		}
		return h + " h " + resto + " min";
	}

	static boolean vazio(String texto) {
		return texto == null || texto.isBlank();
	}

}
