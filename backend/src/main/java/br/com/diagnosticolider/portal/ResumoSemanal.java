package br.com.diagnosticolider.portal;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Stream;

import org.springframework.stereotype.Component;
import org.thymeleaf.ITemplateEngine;
import org.thymeleaf.context.Context;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.config.AppProperties;
import br.com.diagnosticolider.conteudos.CatalogoService.ConteudoDoAviso;
import br.com.diagnosticolider.conteudos.Conteudo;

/**
 * O e-mail "Sua semana": o resumo da semana que acabou, toda segunda de manhã. Um número de destaque (o
 * tempo de estudo, comparado só com o próprio passado), o que a pessoa fez, o que chegou para ela no sino
 * e um próximo passo só.
 *
 * <p>
 * Segue o que a pesquisa encontrou sobre resumos que não cansam: semana vazia não gera e-mail, semana em
 * pausa também não, nada de destacar semana perdida nem de comparar com outras pessoas, e quem não entra há
 * 1 mês passa a receber o resumo uma vez por mês, com 2 meses recebe a pergunta "Ainda quer receber?" e com 3
 * meses o resumo para sozinho até a pessoa voltar. A primeira semana e a volta da pausa têm texto próprio, e o
 * e-mail não leva nota nem pista da faixa do diagnóstico (a caixa de e-mail corporativa é da empresa).
 */
@Component
public class ResumoSemanal {

	static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	/** Sem entrar no portal há 8 semanas: o resumo pergunta se a pessoa quer continuar recebendo. */
	static final int SEMANAS_PARA_PERGUNTAR = 8;

	/** Sem entrar há 4 semanas: o resumo passa a sair uma vez por mês. */
	static final int SEMANAS_PARA_MENSAL = 4;

	/** Sem entrar há 12 semanas (e sem responder a pergunta): o resumo para até a pessoa voltar. */
	static final int SEMANAS_PARA_PAUSAR = 12;

	/** O "Continuar" do e-mail só aponta para o que a pessoa assistiu nos últimos 60 dias. */
	static final int DIAS_DO_CONTINUAR = 60;

	/** Quantas linhas no "Na sua semana" (o resto vira "e mais N na Minha jornada"). */
	static final int FEITOS = 5;

	/** O "Continuar {nome}" cabe no botão até este tamanho; maior, vira "Continuar de onde parou". */
	static final int NOME_NO_BOTAO = 32;

	private static final String[] LETRAS = { "S", "T", "Q", "Q", "S", "S", "D" };

	private static final String[] DIAS = { "segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo" };

	private static final String[] DIAS_NO_PLURAL = { "segundas", "terças", "quartas", "quintas", "sextas", "sábados",
			"domingos" };

	/** rotulo: o começo em negrito ("Concluiu", o título do aviso). link: absoluto, ou nulo. */
	public record Item(String rotulo, String texto, String link) {
	}

	/** Um dia da semana na fileira de bolinhas (a frase com os dias vem antes, para quem não enxerga as cores). */
	public record Dia(String letra, boolean estudou) {
	}

	public record Acao(String texto, String link) {
	}

	/** O que o modelo do e-mail recebe (a variável "a" do sua-semana.html). */
	public record Modelo(String assunto, String preheader, String primeiroNome, String periodo, String titulo, String subtitulo,
			String comparacao, boolean estudo, int porcentagem, String barra, List<Dia> dias, String diasTexto, String constancia,
			List<Item> feitos, List<Item> paraVoce, String maisNoSino, Acao acao, String horario, String dica, String aviso,
			boolean perguntar, String linkContinuar, String linkPausar, String linkJornada, String linkSino,
			String linkPreferencias, String linkDescadastro, String portal) {
	}

	/** O e-mail pronto. pular: por que não deve sair (nulo: sai). descadastro: o endereço do um clique. */
	record Composicao(Modelo modelo, String html, String texto, String descadastro, ResumoSemanalPortal.Motivo pular) {
	}

	private final RetratoDoLider retratos;

	private final AvisosDoPortal avisos;

	private final ResumoSemanalPortalRepository resumos;

	private final ITemplateEngine templates;

	private final AvisosProperties propriedades;

	private final String urlPublica;

