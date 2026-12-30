package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.IntStream;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.compartilhado.TextoEscrito;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import br.com.diagnosticolider.suporte.EquipeDoSuporte.Atendente;
import br.com.diagnosticolider.suporte.SuporteDtos.Ajustes;
import br.com.diagnosticolider.suporte.SuporteDtos.AssuntoNoPainel;
import br.com.diagnosticolider.suporte.SuporteDtos.Dia;
import br.com.diagnosticolider.suporte.SuporteDtos.DiaDiferente;
import br.com.diagnosticolider.suporte.SuporteDtos.Dica;
import br.com.diagnosticolider.suporte.SuporteDtos.Geral;
import br.com.diagnosticolider.suporte.SuporteDtos.NaEquipe;
import br.com.diagnosticolider.suporte.SuporteDtos.Periodo;
import br.com.diagnosticolider.suporte.SuporteDtos.Pronta;
import br.com.diagnosticolider.suporte.SuporteDtos.SalvarNaEquipe;
import br.com.diagnosticolider.suporte.SuporteDtos.Semana;

/**
 * Suporte, Ajustes: o horário, os prazos, os assuntos com as dicas, as respostas prontas e quem atende. Cada mudança fica no registro do
 * Suporte inteiro, com o que era e o que passou a ser.
 */
@Service
class PainelDosAjustes {

	static final Set<String> ICONES = Set.of("conta", "video", "certificado", AssuntosDoSuporte.DO_PLANO, "loja", "conversa", "celular", "aviso", "outro");

	private static final int DICAS = 3;

	private static final int ASSUNTOS = 12;

	private static final int PERIODOS = 4;

	/** Quanto de um texto que mudou fica escrito no registro. */
	private static final int TRECHO = 120;

	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private final JdbcClient banco;

	private final AjustesDoSuporte ajustes;

	private final AssuntosDoSuporte assuntos;

	private final EquipeDoSuporte equipe;

	private final RegistroDoSuporte registro;

	private final EventosDoSuporte eventos;

	private final Clock clock;

