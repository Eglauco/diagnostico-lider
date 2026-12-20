package br.com.diagnosticolider.convite;

import java.text.Collator;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.notificacao.EmailEnviado;
import br.com.diagnosticolider.notificacao.EmailEnviadoRepository;
import br.com.diagnosticolider.campanha.CodigoCampanha;
import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.compartilhado.Numeros;
import br.com.diagnosticolider.convite.RelatorioParticipacao.Bloco;
import br.com.diagnosticolider.convite.RelatorioParticipacao.Grupo;
import br.com.diagnosticolider.convite.RelatorioParticipacao.Lider;
import br.com.diagnosticolider.convite.RelatorioParticipacao.Linha;
import br.com.diagnosticolider.convite.RelatorioParticipacao.Pagina;
import br.com.diagnosticolider.convite.RelatorioParticipacao.Parte;
import br.com.diagnosticolider.convite.RelatorioParticipacao.Placar;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.empresa.LogomarcaService;
import br.com.diagnosticolider.empresa.MarcaEmpresa;
import br.com.diagnosticolider.relatorio.RelatorioPdfService;

/**
 * Relatório de participação (PDF e Excel) para mandar à empresa: quem falta responder, com o
 * link pessoal de cada um, e quem já respondeu. Os inativos ficam de fora, como nos cálculos.
 */
@Service
public class ParticipacaoService {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private static final DateTimeFormatter DATA_HORA = DateTimeFormatter
		.ofPattern("d 'de' MMMM 'de' yyyy, 'às' H'h'mm", PT_BR);

	private static final DateTimeFormatter DATA_ARQUIVO = DateTimeFormatter.ISO_LOCAL_DATE;

	// Paginação do PDF, em milímetros: cada peça tem altura fixa no template (participacao.html).
	static final double ALTURA_PRIMEIRA = 162;

	static final double ALTURA_PAGINA = 244;

	static final double ALTURA_GRUPO = 19;

	static final double ALTURA_LINHA = 12.5;

	private final ConviteRepository convites;

	private final EmpresaRepository empresas;

	private final ConviteService conviteService;

	private final LogomarcaService logomarcas;

	private final RelatorioPdfService pdf;

	private final PlanilhaParticipacao planilha;

	private final Clock clock;

	private final EventoConviteRepository eventos;

	private final EmailEnviadoRepository emailsEnviados;

	private final BloqueioDeEnvio bloqueios;

	private final LideresSemEmpresa semEmpresa;