	ResumoSemanal(RetratoDoLider retratos, AvisosDoPortal avisos, ResumoSemanalPortalRepository resumos, ITemplateEngine templates,
			AvisosProperties propriedades, AppProperties app) {
		this.retratos = retratos;
		this.avisos = avisos;
		this.resumos = resumos;
		this.templates = templates;
		this.propriedades = propriedades;
		this.urlPublica = app.urlPublica().replaceAll("/+$", "");
	}

	/** A prévia que a página de preferências mostra: o e-mail desta semana como ele sairia agora (nada é enviado). */
	String previa(PortalService.Pessoa pessoa) {
		return compor(pessoa, null, true).html();
	}

	/**
	 * Monta o resumo da semana que acabou. semana: a segunda do envio (nulo: a desta semana). previa: monta
	 * mesmo quando o e-mail não sairia, explicando por quê.
	 */
	Composicao compor(PortalService.Pessoa pessoa, LocalDate semana, boolean previa) {
		RetratoDoLider.Retrato r = retratos.de(pessoa);
		LocalDate hoje = r.hoje();
		LocalDate doEnvio = semana != null ? semana : hoje.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		SemanasDoLider.Ritmo ritmo = r.ritmo();
		SemanasDoLider.Semana passada = ritmo.passada().orElse(null);
		LocalDate segunda = passada != null ? passada.segunda() : doEnvio.minusWeeks(1);
		LocalDate domingo = segunda.plusDays(6);
		Instant inicio = segunda.atStartOfDay(Datas.FUSO).toInstant();
		Instant fim = domingo.plusDays(1).atStartOfDay(Datas.FUSO).toInstant();

		// O sino: o que chegou para a pessoa desde o último resumo (sem resumo antes: as últimas 2 semanas).
		Optional<ResumoSemanalPortal> ultimo = resumos.findFirstByContaIdAndSituacaoAndSemanaBeforeOrderBySemanaDesc(pessoa.contaId(),
				ResumoSemanalPortal.Situacao.ENVIADO, doEnvio);
		Instant desde = ultimo.map(ResumoSemanalPortal::getAtualizadoEm)
			.orElse(segunda.minusWeeks(1).atStartOfDay(Datas.FUSO).toInstant());
		AvisosDoPortal.ParaOResumo sino = avisos.paraOResumo(r, desde);

		String portal = urlPublica + "/portal-lider";
		String jornada = urlPublica + ProdutoresDeAvisos.JORNADA;
		String descadastro = portal + "/descadastro?t=" + sino.token();

		// O número da semana: o tempo de estudo, a meta e os dias.
		int minutos = passada == null ? 0 : passada.minutosRedondos();
		int meta = passada == null ? SemanasDoLider.META_PADRAO : passada.meta();
		boolean cumpriu = passada != null && passada.situacao() == SemanasDoLider.Situacao.NO_RITMO;
		boolean estudo = minutos > 0;
		List<Dia> dias = new ArrayList<>(7);
		List<String> comEstudo = new ArrayList<>();
		double[] porDia = SemanasDoLider.minutosPorDia(r.jornada());
		for (int d = 0; d < 7; d++) {
			long atras = ChronoUnit.DAYS.between(segunda.plusDays(d), hoje);
			boolean estudou = atras >= 0 && atras < porDia.length && Math.round(porDia[(int) atras]) > 0;
			dias.add(new Dia(LETRAS[d], estudou));
			if (estudou) {
				comEstudo.add(DIAS[d]);
			}
		}
		String diasTexto = comEstudo.isEmpty() ? null
				: comEstudo.size() == 7 ? "Você estudou todos os dias da semana."
						: "Você estudou em " + (comEstudo.size() == 1 ? "1 dia: " : comEstudo.size() + " dias: ")
								+ CertificadosDoPortal.juntar(comEstudo) + ".";
		String comparacao = estudo ? comparacao(ritmo, minutos) : null;

		// A constância (se a pessoa não escondeu a contagem) e o marco que a semana cruzou.
		boolean contagem = !r.estado().jornada().contagemOculta();
		int antes = ritmo.noRitmoAntesDaPassada();
		int ateDomingo = antes + (cumpriu ? 1 : 0);
		String constancia = null;
		Integer marco = null;
		if (contagem && ateDomingo > 0) {
			Integer proximo = SemanasDoLider.MARCOS.stream().filter(m -> m > ateDomingo).findFirst().orElse(null);
			constancia = (ateDomingo == 1 ? "1 semana" : ateDomingo + " semanas") + " no ritmo"
					+ (proximo == null ? "." : ". O próximo marco é " + proximo + " semanas.");
			marco = SemanasDoLider.MARCOS.stream().filter(m -> m > antes && m <= ateDomingo).findFirst().orElse(null);
		}

		List<Item> feitos = feitos(r, inicio, fim, marco, jornada);
		List<Item> paraVoce = new ArrayList<>();
		sino.paraVoce().forEach(a -> paraVoce.add(item(a)));
		if (sino.novidade() != null && paraVoce.size() < AvisosDoPortal.NO_RESUMO) {
			paraVoce.add(item(sino.novidade()));
		}
		int mais = sino.maisNoSino();
		String maisNoSino = mais <= 0 ? null : mais == 1 ? "E mais 1 aviso no seu sino" : "E mais " + mais + " avisos no seu sino";

		// O que faz o e-mail sair: o que a pessoa fez na semana ou algo que chegou para ela.
		boolean atividade = estudo || !feitos.isEmpty();
		boolean novidade = !sino.paraVoce().isEmpty();
		Instant ultimaVez = Stream.of(r.contaDesde(), r.ultimoAcesso(), sino.confirmadoEm())
			.filter(Objects::nonNull)
			.max(Instant::compareTo)
			.orElse(r.agora());
		long semanasSemEntrar = ChronoUnit.DAYS.between(ultimaVez, r.agora()) / 7;
		// A volta da pausa: a semana que acabou foi de pausa e hoje não é mais (o primeiro resumo depois dela).
		boolean pausadoHoje = SemanasDoLider.pausaDe(r.estado().jornada().pausas(), hoje).isPresent();
		boolean volta = !pausadoHoje && passada != null && passada.situacao() == SemanasDoLider.Situacao.PAUSA;
		// A primeira semana: o primeiro resumo de uma conta nova (sem comparação nem contagem de antes).
		boolean primeira = !volta && ultimo.isEmpty() && r.contaDesde() != null
				&& !r.contaDesde().isBefore(inicio.minus(7, ChronoUnit.DAYS));
		if (volta || primeira) {
			comparacao = null;
			constancia = null;
		}
		// Sem entrar há 1 mês: o resumo passa a sair uma vez por mês.
		boolean mensal = semanasSemEntrar >= SEMANAS_PARA_MENSAL && ultimo.isPresent()
				&& ChronoUnit.WEEKS.between(ultimo.get().getSemana(), doEnvio) < SEMANAS_PARA_MENSAL;
		ResumoSemanalPortal.Motivo pular = null;
		if (!sino.ligado()) {
			pular = ResumoSemanalPortal.Motivo.DESLIGADO;
		}
		else if (pausadoHoje) {
			pular = ResumoSemanalPortal.Motivo.PAUSA;
		}
		else if (semanasSemEntrar >= SEMANAS_PARA_PAUSAR) {
			pular = ResumoSemanalPortal.Motivo.INATIVA;
		}
		else if (mensal) {
			pular = ResumoSemanalPortal.Motivo.MENSAL;
		}
		else if (!atividade && !novidade && !volta) {
			pular = ResumoSemanalPortal.Motivo.SEM_ATIVIDADE;
		}

		String titulo;
		String subtitulo;
		String assunto;
		String recomece = "Recomece no seu ritmo: um passo curto já conta.";
		if (volta) {
			titulo = "Bom te ver de volta";
			subtitulo = contagem && antes > 0
					? "Suas " + (antes == 1 ? "1 semana" : antes + " semanas") + " no ritmo estão guardadas. " + recomece : recomece;
			assunto = "Bom te ver de volta ao Portal do Líder";
		}
		else if (primeira) {
			titulo = "Sua primeira semana no portal";
			String suaMeta = "Sua meta é de " + ProdutoresDeAvisos.tempo(meta) + " por semana";
			subtitulo = estudo && cumpriu ? "Meta cumprida logo na primeira semana."
					: estudo ? "Um bom começo. " + suaMeta + ", no seu ritmo." : suaMeta + ". Comece quando puder, no seu ritmo.";
			assunto = estudo ? "Sua primeira semana: " + ProdutoresDeAvisos.tempo(minutos) + " de estudo"
					: "Sua primeira semana no Portal do Líder";
		}
		else if (estudo) {
			titulo = ProdutoresDeAvisos.tempo(minutos) + " de estudo";
			subtitulo = cumpriu ? "Meta da semana cumprida: " + ProdutoresDeAvisos.tempo(meta) + "."
					: "Sua meta é de " + ProdutoresDeAvisos.tempo(meta) + " por semana. Esta semana começa agora, no seu ritmo.";
			assunto = "Sua semana: " + (cumpriu ? "meta cumprida, " : "") + ProdutoresDeAvisos.tempo(minutos) + " de estudo";
		}
		else if (novidade) {
			titulo = "Chegou algo para você";
			subtitulo = "Sem pressa: fica tudo guardado no portal para quando você puder.";
			// A revisão sugerida não vira assunto: o assunto aparece na caixa de entrada, que é da empresa.
			AvisosDoPortal.Aviso primeiro = sino.paraVoce().getFirst();
			assunto = TipoDeAviso.REVISAO.name().equals(primeiro.tipo()) ? "Sua semana: uma revisão sugerida para você"
					: primeiro.titulo();
		}
		else {
			titulo = "Sua semana no Portal do Líder";
			subtitulo = atividade ? null : "Quando você estudar ou chegar algo para você, o resumo mostra aqui.";
			assunto = "Sua semana no Portal do Líder";
		}
		String aviso = previa ? explicar(pular) : null;

		List<String> partes = new ArrayList<>();
		if (comparacao != null) {
			partes.add(comparacao);
		}
		else if (diasTexto != null) {
			partes.add(diasTexto);
		}
		if (!paraVoce.isEmpty()) {
			partes.add(estudo ? (paraVoce.size() == 1 ? "E 1 aviso para você." : "E " + paraVoce.size() + " avisos para você.")
					: paraVoce.getFirst().texto());
		}
		String preheader = partes.isEmpty() ? "O resumo da sua semana no Portal do Líder." : String.join(" ", partes);

		Horario horario = horario(r.estado().jornada().horario());
		Acao acao = proximoPasso(r, sino, jornada);
		int porcentagem = estudo ? Math.max(6, Math.min(100, Math.round(minutos * 100f / Math.max(1, meta)))) : 0;
		String barra = ProdutoresDeAvisos.tempo(minutos) + " de " + ProdutoresDeAvisos.tempo(meta) + (cumpriu ? ", meta cumprida" : "");

		Modelo modelo = new Modelo(assunto, preheader, primeiroNome(pessoa.nome()), periodo(segunda, domingo), titulo, subtitulo,
				comparacao, estudo, porcentagem, barra, List.copyOf(dias), diasTexto, constancia, feitos, List.copyOf(paraVoce),
				maisNoSino, acao, horario.texto(), estudo ? horario.dica() : null, aviso,
				semanasSemEntrar >= SEMANAS_PARA_PERGUNTAR, descadastro + "&continuar=1", descadastro, jornada, portal + "/avisos",
				portal + "/avisos/preferencias", descadastro, portal);
		var contexto = new Context(PT_BR);
		contexto.setVariable("a", modelo);
		String html = templates.process("email/sua-semana", contexto);
		return new Composicao(modelo, html, texto(modelo), urlPublica + "/api/public/avisos/descadastro?t=" + sino.token(), pular);
	}