	PainelDosAjustes(JdbcClient banco, AjustesDoSuporte ajustes, AssuntosDoSuporte assuntos, EquipeDoSuporte equipe, RegistroDoSuporte registro,
			EventosDoSuporte eventos, Clock clock) {
		this.banco = banco;
		this.ajustes = ajustes;
		this.assuntos = assuntos;
		this.equipe = equipe;
		this.registro = registro;
		this.eventos = eventos;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public Ajustes ler() {
		AjustesDoSuporte.DeAgora a = ajustes.ler();
		AjustesDoSuporte.Geral g = a.geral();
		Instant agora = RegrasDoSuporte.agora(clock);
		LocalDate hoje = LocalDate.ofInstant(agora, Datas.FUSO);
		List<Dia> semana = new ArrayList<>();
		for (DayOfWeek dia : DayOfWeek.values()) {
			semana.add(new Dia(dia.getValue(), a.horario().semana().getOrDefault(dia, List.of()).stream().map(i -> new Periodo(i.abre(), i.fecha())).toList()));
		}
		return new Ajustes(
				new Geral(g.ligado(), g.aviso(), g.fechaNosFeriados(), g.lembrarEm(), g.podeEncerrarEm(), g.encerraSozinhoEm(), g.porPessoa(), g.emailAoLider(),
						g.emailAEquipe(), g.guardaDaConversa(), g.guardaDasImagens(), null),
				semana,
				a.dias()
					.stream()
					.filter(x -> !x.dia().isBefore(hoje))
					.map(x -> new DiaDiferente(x.dia(), x.abre(), x.fecha(), x.motivo(), x.semana()))
					.toList(),
				assuntos.todos(), prontas(), FrasesDoSuporte.funcionamento(a.horario(), agora), excecao(g, agora), comMaisUmaHora(a.horario(), agora).fecha(agora),
				g.alteradoEm(), g.alteradoPor());
	}

	/** Uma mudança por vez: quem salva depois parte do que o outro deixou, e o registro conta o que mudou de verdade. */
	private AjustesDoSuporte.DeAgora travar() {
		banco.sql("select id from suporte_geral where id = 1 for update").query(Integer.class).single();
		return ajustes.ler();
	}

	/** Se "Fechar por hoje" ou "Ficar mais 1 hora" ainda valem: é o que "Voltar ao horário de sempre" desfaz. */
	static String excecao(AjustesDoSuporte.Geral g, Instant agora) {
		return vale(g.fechadoAte(), agora) ? "fechado" : vale(g.abertoAte(), agora) ? "aberto" : null;
	}

	// ------------------------------------------------------------------ as escolhas gerais

	/** O que vier nulo fica como está. */
	@Transactional
	public void geral(long eu, Geral g) {
		AjustesDoSuporte.Geral antes = travar().geral();
		String aviso = g.aviso() == null ? antes.aviso() : Conferir.opcional(TextoEscrito.numaLinha(g.aviso()), "aviso", 240);
		int lembrar = numero(g.lembrarEm(), antes.lembrarEm(), 1, 120, "lembrarEm", "minutos");
		int pode = numero(g.podeEncerrarEm(), antes.podeEncerrarEm(), 1, 1440, "podeEncerrarEm", "minutos");
		int sozinho = numero(g.encerraSozinhoEm(), antes.encerraSozinhoEm(), 0, 20_160, "encerraSozinhoEm", "minutos");
		if (sozinho > 0 && sozinho < 120) {
			throw ErrosDoSuporte.invalido("Use pelo menos 2 horas: o líder é avisado 1 hora antes.", "encerraSozinhoEm");
		}
		int porPessoa = numero(g.porPessoa(), antes.porPessoa(), 1, 10, "porPessoa", "conversas");
		int conversa = numero(g.guardaDaConversa(), antes.guardaDaConversa(), 6, 120, "guardaDaConversa", "meses");
		int imagens = numero(g.guardaDasImagens(), antes.guardaDasImagens(), 1, 120, "guardaDasImagens", "meses");
		if (imagens > conversa) {
			throw ErrosDoSuporte.invalido("As imagens não podem ficar mais tempo do que a conversa.", "guardaDasImagens");
		}
		if ((conversa < antes.guardaDaConversa() || imagens < antes.guardaDasImagens()) && !Boolean.TRUE.equals(g.apagaAntes())) {
			// Também quando a tela está velha e o prazo cresceu enquanto isso: quem salva precisa ter lido que vai apagar.
			throw ErrosDoSuporte.conflito("Com um prazo menor, o que já passou dele é apagado nesta madrugada. Confirme antes de salvar.");
		}
		boolean ligado = escolha(g.ligado(), antes.ligado());
		boolean feriados = escolha(g.fechaNosFeriados(), antes.fechaNosFeriados());
		boolean emailAoLider = escolha(g.emailAoLider(), antes.emailAoLider());
		boolean emailAEquipe = escolha(g.emailAEquipe(), antes.emailAEquipe());

		List<String> mudou = new ArrayList<>();
		anotar(mudou, "o Suporte", ligado(antes.ligado()), ligado(ligado));
		if (!Objects.equals(antes.aviso(), aviso)) {
			mudou.add(aviso == null ? "tirou o recado do alto" : "recado do alto: " + aviso);
		}
		anotar(mudou, "fechar nos feriados", simNao(antes.fechaNosFeriados()), simNao(feriados));
		anotar(mudou, "lembrar o líder", minutos(antes.lembrarEm()), minutos(lembrar));
		anotar(mudou, "poder encerrar", minutos(antes.podeEncerrarEm()), minutos(pode));
		anotar(mudou, "encerrar sozinho", minutos(antes.encerraSozinhoEm()), minutos(sozinho));
		anotar(mudou, "conversas por pessoa", String.valueOf(antes.porPessoa()), String.valueOf(porPessoa));
		anotar(mudou, "e-mail ao líder", simNao(antes.emailAoLider()), simNao(emailAoLider));
		anotar(mudou, "e-mail à equipe", simNao(antes.emailAEquipe()), simNao(emailAEquipe));
		anotar(mudou, "guardar a conversa", FrasesDoSuporte.prazo(antes.guardaDaConversa()), FrasesDoSuporte.prazo(conversa));
		anotar(mudou, "guardar as imagens", FrasesDoSuporte.prazo(antes.guardaDasImagens()), FrasesDoSuporte.prazo(imagens));
		if (mudou.isEmpty()) {
			return;
		}
		banco.sql("""
				update suporte_geral set ligado = :ligado, aviso = cast(:aviso as varchar), fecha_nos_feriados = :feriados, lembrar_em = :lembrar,
				       pode_encerrar_em = :pode, encerra_sozinho_em = :sozinho, por_pessoa = :porPessoa, email_ao_lider = :aoLider, email_a_equipe = :aEquipe,
				       guarda_da_conversa = :conversa, guarda_das_imagens = :imagens where id = 1
				""")
			.param("ligado", ligado)
			.param("aviso", aviso)
			.param("feriados", feriados)
			.param("lembrar", lembrar)
			.param("pode", pode)
			.param("sozinho", sozinho)
			.param("porPessoa", porPessoa)
			.param("aoLider", emailAoLider)
			.param("aEquipe", emailAEquipe)
			.param("conversa", conversa)
			.param("imagens", imagens)
			.update();
		mudou(eu, "AJUSTE", String.join("; ", mudou));
	}

	private static int numero(Integer novo, int antes, int minimo, int maximo, String campo, String unidade) {
		if (novo == null) {
			return antes;
		}
		if (novo < minimo || novo > maximo) {
			throw ErrosDoSuporte.invalido("Use de " + Numeros.milhar(minimo) + " a " + Numeros.milhar(maximo) + " " + unidade + ".", campo);
		}
		return novo;
	}

	private static boolean escolha(Boolean nova, boolean antes) {
		return nova == null ? antes : nova;
	}

	private static void anotar(List<String> mudou, String oQue, String antes, String agora) {
		if (!antes.equals(agora)) {
			mudou.add(oQue + ": de " + antes + " para " + agora);
		}
	}

	private static String ligado(boolean sim) {
		return sim ? "ligado" : "desligado";
	}

	private static String simNao(boolean sim) {
		return sim ? "sim" : "não";
	}

	private static String minutos(int minutos) {
		return minutos == 0 ? "nunca" : ContaDaEspera.tempo(minutos * 60L);
	}

	/** Grava quem mudou, anota no registro e conta a todo mundo que está com uma tela aberta. */
	private void mudou(long eu, String tipo, String detalhe) {
		banco.sql("update suporte_geral set alterado_em = :agora, alterado_por = :quem where id = 1")
			.param("agora", BancoDoSuporte.data(RegrasDoSuporte.agora(clock)))
			.param("quem", equipe.daId(eu).map(Atendente::nomeNoPainel).orElse("Equipe"))
			.update();
		registro.anotarNoGeral(tipo, Quem.EQUIPE, eu, TextoEscrito.cortado(detalhe, 400));
		ajustes.esquecer();
		assuntos.esquecer();
		eventos.ajustes();
	}

	// ------------------------------------------------------------------ o horário

	/** Só os dias que vieram mudam: duas pessoas mexendo em dias diferentes não desfazem uma a outra. */
	@Transactional
	public void semana(long eu, Semana semana) {
		List<Dia> dias = semana.dias() == null ? List.of() : semana.dias();
		if (dias.isEmpty() || dias.stream().anyMatch(dia -> dia.dia() < 1 || dia.dia() > 7)) {
			throw ErrosDoSuporte.invalido("Escolha os dias da semana.", "semana");
		}
		String antes = escrita(travar().horario());
		for (Dia dia : dias) {
			banco.sql("delete from suporte_horario where dia = :dia").param("dia", dia.dia()).update();
			List<Periodo> periodos = dia.periodos() == null ? List.of() : conferir(dia.periodos(), "dia" + dia.dia());
			for (Periodo p : periodos) {
				banco.sql("insert into suporte_horario (dia, abre, fecha) values (:dia, :abre, :fecha)")
					.param("dia", dia.dia())
					.param("abre", p.abre())
					.param("fecha", p.fecha())
					.update();
			}
		}
		String agora = escrita(ajustes.ler().horario());
		if (!agora.equals(antes)) {
			mudou(eu, "HORARIO", agora + " (era " + antes + ")");
		}
	}

	/** "Segunda a sexta, 9h às 18h; Sábado, 9h às 12h". */
	private static String escrita(HorarioDoSuporte horario) {
		List<HorarioDoSuporte.Linha> linhas = horario.porExtenso();
		return linhas.isEmpty() ? "nenhum dia da semana" : String.join("; ", linhas.stream().map(l -> l.dias() + ", " + l.horas()).toList());
	}

	/** Em ordem, sem um período em cima do outro. */
	private static List<Periodo> conferir(List<Periodo> periodos, String campo) {
		if (periodos.size() > PERIODOS) {
			throw ErrosDoSuporte.invalido("Use até " + PERIODOS + " períodos no mesmo dia.", campo);
		}
		List<Periodo> emOrdem = periodos.stream().map(p -> periodo(p.abre(), p.fecha(), campo)).sorted(Comparator.comparing(Periodo::abre)).toList();
		for (int i = 1; i < emOrdem.size(); i++) {
			if (emOrdem.get(i).abre() < emOrdem.get(i - 1).fecha()) {
				throw ErrosDoSuporte.invalido("Um período começa antes de o outro terminar.", campo);
			}
		}
		return emOrdem;
	}

	private static Periodo periodo(Integer abre, Integer fecha, String campo) {
		if (abre == null || fecha == null || abre < 0 || abre > 1439 || fecha > 1440) {
			throw ErrosDoSuporte.invalido("Preencha a hora de abrir e a de fechar.", campo);
		}
		if (fecha <= abre) {
			throw ErrosDoSuporte.invalido("A hora de fechar precisa ser depois da de abrir.", campo);
		}
		return new Periodo(abre, fecha);
	}

	/** Um dia diferente dos outros: fechado (sem as horas), com outro horário ou, num feriado, no horário de sempre. */
	@Transactional
	public void dia(long eu, DiaDiferente d) {
		if (d.dia() == null || d.dia().isBefore(LocalDate.ofInstant(clock.instant(), Datas.FUSO))) {
			throw ErrosDoSuporte.invalido("Escolha um dia a partir de hoje.", "dia");
		}
		String motivo = Conferir.texto(TextoEscrito.numaLinha(d.motivo()), "motivo", 80, "Conte o motivo: a equipe vê.");
		boolean semana = Boolean.TRUE.equals(d.semana());
		Periodo p = semana || d.abre() == null && d.fecha() == null ? null : periodo(d.abre(), d.fecha(), "abre");
		if (travar().horario().semana().getOrDefault(d.dia().getDayOfWeek(), List.of()).isEmpty() && semana) {
			throw ErrosDoSuporte.invalido("Neste dia da semana o Suporte não abre. Escolha a hora de abrir e a de fechar.", "abre");
		}
		banco.sql("""
				insert into suporte_dia (dia, abre, fecha, motivo, semana) values (:dia, :abre, :fecha, :motivo, :semana)
				on conflict (dia) do update set abre = excluded.abre, fecha = excluded.fecha, motivo = excluded.motivo, semana = excluded.semana
				""")
			.param("dia", d.dia())
			.param("abre", p == null ? null : p.abre())
			.param("fecha", p == null ? null : p.fecha())
			.param("motivo", motivo)
			.param("semana", semana)
			.update();
		String como = semana ? "atende no horário de sempre"
				: p == null ? "fechado" : HorarioDoSuporte.hora(p.abre()) + " " + HorarioDoSuporte.asHoras(p.fecha());
		mudou(eu, "HORARIO", DIA.format(d.dia()) + ": " + como + " (" + motivo + ")");
	}

	@Transactional
	public void tirarDia(long eu, LocalDate dia) {
		travar();
		if (banco.sql("delete from suporte_dia where dia = :dia").param("dia", dia).update() > 0) {
			mudou(eu, "HORARIO", DIA.format(dia) + ": volta ao horário de sempre");
		}
	}

	/**
	 * "fechar-hoje": até a meia-noite. "ficar": mais uma hora. "normal": volta para a tabela. O que valia até agora continua escrito, só acaba
	 * aqui: a espera de quem já estava na fila conta o que aconteceu de verdade.
	 */
	@Transactional
	public void deAgora(long eu, String acao) {
		Instant agora = RegrasDoSuporte.agora(clock);
		HorarioDoSuporte h = travar().horario();
		switch (acao == null ? "" : acao) {
			case "fechar-hoje" -> {
				Instant meiaNoite = LocalDate.ofInstant(agora, Datas.FUSO).plusDays(1).atStartOfDay(Datas.FUSO).toInstant();
				porCima(vale(h.fechadoAte(), agora) ? h.fechadoDesde() : agora, meiaNoite, h.abertoDesde(), acaba(h.abertoAte(), agora));
				mudou(eu, "HORARIO", "fechou por hoje");
			}
			case "ficar" -> {
				HorarioDoSuporte com = comMaisUmaHora(h, agora);
				porCima(com.fechadoDesde(), com.fechadoAte(), com.abertoDesde(), com.abertoAte());
				Instant fecha = com.fecha(agora);
				mudou(eu, "HORARIO", (h.aberto(agora) ? "ficou mais 1 hora" : "abriu agora") + (fecha == null ? "" : ": aberto " + HorarioDoSuporte.ateAs(fecha)));
			}
			case "normal" -> {
				porCima(h.fechadoDesde(), acaba(h.fechadoAte(), agora), h.abertoDesde(), acaba(h.abertoAte(), agora));
				mudou(eu, "HORARIO", "voltou ao horário de sempre");
			}
			default -> throw ErrosDoSuporte.invalido("Escolha o que mudar no horário de agora.", "acao");
		}
	}

	/** Aberto: uma hora depois de quando fecharia. Fechado: abre agora, por uma hora (ou por mais, se a tabela abre antes de ela acabar). */
	private static HorarioDoSuporte comMaisUmaHora(HorarioDoSuporte h, Instant agora) {
		Instant fecha = Optional.ofNullable(h.fecha(agora)).orElse(agora);
		return new HorarioDoSuporte(h.ligado(), h.semana(), h.dias(), h.feriado(), h.fechadoDesde(), acaba(h.fechadoAte(), agora),
				vale(h.abertoAte(), agora) ? h.abertoDesde() : agora, fecha.plus(Duration.ofHours(1)));
	}

	private static boolean vale(Instant ate, Instant agora) {
		return ate != null && ate.isAfter(agora);
	}

	private static Instant acaba(Instant ate, Instant agora) {
		return vale(ate, agora) ? agora : ate;
	}

	private void porCima(Instant fechadoDesde, Instant fechadoAte, Instant abertoDesde, Instant abertoAte) {
		banco.sql("""
				update suporte_geral set fechado_desde = cast(:fechadoDesde as timestamptz), fechado_ate = cast(:fechadoAte as timestamptz),
					   aberto_desde = cast(:abertoDesde as timestamptz), aberto_ate = cast(:abertoAte as timestamptz) where id = 1
				""")
			.param("fechadoDesde", BancoDoSuporte.data(fechadoDesde))
			.param("fechadoAte", BancoDoSuporte.data(fechadoAte))
			.param("abertoDesde", BancoDoSuporte.data(abertoDesde))
			.param("abertoAte", BancoDoSuporte.data(abertoAte))
			.update();
	}

	// ------------------------------------------------------------------ os assuntos e as dicas

	/** id nulo: um assunto novo, que entra no fim. */
	@Transactional
	public void assunto(long eu, Long id, AssuntoNoPainel a) {
		String nome = Conferir.texto(TextoEscrito.numaLinha(a.nome()), "nome", 40, "Dê um nome ao assunto.");
		String icone = a.icone() == null ? "outro" : a.icone();
		boolean ativo = !Boolean.FALSE.equals(a.ativo());
		if (!ICONES.contains(icone)) {
			throw ErrosDoSuporte.invalido("Escolha um dos ícones.", "icone");
		}
		List<Dica> pedidas = a.dicas() == null ? List.of() : a.dicas();
		if (pedidas.size() > DICAS) {
			throw ErrosDoSuporte.invalido("Use até " + DICAS + " dicas em cada assunto.", "dicas");
		}
		List<Dica> dicas = IntStream.range(0, pedidas.size()).mapToObj(i -> conferir("dica" + i, pedidas.get(i))).toList();
		travar();
		List<AssuntoNoPainel> todos = assuntos.todos();
		if (todos.stream().anyMatch(x -> !Objects.equals(x.id(), id) && x.nome().equalsIgnoreCase(nome))) {
			throw ErrosDoSuporte.invalido("Já existe um assunto com este nome.", "nome");
		}
		AssuntoNoPainel antes = todos.stream().filter(x -> x.id().equals(id)).findFirst().orElse(null);
		List<String> mudou = antes == null ? List.of("novo, com " + (dicas.size() == 1 ? "1 dica" : dicas.size() + " dicas"))
				: oQueMudou(antes, nome, icone, ativo, dicas);
		if (mudou.isEmpty()) {
			return;
		}
		long qual;
		if (id == null) {
			if (todos.size() >= ASSUNTOS) {
				throw ErrosDoSuporte.invalido("Use até " + ASSUNTOS + " assuntos: com muitos, fica difícil escolher.", "nome");
			}
			qual = banco.sql("""
					insert into suporte_assunto (nome, icone, ordem, ativo) values (:nome, :icone, (select coalesce(max(ordem), 0) + 1 from suporte_assunto), :ativo)
					returning id
					""").param("nome", nome).param("icone", icone).param("ativo", ativo).query(Long.class).single();
		}
		else {
			qual = id;
			int gravou = banco.sql("update suporte_assunto set nome = :nome, icone = :icone, ativo = :ativo where id = :id")
				.param("nome", nome)
				.param("icone", icone)
				.param("ativo", ativo)
				.param("id", id)
				.update();
			if (gravou == 0) {
				throw ErrosDoSuporte.naoEncontrado("Este assunto não existe mais.");
			}
		}
		banco.sql("delete from suporte_dica where assunto_id = :id").param("id", qual).update();
		for (int i = 0; i < dicas.size(); i++) {
			Dica d = dicas.get(i);
			banco.sql("insert into suporte_dica (assunto_id, pergunta, resposta, link, link_texto, ordem) values (:assunto, :pergunta, :resposta, :link, :nome, :ordem)")
				.param("assunto", qual)
				.param("pergunta", d.pergunta())
				.param("resposta", d.resposta())
				.param("link", d.link())
				.param("nome", d.linkTexto())
				.param("ordem", i + 1)
				.update();
		}
		mudou(eu, "AJUSTE", "assunto " + nome + ": " + String.join("; ", mudou));
	}

	/** O que o registro conta de um assunto mudado: o que era e o que passou a ser. Vazio: nada mudou. */
	private static List<String> oQueMudou(AssuntoNoPainel antes, String nome, String icone, boolean ativo, List<Dica> dicas) {
		List<String> mudou = new ArrayList<>();
		anotar(mudou, "nome", antes.nome(), nome);
		anotar(mudou, "ícone", antes.icone(), icone);
		if (antes.ativo() != ativo) {
			mudou.add(ativo ? "voltou ao ar" : "saiu do ar");
		}
		for (Dica d : dicas) {
			Dica era = antes.dicas().stream().filter(x -> x.pergunta().equals(d.pergunta())).findFirst().orElse(null);
			if (era == null) {
				mudou.add("dica nova: " + d.pergunta());
			}
			else if (!era.resposta().equals(d.resposta())) {
				mudou.add("na dica “" + d.pergunta() + "”, a resposta era " + trecho(era.resposta()));
			}
			else if (!era.equals(d)) {
				mudou.add("na dica “" + d.pergunta() + "”, o botão " + (era.link() == null ? "é novo" : "levava a " + era.link()));
			}
		}
		antes.dicas()
			.stream()
			.filter(x -> dicas.stream().noneMatch(d -> d.pergunta().equals(x.pergunta())))
			.forEach(x -> mudou.add("tirou a dica “" + x.pergunta() + "”"));
		if (mudou.isEmpty() && !antes.dicas().equals(dicas)) {
			mudou.add("a ordem das dicas");
		}
		return mudou;
	}

	/** O começo de um texto, numa linha só, para o registro. */
	private static String trecho(String texto) {
		return texto == null ? "vazio" : "“" + Conferir.curto(texto, TRECHO) + "”";
	}

	private static Dica conferir(String campo, Dica d) {
		String pergunta = Conferir.texto(TextoEscrito.numaLinha(d.pergunta()), campo + ".pergunta", 90, "Escreva a pergunta da dica.");
		String resposta = Conferir.texto(d.resposta(), campo + ".resposta", 600, "Escreva a resposta da dica.");
		String link = Conferir.opcional(TextoEscrito.numaLinha(d.link()), campo + ".link", 200);
		String nome = Conferir.opcional(TextoEscrito.numaLinha(d.linkTexto()), campo + ".linkTexto", 40);
		if (link != null && !link.matches("/portal-lider(/[^\\s]*)?")) {
			throw ErrosDoSuporte.invalido("Use um caminho do portal, como /portal-lider/meu-perfil.", campo + ".link");
		}
		if ((link == null) != (nome == null)) {
			throw ErrosDoSuporte.invalido(link == null ? "Diga para onde o botão leva." : "Dê um nome ao botão.", campo + (link == null ? ".link" : ".linkTexto"));
		}
		return new Dica(pergunta, resposta, link, nome);
	}

	/** Os atendimentos que já usaram o assunto continuam com o nome dele. */
	@Transactional
	public void tirarAssunto(long eu, long id) {
		String nome = banco.sql("select nome from suporte_assunto where id = :id").param("id", id).query(String.class).optional().orElse(null);
		if (nome != null) {
			banco.sql("delete from suporte_assunto where id = :id").param("id", id).update();
			mudou(eu, "AJUSTE", "assunto " + nome + ": excluído");
		}
	}

	@Transactional
	public void ordenarAssuntos(long eu, List<Long> ids) {
		if (ids == null || ids.isEmpty()) {
			return;
		}
		travar();
		for (int i = 0; i < ids.size(); i++) {
			banco.sql("update suporte_assunto set ordem = :ordem where id = :id").param("ordem", i + 1).param("id", ids.get(i)).update();
		}
		mudou(eu, "AJUSTE", "a ordem dos assuntos");
	}

	// ------------------------------------------------------------------ as respostas prontas

	@Transactional(readOnly = true)
	public List<Pronta> prontas() {
		return banco.sql("select * from suporte_resposta order by lower(atalho)")
			.query((rs, n) -> new Pronta(rs.getLong("id"), rs.getString("atalho"), rs.getString("titulo"), rs.getString("texto"), rs.getInt("usos"),
					BancoDoSuporte.instante(rs, "alterada_em"), rs.getString("alterada_por")))
			.list();
	}

	/** id nulo: uma resposta nova. */
	@Transactional
	public void pronta(long eu, Long id, Pronta p) {
		String atalho = Conferir.texto(TextoEscrito.numaLinha(p.atalho()).replaceFirst("^/", ""), "atalho", 30, "Dê um atalho, como \"print\".");
		if (!atalho.matches("[\\p{L}\\p{N}_-]+")) {
			throw ErrosDoSuporte.invalido("Use só letras, números e hífen, sem espaço.", "atalho");
		}
		String titulo = Conferir.texto(TextoEscrito.numaLinha(p.titulo()), "titulo", 60, "Dê um nome à resposta.");
		String texto = Conferir.texto(p.texto(), "texto", 1500, "Escreva a resposta.");
		travar();
		Pronta antes = prontas().stream().filter(x -> x.id().equals(id)).findFirst().orElse(null);
		List<String> mudou = new ArrayList<>();
		if (antes == null) {
			mudou.add("nova");
		}
		else {
			anotar(mudou, "atalho", "/" + antes.atalho(), "/" + atalho);
			anotar(mudou, "nome", antes.titulo(), titulo);
			if (!antes.texto().equals(texto)) {
				mudou.add("o texto era " + trecho(antes.texto()));
			}
		}
		if (mudou.isEmpty()) {
			return;
		}
		String quem = equipe.daId(eu).map(Atendente::nomeNoPainel).orElse("Equipe");
		var consulta = banco.sql(id == null
				? "insert into suporte_resposta (atalho, titulo, texto, alterada_em, alterada_por) values (:atalho, :titulo, :texto, :agora, :quem)"
				: "update suporte_resposta set atalho = :atalho, titulo = :titulo, texto = :texto, alterada_em = :agora, alterada_por = :quem where id = :id");
		if (id != null) {
			consulta = consulta.param("id", id);
		}
		try {
			int gravou = consulta.param("atalho", atalho)
				.param("titulo", titulo)
				.param("texto", texto)
				.param("agora", BancoDoSuporte.data(RegrasDoSuporte.agora(clock)))
				.param("quem", quem)
				.update();
			if (gravou == 0) {
				throw ErrosDoSuporte.naoEncontrado("Esta resposta não existe mais.");
			}
		}
		catch (DuplicateKeyException e) {
			throw ErrosDoSuporte.invalido("Já existe uma resposta com este atalho.", "atalho");
		}
		mudou(eu, "AJUSTE", "resposta pronta /" + atalho + ": " + String.join("; ", mudou));
	}

	@Transactional
	public void tirarPronta(long eu, long id) {
		prontas().stream().filter(x -> x.id() == id).findFirst().ifPresent(p -> {
			banco.sql("delete from suporte_resposta where id = :id").param("id", id).update();
			mudou(eu, "AJUSTE", "resposta pronta /" + p.atalho() + ": excluída. O texto era " + trecho(p.texto()));
		});
	}

	/** Conta quantas vezes cada uma foi usada: as mais usadas aparecem primeiro na busca. */
	@Transactional
	public void usou(long id) {
		banco.sql("update suporte_resposta set usos = usos + 1 where id = :id").param("id", id).update();
	}

	// ------------------------------------------------------------------ quem atende

	@Transactional(readOnly = true)
	public List<NaEquipe> equipe() {
		return equipe.usuarios()
			.stream()
			.map(a -> new NaEquipe(a.id(), a.ativo(), a.atende(), a.nome(), a.nomeNoPainel(), RetratoDaMesa.colega(a, 0).foto(),
					a.saudacao() == null && a.desde() == null ? EquipeDoSuporte.SAUDACAO : a.saudacao(), CartoesDoSuporte.nome(a.presenca())))
			.toList();
	}

	/** Como começa o cadastro de quem ainda não atende: sem foto e com a saudação de sempre. */
	static NaEquipe modelo() {
		return new NaEquipe(0, true, false, "", "", null, EquipeDoSuporte.SAUDACAO, CartoesDoSuporte.nome(EquipeDoSuporte.Presenca.FORA));
	}

	@Transactional
	public void naEquipe(long eu, long usuario, SalvarNaEquipe s) {
		String nome = s.nome() == null ? null : Conferir.texto(TextoEscrito.numaLinha(s.nome()), "nome", 40, "Escreva o nome que o líder vê.");
		String saudacao = s.saudacao() == null ? null : Optional.ofNullable(Conferir.opcional(s.saudacao(), "saudacao", 400)).orElse("");
		Atendente antes = equipe.garantir(usuario);
		equipe.salvar(usuario, s.atende(), nome, saudacao);
		Atendente depois = equipe.daId(usuario).orElseThrow();
		List<String> mudou = new ArrayList<>();
		if (antes.atende() != depois.atende()) {
			mudou.add(depois.atende() ? "passou a atender" : "deixou de atender");
		}
		if (!antes.nome().equals(depois.nome())) {
			mudou.add("aparece como " + depois.nome() + " (era " + antes.nome() + ")");
		}
		if (!Objects.equals(antes.saudacao(), depois.saudacao())) {
			mudou.add(depois.saudacao() == null ? "ficou sem a saudação" : "saudação nova: " + trecho(depois.saudacao()));
		}
		if (!mudou.isEmpty()) {
			mudou(eu, "ATENDE", depois.nomeNoPainel() + ": " + String.join("; ", mudou));
			eventos.mesa();
		}
	}

	/** A foto nova já está na S3. Devolve a de antes (nula: não tinha, ou é a mesma), para sair de lá. */
	@Transactional
	public String trocarFoto(long eu, long usuario, String chave) {
		Atendente quem = equipe.garantir(usuario);
		if (Objects.equals(quem.foto(), chave)) {
			return null;
		}
		equipe.trocarFoto(usuario, chave);
		mudou(eu, "ATENDE", quem.nomeNoPainel() + ": " + (chave == null ? "ficou sem a foto" : quem.foto() == null ? "foto nova" : "trocou a foto"));
		eventos.mesa();
		return quem.foto();
	}

}