	ParticipacaoService(ConviteRepository convites, EmpresaRepository empresas, ConviteService conviteService,
			LogomarcaService logomarcas, RelatorioPdfService pdf, PlanilhaParticipacao planilha, Clock clock,
			EventoConviteRepository eventos, EmailEnviadoRepository emailsEnviados, BloqueioDeEnvio bloqueios,
			LideresSemEmpresa semEmpresa) {
		this.semEmpresa = semEmpresa;
		this.bloqueios = bloqueios;
		this.eventos = eventos;
		this.emailsEnviados = emailsEnviados;
		this.convites = convites;
		this.empresas = empresas;
		this.conviteService = conviteService;
		this.logomarcas = logomarcas;
		this.pdf = pdf;
		this.planilha = planilha;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public Arquivo pdf(Long empresaId) {
		RelatorioParticipacao r = montar(empresaId);
		return new Arquivo(r.nomeArquivo() + ".pdf", pdf.gerar("relatorio/participacao", r));
	}

	@Transactional(readOnly = true)
	public String html(Long empresaId) {
		return pdf.html("relatorio/participacao", montar(empresaId));
	}

	@Transactional(readOnly = true)
	public Arquivo planilha(Long empresaId) {
		Empresa empresa = empresa(empresaId);
		Instant agora = clock.instant();
		List<Convite> todos = convites.daEmpresa(empresaId);
		int inativos = (int) todos.stream().filter(Convite::inativo).count();
		List<Lider> lideres = lideres(todos);
		byte[] conteudo = planilha.gerar(empresa.getNome(), atualizadoEm(agora), prazo(empresa, agora), lideres,
				inativos, auditoria(empresaId));
		return new Arquivo(nomeArquivo(empresa, agora) + ".xlsx", conteudo);
	}

	public record Arquivo(String nome, byte[] conteudo) {
	}

	/**
	 * Os números do relatório para o corpo do e-mail ao gestor. total: líderes ativos.
	 * convidados: quantos já receberam o convite (a avaliação "começou" quando passa de zero).
	 * pendentes: quem falta, na ordem do relatório (mais perto de terminar primeiro).
	 */
	public record ResumoParticipacao(int total, int responderam, int andamento, int naoAbriram, int convidados,
			List<Pendente> pendentes, List<Devolvido> devolvidos) {

		public boolean todosResponderam() {
			return total > 0 && responderam == total;
		}

		public int faltam() {
			return total - responderam;
		}

		public int percentual() {
			return pct(responderam, total);
		}

	}

	public record Pendente(String nome, String cargo, String situacao) {
	}

	/** O e-mail do líder voltou ou foi para o spam: o RH precisa conferir o endereço. */
	public record Devolvido(String nome, String email, String motivo) {
	}

	@Transactional(readOnly = true)
	public ResumoParticipacao resumo(Long empresaId) {
		List<Convite> todos = convites.daEmpresa(empresaId);
		List<Lider> lideres = lideres(todos);
		Map<SituacaoParticipacao, Long> conta = lideres.stream()
			.collect(Collectors.groupingBy(Lider::situacao, Collectors.counting()));
		int convidados = (int) todos.stream().filter(c -> !c.inativo() && c.getEnviadoEm() != null).count();
		List<Pendente> pendentes = lideres.stream()
			.filter(l -> l.situacao().pendente())
			.map(l -> new Pendente(l.nome(), l.cargo(), l.situacao().rotulo()))
			.toList();
		Map<Long, EventoConvite> problemas = conviteService.problemasDeEntrega(todos);
		List<Devolvido> devolvidos = todos.stream().filter(c -> {
			EventoConvite p = problemas.get(c.getId());
			return p != null && p.getTipo() != TipoEvento.FALHA_ENVIO && !c.inativo()
					&& c.status() != StatusConvite.CONCLUIDO
					&& (c.getEnviadoEm() == null || p.getQuando().isAfter(c.getEnviadoEm()));
		}).map(c -> new Devolvido(c.getNome(), c.getEmail(), motivo(problemas.get(c.getId()).getDetalhe()))).toList();
		return new ResumoParticipacao(lideres.size(), conta.getOrDefault(SituacaoParticipacao.RESPONDEU, 0L).intValue(),
				conta.getOrDefault(SituacaoParticipacao.COMECOU, 0L).intValue()
						+ conta.getOrDefault(SituacaoParticipacao.ABRIU, 0L).intValue(),
				conta.getOrDefault(SituacaoParticipacao.NAO_ABRIU, 0L).intValue(), convidados, pendentes, devolvidos);
	}

	/**
	 * Quem respondeu, para a ficha do líder no painel (aba Desenvolvimento): o id é o mesmo da
	 * participação ao vivo, e o e-mail é o de quem respondeu (o que vale no Portal do Líder; o do
	 * convite pode ser outro).
	 */
	/**
	 * Um líder que respondeu: o id (o do convite; nos sem empresa, o número dele), o e-mail e o diagnóstico que vale.
	 * empresaId e empresa: de onde veio (nulas: sem empresa); vêm só na lista de todos ({@link #responderam} com nulo).
	 */
	public record Respondeu(Long id, String email, br.com.diagnosticolider.diagnostico.Diagnostico diagnostico, Long empresaId,
			String empresa) {

		public Respondeu(Long id, String email, br.com.diagnosticolider.diagnostico.Diagnostico diagnostico) {
			this(id, email, diagnostico, null, null);
		}

		/** O grupo do líder nas contas que pedem uma empresa: a empresa ou, sem empresa, {@link LideresSemEmpresa#GRUPO}. */
		public long grupo() {
			return empresaId == null ? LideresSemEmpresa.GRUPO : empresaId;
		}

	}

	/**
	 * Na lista de todos os líderes, o id de um líder sem empresa é o número dele com o sinal trocado (-12): os ids dos
	 * convites são positivos, e os dois nunca se confundem.
	 */
	public static long idNaListaDeTodos(long numeroSemEmpresa) {
		return -numeroSemEmpresa;
	}

	/**
	 * Quem respondeu o diagnóstico da empresa, pelo convite. Com {@link LideresSemEmpresa#GRUPO} (0), os líderes sem
	 * empresa, cada um com o número dele no lugar do id do convite. Com nulo, todos os líderes (o Desenvolvimento do
	 * painel): os das empresas e os sem empresa, um por e-mail, cada um com a empresa de onde veio.
	 */
	@Transactional(readOnly = true)
	public List<Respondeu> responderam(Long empresaId) {
		if (empresaId == null) {
			return deTodos();
		}
		if (empresaId == LideresSemEmpresa.GRUPO) {
			return semEmpresa.responderam();
		}
		return convites.daEmpresa(empresaId).stream()
			.filter(c -> c.status() == StatusConvite.CONCLUIDO)
			.map(c -> new Respondeu(c.getId(), c.getDiagnostico().getRespondente().getEmail(), c.getDiagnostico()))
			.toList();
	}

	/**
	 * Todos os líderes que responderam, um por e-mail: vale o diagnóstico mais recente, como na empresa que aparece ao
	 * lado do nome no ranking e na comunidade (quem respondeu por duas empresas fica com a última; quem depois respondeu
	 * pelo link geral fica sem empresa). Os das empresas têm o id do convite; os sem empresa, o número com o sinal trocado.
	 * Quem é da equipe do painel fica de fora, como nos sem empresa.
	 */
	private List<Respondeu> deTodos() {
		Map<String, Respondeu> porEmail = new HashMap<>();
		for (Convite c : convites.respondidosDeTodasAsEmpresas()) {
			if (c.status() != StatusConvite.CONCLUIDO) {
				continue;
			}
			var d = c.getDiagnostico();
			Empresa e = c.getCampanha().getEmpresa();
			maisRecente(porEmail, new Respondeu(c.getId(), d.getRespondente().getEmail(), d, e.getId(), e.getNome()));
		}
		for (Respondeu r : semEmpresa.responderam()) {
			maisRecente(porEmail, new Respondeu(idNaListaDeTodos(r.id()), r.email(), r.diagnostico()));
		}
		Set<String> daEquipe = semEmpresa.daEquipe(porEmail.keySet());
		return porEmail.entrySet().stream()
			.filter(e -> !daEquipe.contains(e.getKey()))
			.map(Map.Entry::getValue)
			.sorted(Comparator.comparing((Respondeu r) -> r.diagnostico().getConcluidoEm(), Comparator.nullsLast(Comparator.reverseOrder()))
				.thenComparing(Respondeu::id))
			.toList();
	}

	private static void maisRecente(Map<String, Respondeu> porEmail, Respondeu r) {
		if (r.email() == null) {
			return;
		}
		porEmail.merge(r.email().strip().toLowerCase(Locale.ROOT), r, (velho, novo) -> depois(novo, velho) ? novo : velho);
	}

	private static boolean depois(Respondeu a, Respondeu b) {
		Instant x = a.diagnostico().getConcluidoEm();
		Instant y = b.diagnostico().getConcluidoEm();
		return x != null && (y == null || x.isAfter(y));
	}

	/**
	 * A participação de todos os líderes que responderam (o Desenvolvimento do painel): os das empresas como na
	 * participação de cada uma (o cargo do cadastro), os sem empresa com o cargo e a empresa que digitaram, todos no
	 * grupo "Já responderam" e cada um com a empresa de onde veio. Os ids são os de {@link #responderam} com nulo.
	 */
	@Transactional(readOnly = true)
	public ParticipacaoAoVivo aoVivoDeTodos() {
		List<Respondeu> todos = deTodos();
		Map<Long, Respondeu> porId = new HashMap<>();
		todos.forEach(r -> porId.put(r.id(), r));
		List<ParticipacaoAoVivo.Lider> lideres = new ArrayList<>();
		todos.stream().map(Respondeu::empresaId).filter(Objects::nonNull).distinct().forEach(empresaId -> aoVivo(empresaId).grupos()
			.stream()
			.flatMap(g -> g.lideres().stream())
			.filter(l -> SituacaoParticipacao.RESPONDEU.name().equals(l.situacao()) && porId.containsKey(l.id()))
			.forEach(l -> lideres.add(l.naListaDeTodos(l.id(), empresaId, porId.get(l.id()).empresa()))));
		for (ParticipacaoAoVivo.Lider l : semEmpresa.aoVivo().grupos().stream().flatMap(g -> g.lideres().stream()).toList()) {
			long id = idNaListaDeTodos(l.id());
			if (porId.containsKey(id)) {
				lideres.add(l.naListaDeTodos(id, null, null));
			}
		}
		lideres.sort(Comparator.comparing(ParticipacaoAoVivo.Lider::respondeuEm, Comparator.nullsLast(Comparator.reverseOrder()))
			.thenComparing(ParticipacaoAoVivo.Lider::id));
		SituacaoParticipacao s = SituacaoParticipacao.RESPONDEU;
		List<ParticipacaoAoVivo.Grupo> grupos = lideres.isEmpty() ? List.of()
				: List.of(new ParticipacaoAoVivo.Grupo(s.name(), s.titulo(), s.dica(), List.copyOf(lideres)));
		Instant inicioDoDia = LocalDate.ofInstant(clock.instant(), Datas.FUSO).atStartOfDay(Datas.FUSO).toInstant();
		List<Instant> respostas = lideres.stream().map(ParticipacaoAoVivo.Lider::respondeuEm).filter(Objects::nonNull).toList();
		return new ParticipacaoAoVivo(lideres.size(), lideres.size(), 0, 0, 0, 0,
				(int) respostas.stream().filter(r -> !r.isBefore(inicioDoDia)).count(),
				respostas.stream().max(Comparator.naturalOrder()).orElse(null), 0, grupos);
	}

	/** A média de cada dimensão nos diagnósticos que valem de todos os líderes (aponta o ponto mais frágil). */
	@Transactional(readOnly = true)
	public List<LideresSemEmpresa.MediaDaDimensao> dimensoesDeTodos() {
		return LideresSemEmpresa.mediasDe(deTodos());
	}

	/** A participação para a tela do RH: os grupos do PDF, com as datas de verdade. */
	@Transactional(readOnly = true)
	public ParticipacaoAoVivo aoVivo(Long empresaId) {
		Instant agora = clock.instant();
		List<Convite> todos = convites.daEmpresa(empresaId);
		int inativos = (int) todos.stream().filter(Convite::inativo).count();
		var bloqueados = bloqueios.de(todos);
		Collator alfabetica = Collator.getInstance(PT_BR);
		alfabetica.setStrength(Collator.PRIMARY);
		Map<String, br.com.diagnosticolider.diagnostico.Diagnostico> tentativas = conviteService.novasTentativas(empresaId);
		List<ParticipacaoAoVivo.Lider> lideres = new ArrayList<>();
		for (Convite c : todos) {
			Lider l = lider(c, bloqueados.get(c.getId()));
			if (l == null) {
				continue;
			}
			var d = c.getDiagnostico();
			boolean comecou = d != null && l.situacao() == SituacaoParticipacao.COMECOU;
			var nova = ConviteService.novaTentativa(c, tentativas);
			lideres.add(new ParticipacaoAoVivo.Lider(c.getId(), l.nome(), l.cargo(), l.email(), l.whatsapp(),
					l.situacao().name(), l.enviadoEm(), l.envios(), l.primeiroAcessoEm(), l.ultimoAcessoEm(), l.acessos(),
					l.respondeuEm(),
					nova != null ? Integer.valueOf(nova.respondidas()) : comecou ? Integer.valueOf(d.perguntasRespondidas()) : null,
					nova != null ? Integer.valueOf(nova.perguntas()) : comecou ? Integer.valueOf(d.getVersao().getPerguntas().size()) : null,
					l.link(), l.alerta(), l.origem().name(), nova != null, null, null, null));
		}
		// Quem falta: em ordem alfabética. Quem respondeu: o mais recente primeiro.
		Map<String, List<ParticipacaoAoVivo.Lider>> porSituacao = lideres.stream()
			.collect(Collectors.groupingBy(ParticipacaoAoVivo.Lider::situacao));
		List<ParticipacaoAoVivo.Grupo> grupos = new ArrayList<>();
		for (SituacaoParticipacao s : SituacaoParticipacao.values()) {
			List<ParticipacaoAoVivo.Lider> doGrupo = new ArrayList<>(porSituacao.getOrDefault(s.name(), List.of()));
			if (doGrupo.isEmpty()) {
				continue;
			}
			doGrupo.sort(s == SituacaoParticipacao.RESPONDEU
					? Comparator.comparing(ParticipacaoAoVivo.Lider::respondeuEm, Comparator.nullsLast(Comparator.reverseOrder()))
					: Comparator.comparing(ParticipacaoAoVivo.Lider::nome, alfabetica));
			grupos.add(new ParticipacaoAoVivo.Grupo(s.name(), s.titulo(), s.dica(), List.copyOf(doGrupo)));
		}
		Instant inicioDoDia = LocalDate.ofInstant(agora, Datas.FUSO).atStartOfDay(Datas.FUSO).toInstant();
		List<Instant> respostas = lideres.stream().map(ParticipacaoAoVivo.Lider::respondeuEm).filter(Objects::nonNull).toList();
		int conta = (int) lideres.stream().filter(l -> l.situacao().equals(SituacaoParticipacao.RESPONDEU.name())).count();
		return new ParticipacaoAoVivo(lideres.size(), conta, quantos(porSituacao, SituacaoParticipacao.COMECOU),
				quantos(porSituacao, SituacaoParticipacao.ABRIU), quantos(porSituacao, SituacaoParticipacao.NAO_ABRIU),
				(int) lideres.stream().filter(l -> OrigemLider.LINK.name().equals(l.origem())).count(), (int) respostas.stream().filter(r -> !r.isBefore(inicioDoDia)).count(),
				respostas.stream().max(Comparator.naturalOrder()).orElse(null), inativos, grupos);
	}

	private static int quantos(Map<String, List<ParticipacaoAoVivo.Lider>> porSituacao, SituacaoParticipacao s) {
		return porSituacao.getOrDefault(s.name(), List.of()).size();
	}

	/** "O convite não chegou. O endereço não existe…" vira "O endereço não existe…". */
	private static String motivo(String detalhe) {
		if (detalhe == null) {
			return "O e-mail não chegou.";
		}
		int ponto = detalhe.indexOf(". ");
		return ponto < 0 ? detalhe : detalhe.substring(ponto + 2);
	}

	/** A linha do tempo de todos os líderes da empresa, com a entrega de cada e-mail. */
	private List<PlanilhaParticipacao.LinhaAuditoria> auditoria(Long empresaId) {
		List<EventoConvite> lista = eventos.daEmpresa(empresaId);
		Map<Long, EmailEnviado> emails = new HashMap<>();
		emailsEnviados.findAllById(lista.stream().map(EventoConvite::getEmailId).filter(Objects::nonNull).toList())
			.forEach(e -> emails.put(e.getId(), e));
		return lista.stream().map(e -> {
			Convite c = e.getConvite();
			EmailEnviado email = e.getEmailId() == null ? null : emails.get(e.getEmailId());
			return new PlanilhaParticipacao.LinhaAuditoria(c.getNome(), c.getEmail(), e.getQuando(), e.getTipo().rotulo(),
					e.getDetalhe(), e.getAutor(), email == null ? null : entrega(email));
		}).toList();
	}

	private static String entrega(EmailEnviado email) {
		return switch (email.getSituacao()) {
			case ENVIADO -> "Enviado (sem aviso de entrega)";
			case ENTREGUE -> "Entregue";
			case ATRASADO -> "Atrasado";
			case DEVOLVIDO -> "Voltou";
			case SPAM -> "Marcado como spam";
			case BLOQUEADO -> "Bloqueado";
			case FALHOU -> "Não saiu";
		};
	}

	// ------------------------------------------------------------------ montagem

	RelatorioParticipacao montar(Long empresaId) {
		Empresa empresa = empresa(empresaId);
		Instant agora = clock.instant();
		List<Convite> todos = convites.daEmpresa(empresaId);
		int inativos = (int) todos.stream().filter(Convite::inativo).count();
		List<Lider> lideres = lideres(todos);

		Map<SituacaoParticipacao, List<Lider>> porSituacao = lideres.stream()
			.collect(Collectors.groupingBy(Lider::situacao));
		int total = lideres.size();
		int responderam = porSituacao.getOrDefault(SituacaoParticipacao.RESPONDEU, List.of()).size();
		int andamento = porSituacao.getOrDefault(SituacaoParticipacao.COMECOU, List.of()).size()
				+ porSituacao.getOrDefault(SituacaoParticipacao.ABRIU, List.of()).size();
		int naoAbriram = porSituacao.getOrDefault(SituacaoParticipacao.NAO_ABRIU, List.of()).size();
		Placar placar = new Placar(total, List.of(
				new Parte("respondeu", "Responderam", responderam, pct(responderam, total)),
				new Parte("andamento", "Abriram e não terminaram", andamento, pct(andamento, total)),
				new Parte("nao-abriu", "Não abriram o link", naoAbriram, pct(naoAbriram, total))));

		boolean encerrada = empresa.encerrada(agora);
		int faltam = total - responderam;
		String rotulo = encerrada ? "Participação final" : "Acompanhamento da participação";
		String titulo;
		String subtitulo;
		if (total == 0) {
			titulo = "Nenhum líder na lista ainda";
			subtitulo = "Importe a planilha ou adicione os líderes no painel.";
		}
		else if (encerrada) {
			titulo = "%s de %s %s".formatted(Numeros.milhar(responderam), Numeros.milhar(total),
					total == 1 ? "líder respondeu" : "líderes responderam");
			subtitulo = faltam == 0 ? "Participação completa."
					: Numeros.milhar(faltam) + (faltam == 1 ? " não respondeu." : " não responderam.");
		}
		else if (faltam == 0) {
			titulo = total == 1 ? "O líder convidado respondeu"
					: "Todos os %s líderes responderam".formatted(Numeros.milhar(total));
			subtitulo = "Participação completa: ninguém para cobrar.";
		}
		else {
			titulo = faltam == 1 ? "1 líder ainda não respondeu"
					: "%s líderes ainda não responderam".formatted(Numeros.milhar(faltam));
			subtitulo = "%s de %s já %s (%d%%).".formatted(Numeros.milhar(responderam), Numeros.milhar(total),
					responderam == 1 ? "respondeu" : "responderam", pct(responderam, total));
		}

		List<Grupo> grupos = new ArrayList<>();
		List<List<Linha>> linhas = new ArrayList<>();
		for (SituacaoParticipacao s : SituacaoParticipacao.values()) {
			List<Lider> doGrupo = porSituacao.getOrDefault(s, List.of());
			if (!doGrupo.isEmpty()) {
				grupos.add(new Grupo(s.name().toLowerCase(Locale.ROOT).replace('_', '-'), s.titulo(), s.dica(),
						doGrupo.size()));
				linhas.add(doGrupo.stream().map(l -> linha(l, agora)).toList());
			}
		}

		MarcaEmpresa.Logo logo = logomarcas.logo(empresa);
		return new RelatorioParticipacao(empresa.getNome(), MarcaEmpresa.siglaDe(empresa.getNome()),
				logomarcas.dataUri(empresa), logo != null && logo.pedeNome(), empresa.tema(), rotulo, titulo, subtitulo,
				atualizadoEm(agora), prazo(empresa, agora), encerrada, placar, paginar(grupos, linhas), inativos,
				nomeArquivo(empresa, agora));
	}

	/** Os líderes ativos, na ordem do relatório: situação (quem está mais perto de terminar primeiro) e nome. */
	private List<Lider> lideres(List<Convite> todos) {
		Collator alfabetica = Collator.getInstance(PT_BR);
		alfabetica.setStrength(Collator.PRIMARY);
		var bloqueados = bloqueios.de(todos);
		return todos.stream()
			.map(c -> lider(c, bloqueados.get(c.getId())))
			.filter(Objects::nonNull)
			.sorted(Comparator.comparing(Lider::situacao).thenComparing(Lider::nome, alfabetica))
			.toList();
	}

	private Lider lider(Convite c, BloqueioDeEnvio.Bloqueio bloqueio) {
		SituacaoParticipacao situacao = SituacaoParticipacao.de(c.status());
		if (situacao == null) {
			return null;
		}
		String cargo = c.isCargoOutro() ? PlanilhaConvites.OUTRO_CARGO : c.getCargo() == null ? null : c.getCargo().getNome();
		Instant respondeuEm = c.getDiagnostico() == null ? null : c.getDiagnostico().getConcluidoEm();
		return new Lider(c.getNome(), cargo, c.getEmail(), c.getWhatsapp(), situacao, c.getEnviadoEm(), c.getEnvios(),
				c.getPrimeiroAcessoEm(), c.getUltimoAcessoEm(), c.getAcessos(), respondeuEm,
				situacao.pendente() ? conviteService.link(c) : null,
				bloqueio == null || !situacao.pendente() ? null : switch (bloqueio.motivo()) {
					case DEVOLVIDO -> "O e-mail voltou";
					case SPAM -> "Marcou o convite como spam";
					case BLOQUEADO -> "E-mail bloqueado";
				}, c.getOrigem());
	}

	private static Linha linha(Lider l, Instant agora) {
		String contato = l.whatsapp() == null || l.whatsapp().isBlank() ? l.email() : l.email() + "  ·  " + l.whatsapp();
		String detalhe = switch (l.situacao()) {
			case RESPONDEU -> l.respondeuEm() == null ? null : "Respondeu em " + Datas.porExtenso(l.respondeuEm(), agora);
			case COMECOU -> l.ultimoAcessoEm() == null ? null
					: "Último acesso em " + Datas.porExtenso(l.ultimoAcessoEm(), agora);
			case ABRIU -> l.primeiroAcessoEm() == null ? null
					: "Abriu em " + Datas.porExtenso(l.primeiroAcessoEm(), agora)
							+ (l.acessos() > 1 ? " · " + l.acessos() + " vezes" : "");
			case NAO_ABRIU -> l.enviadoEm() == null ? null
					: "Convite enviado em " + Datas.porExtenso(l.enviadoEm(), agora)
							+ (l.envios() > 1 ? " · " + l.envios() + " envios" : "");
		};
		if (l.origem() == OrigemLider.LINK) {
			detalhe = detalhe == null ? "Pelo link aberto da empresa" : detalhe + " · pelo link aberto da empresa";
		}
		if (l.alerta() != null) {
			// Sem e-mail que chegue: o RH precisa mandar o link por outro canal.
			detalhe = l.alerta() + ": mande o link por WhatsApp";
		}
		String visivel = l.link() == null ? null : l.link().replaceFirst("^https?://", "");
		return new Linha(l.nome(), l.cargo(), contato, detalhe, l.link(), visivel, l.alerta() != null);
	}

	/**
	 * Distribui os grupos nas páginas A4. Cada peça tem altura fixa, então a conta é exata: um
	 * grupo que não cabe continua na página seguinte, com o título repetido, e nunca fica só o
	 * título no pé da página.
	 */
	static List<Pagina> paginar(List<Grupo> grupos, List<List<Linha>> linhas) {
		List<Pagina> paginas = new ArrayList<>();
		List<Bloco> atual = new ArrayList<>();
		double restante = ALTURA_PRIMEIRA;
		for (int g = 0; g < grupos.size(); g++) {
			List<Linha> fila = linhas.get(g);
			boolean continuacao = false;
			while (!fila.isEmpty()) {
				if (restante < ALTURA_GRUPO + ALTURA_LINHA) {
					paginas.add(new Pagina(paginas.size() + 1, atual));
					atual = new ArrayList<>();
					restante = ALTURA_PAGINA;
				}
				int cabem = (int) Math.floor((restante - ALTURA_GRUPO) / ALTURA_LINHA);
				int pega = Math.min(cabem, fila.size());
				atual.add(new Bloco(grupos.get(g), continuacao, fila.subList(0, pega)));
				restante -= ALTURA_GRUPO + pega * ALTURA_LINHA;
				fila = fila.subList(pega, fila.size());
				continuacao = true;
			}
		}
		paginas.add(new Pagina(paginas.size() + 1, atual));
		return paginas;
	}

	// ------------------------------------------------------------------ textos

	private static String atualizadoEm(Instant agora) {
		return "Atualizado em " + DATA_HORA.format(agora.atZone(Datas.FUSO)).replace("h00", "h");
	}

	private static String prazo(Empresa empresa, Instant agora) {
		Instant encerraEm = empresa.getEncerraEm();
		if (encerraEm == null) {
			return null;
		}
		String quando = Datas.porExtenso(encerraEm, agora);
		if (empresa.encerrada(agora)) {
			return "Avaliação encerrada em " + quando + ". Os links pessoais estão fechados.";
		}
		long dias = ChronoUnit.DAYS.between(LocalDate.ofInstant(agora, Datas.FUSO), LocalDate.ofInstant(encerraEm, Datas.FUSO));
		String falta = dias <= 0 ? "encerra hoje" : dias == 1 ? "falta 1 dia" : "faltam " + dias + " dias";
		return "A avaliação vai até " + quando + ": " + falta + ".";
	}

	private static String nomeArquivo(Empresa empresa, Instant agora) {
		return "participacao-" + CodigoCampanha.normalizar(empresa.getNome()) + "-"
				+ DATA_ARQUIVO.format(agora.atZone(Datas.FUSO));
	}

	private static int pct(int parte, int total) {
		return total == 0 ? 0 : (int) Math.round(parte * 100.0 / total);
	}

	private Empresa empresa(Long id) {
		return empresas.findById(id).orElseThrow(() -> new NaoEncontradoException("Empresa não encontrada."));
	}

}