	// ------------------------------------------------------------------ partes

	/** A comparação só com o próprio passado, e só quando é boa notícia (a semana fraca não ganha destaque). */
	static String comparacao(SemanasDoLider.Ritmo ritmo, int minutos) {
		List<SemanasDoLider.Semana> semanas = ritmo.semanas();
		List<SemanasDoLider.Semana> antes = semanas.subList(0, Math.max(0, semanas.size() - 2));
		if (antes.isEmpty()) {
			return null;
		}
		int anterior = antes.getLast().minutosRedondos();
		int melhor = antes.stream().mapToInt(SemanasDoLider.Semana::minutosRedondos).max().orElse(0);
		long comEstudo = antes.stream().filter(s -> s.minutosRedondos() > 0).count();
		if (comEstudo >= 2 && minutos > melhor) {
			return "Sua melhor semana até aqui.";
		}
		if (anterior > 0 && minutos > anterior) {
			return "São " + ProdutoresDeAvisos.tempo(minutos - anterior) + " a mais que na semana anterior.";
		}
		if (antes.size() >= 4) {
			double media = antes.subList(antes.size() - 4, antes.size())
				.stream()
				.mapToInt(SemanasDoLider.Semana::minutosRedondos)
				.average()
				.orElse(0);
			if (media > 0 && minutos > Math.round(media)) {
				return "Acima da sua média das últimas 4 semanas.";
			}
		}
		return null;
	}

	/** O que a pessoa fez na semana: o marco, os certificados abertos, o que concluiu e as avaliações. */
	private static List<Item> feitos(RetratoDoLider.Retrato r, Instant inicio, Instant fim, Integer marco, String jornada) {
		List<Item> feitos = new ArrayList<>();
		if (marco != null) {
			feitos.add(new Item("Marco", marco + " semanas no ritmo: " + ProdutoresDeAvisos.nomeDoMarco(marco) + " de constância.",
					null));
		}
		for (CertificadosDoPortal.Certificado c : r.certificados()) {
			if (c.codigo() != null && dentro(c.concluidoEm(), inicio, fim)) {
				feitos.add(new Item("Certificado", c.nome(), null));
			}
		}
		r.estado().progresso().forEach((slug, p) -> {
			Long ms = p.concluidoEm() != null ? p.concluidoEm() : p.quando();
			ConteudoDoAviso c = r.catalogo().get(slug);
			if (Boolean.TRUE.equals(p.concluido()) && ms != null && c != null && dentro(Instant.ofEpochMilli(ms), inicio, fim)
					&& feitos.stream().noneMatch(f -> "Certificado".equals(f.rotulo()) && f.texto().equals(c.nome()))) {
				feitos.add(new Item("Concluiu", c.nome(), null));
			}
		});
		Map<String, JornadaDoLider.Nota> melhores = new LinkedHashMap<>();
		for (JornadaDoLider.Nota n : r.jornada().notas()) {
			if (n.total() > 0 && dentro(n.em(), inicio, fim)) {
				melhores.merge(n.conteudo() + ":" + n.modulo(), n,
						(a, b) -> (long) b.acertos() * a.total() > (long) a.acertos() * b.total() ? b : a);
			}
		}
		for (JornadaDoLider.Nota n : melhores.values()) {
			ConteudoDoAviso c = r.catalogo().get(n.conteudo());
			if (c != null) {
				// Sem a nota: ela fica no portal (a caixa de e-mail corporativa é administrada pela empresa).
				feitos.add(new Item("Avaliação", c.nome() + " · " + ProdutoresDeAvisos.nomeDoModulo(c, n.modulo()), null));
			}
		}
		if (feitos.size() > FEITOS) {
			int resto = feitos.size() - (FEITOS - 1);
			List<Item> cortados = new ArrayList<>(feitos.subList(0, FEITOS - 1));
			cortados.add(new Item("E mais " + resto, "na sua Minha jornada.", jornada));
			return List.copyOf(cortados);
		}
		return List.copyOf(feitos);
	}

	/**
	 * Um aviso do sino no e-mail: o título leva ao lugar certo no portal. A caixa de e-mail corporativa é
	 * administrada pela empresa: o e-mail não leva nota, questões erradas nem pista da faixa do diagnóstico (o
	 * "Indicado para o seu diagnóstico" fica só no portal).
	 */
	private Item item(AvisosDoPortal.Aviso a) {
		String link = a.link() != null ? urlPublica + a.link()
				: a.conteudo() != null ? urlPublica + "/portal-lider?t=" + a.conteudo() : urlPublica + "/portal-lider/avisos";
		return switch (TipoDeAviso.valueOf(a.tipo())) {
			case NOVIDADE -> new Item("Novo no portal", a.titulo(), link);
			case REVISAO -> new Item(a.titulo(), "Uma revisão rápida, uns dias depois da avaliação, ajuda a fixar o que você estudou.",
					link);
			default -> new Item(a.titulo(), a.texto(), link);
		};
	}

	/**
	 * Um próximo passo só: o certificado pronto, continuar o que estava assistindo, o que chegou, a revisão,
	 * a curva; sem nada disso, a Minha jornada.
	 */
	private Acao proximoPasso(RetratoDoLider.Retrato r, AvisosDoPortal.ParaOResumo sino, String jornada) {
		for (AvisosDoPortal.Aviso a : sino.paraVoce()) {
			if (TipoDeAviso.CERTIFICADO.name().equals(a.tipo())) {
				return new Acao("Baixar seu certificado", item(a).link());
			}
		}
		long limite = r.agora().minus(java.time.Duration.ofDays(DIAS_DO_CONTINUAR)).toEpochMilli();
		String parado = null;
		long quando = Long.MIN_VALUE;
		for (var e : r.estado().progresso().entrySet()) {
			AtividadeNoPortal.Progresso p = e.getValue();
			ConteudoDoAviso c = r.catalogo().get(e.getKey());
			if (!Boolean.TRUE.equals(p.concluido()) && p.quando() != null && p.quando() >= limite && p.quando() > quando && c != null
					&& c.estado() == Conteudo.Estado.PUBLICADO) {
				parado = e.getKey();
				quando = p.quando();
			}
		}
		if (parado != null) {
			String nome = r.catalogo().get(parado).nome();
			return new Acao(nome.length() <= NOME_NO_BOTAO ? "Continuar " + nome : "Continuar de onde parou",
					urlPublica + "/portal-lider/assistir/" + parado);
		}
		List<AvisosDoPortal.Aviso> todos = new ArrayList<>(sino.paraVoce());
		if (sino.novidade() != null) {
			todos.add(sino.novidade());
		}
		for (AvisosDoPortal.Aviso a : todos) {
			String texto = switch (TipoDeAviso.valueOf(a.tipo())) {
				case INDICACAO -> "Ver o conteúdo indicado";
				case NOVIDADE -> "Ver o conteúdo novo";
				case ESTREIA -> "Assistir à estreia";
				case REVISAO -> "Rever o módulo";
				case MEDIR -> "Ver a sua curva";
				default -> null;
			};
			if (texto != null) {
				return new Acao(texto, item(a).link());
			}
		}
		return new Acao("Abrir a Minha jornada", jornada);
	}

	record Horario(String texto, String dica) {
	}

	/**
	 * O horário que a pessoa combinou com ela mesma (a intenção de implementação: "terças e quintas, às
	 * 7h30"). Sem horário, uma dica para escolher um.
	 */
	static Horario horario(AtividadeNoPortal.Horario h) {
		if (h == null || h.dias() == null || h.dias().isEmpty() || h.hora() == null || h.hora().isBlank()) {
			return new Horario(null, "Quem escolhe um horário fixo para estudar mantém o ritmo com mais facilidade.");
		}
		List<Integer> dias = h.dias().stream().filter(d -> d != null && d >= 0 && d <= 6).distinct().sorted().toList();
		if (dias.isEmpty()) {
			return new Horario(null, null);
		}
		String quais = dias.size() == 7 ? "todos os dias"
				: dias.equals(List.of(0, 1, 2, 3, 4)) ? "de segunda a sexta"
						: CertificadosDoPortal.juntar(dias.stream().map(d -> DIAS_NO_PLURAL[d]).toList());
		String duracao = h.minutos() != null && h.minutos() > 0 ? ", por " + ProdutoresDeAvisos.tempo(h.minutos()) : "";
		return new Horario("Seu horário de estudo: " + quais + ", às " + hora(h.hora()) + duracao + ".", null);
	}

	/** "07:30" vira "7h30"; "07:00", "7h". */
	static String hora(String hhmm) {
		String[] partes = hhmm.strip().split(":");
		try {
			int h = Integer.parseInt(partes[0]);
			int m = partes.length > 1 ? Integer.parseInt(partes[1]) : 0;
			return m == 0 ? h + "h" : h + "h" + "%02d".formatted(m);
		}
		catch (NumberFormatException e) {
			return hhmm.strip();
		}
	}

	/** "1 a 7 de dezembro"; virando o mês, "27 de outubro a 2 de novembro"; virando o ano, com os anos. */
	static String periodo(LocalDate segunda, LocalDate domingo) {
		if (segunda.getMonth() == domingo.getMonth()) {
			return segunda.getDayOfMonth() + " a " + domingo.getDayOfMonth() + " de " + mes(domingo);
		}
		String fimDoAno = segunda.getYear() == domingo.getYear() ? "" : " de " + segunda.getYear();
		return segunda.getDayOfMonth() + " de " + mes(segunda) + fimDoAno + " a " + domingo.getDayOfMonth() + " de " + mes(domingo)
				+ (fimDoAno.isEmpty() ? "" : " de " + domingo.getYear());
	}

	private static String mes(LocalDate dia) {
		return dia.getMonth().getDisplayName(java.time.format.TextStyle.FULL, PT_BR).toLowerCase(PT_BR);
	}

	/** Na prévia, por que o e-mail desta semana não sairia (ou sairia). */
	private static String explicar(ResumoSemanalPortal.Motivo pular) {
		if (pular == null) {
			return null;
		}
		return switch (pular) {
			case DESLIGADO -> "O resumo está desligado: este e-mail não sai. É assim que ele ficaria.";
			case PAUSA -> "Você está numa pausa da Minha jornada: o resumo não sai até a pausa acabar.";
			case INATIVA -> "Como você não entra no portal há mais de 3 meses, o resumo está pausado. Ele volta sozinho quando você entrar.";
			case MENSAL -> "Como você não entra no portal há mais de 1 mês, o resumo passou a sair uma vez por mês. Ele volta a ser semanal quando você entrar.";
			case SEM_ATIVIDADE -> "Nesta semana não houve estudo nem novidades para você, então o resumo não sairia. Semanas assim não geram e-mail.";
			default -> null;
		};
	}

	private static String primeiroNome(String nome) {
		if (nome == null || nome.isBlank()) {
			return "";
		}
		return nome.strip().split("\\s+")[0];
	}

	private static boolean dentro(Instant quando, Instant inicio, Instant fim) {
		return quando != null && !quando.isBefore(inicio) && quando.isBefore(fim);
	}

	/** A versão em texto puro (para quem lê sem HTML e para os filtros de spam, que preferem as duas). */
	static String texto(Modelo a) {
		StringBuilder t = new StringBuilder();
		if (!a.primeiroNome().isEmpty()) {
			t.append("Olá, ").append(a.primeiroNome()).append(".\n\n");
		}
		t.append("SUA SEMANA · ").append(a.periodo().toUpperCase(PT_BR)).append("\n\n");
		t.append(a.titulo()).append('\n');
		linha(t, a.subtitulo());
		linha(t, a.comparacao());
		linha(t, a.diasTexto());
		linha(t, a.constancia());
		if (!a.feitos().isEmpty()) {
			t.append("\nNA SUA SEMANA\n");
			a.feitos().forEach(f -> t.append("- ").append(f.rotulo()).append(": ").append(f.texto()).append('\n'));
		}
		if (!a.paraVoce().isEmpty()) {
			t.append("\nPARA VOCÊ\n");
			a.paraVoce().forEach(f -> {
				t.append("- ").append(f.rotulo());
				if (f.texto() != null && !f.texto().isBlank()) {
					t.append(": ").append(f.texto());
				}
				t.append("\n  ").append(f.link()).append('\n');
			});
			if (a.maisNoSino() != null) {
				t.append(a.maisNoSino()).append(": ").append(a.linkSino()).append('\n');
			}
		}
		t.append('\n').append(a.acao().texto()).append(": ").append(a.acao().link()).append('\n');
		linha(t, a.horario());
		if (a.dica() != null) {
			t.append('\n').append(a.dica()).append(" Escolha o seu: ").append(a.linkJornada()).append('\n');
		}
		if (a.perguntar()) {
			t.append("\nFaz um tempo que você não entra no portal. Quer continuar recebendo este resumo?\n");
			t.append("Sim, quero continuar: ").append(a.linkContinuar()).append('\n');
			t.append("Prefiro pausar: ").append(a.linkPausar()).append('\n');
		}
		t.append("\n--\nEste resumo é só seu. Sua empresa acompanha o uso do portal (conteúdos, tempo de estudo e notas), ")
			.append("mas não vê a sua meta, as suas pausas nem os seus avisos.\n");
		t.append("Mudar avisos e e-mails: ").append(a.linkPreferencias()).append('\n');
		t.append("Parar de receber este resumo: ").append(a.linkDescadastro()).append('\n');
		return t.toString();
	}

	private static void linha(StringBuilder t, String texto) {
		if (texto != null && !texto.isBlank()) {
			t.append(texto).append('\n');
		}
	}

}
