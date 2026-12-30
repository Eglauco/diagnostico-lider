package br.com.diagnosticolider.portal;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.Base64;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;

/**
 * O sino do Portal do Líder: os avisos de cada conta, o que a pessoa já viu e leu, o que removeu ou adiou
 * e as preferências de avisos e e-mails (com o descadastro do resumo semanal pelo link do e-mail).
 *
 * <p>
 * O sino se atualiza na leitura, no máximo a cada 5 minutos por conta (ou logo depois de algo mudar nela,
 * ver {@link #mudou}): os produtores olham o retrato do líder, os avisos novos entram e os que perderam o
 * sentido se resolvem sozinhos. "Visto" e "lido" são diferentes: abrir o sino zera o contador; o aviso só
 * fica lido quando a pessoa toca nele ou marca como lido.
 */
@Service
public class AvisosDoPortal {

	private static final Logger log = LoggerFactory.getLogger(AvisosDoPortal.class);

	/**
	 * O sino de uma conta se atualiza no máximo a cada 5 minutos (o que a própria pessoa faz atualiza na
	 * hora, ver {@link #mudou}; os avisos com data marcada aparecem na hora deles sem atualizar nada).
	 */
	static final Duration SINCRONIA = Duration.ofMinutes(5);

	/** O que o resumo semanal leva do sino, nesta ordem: o que é da pessoa e pede uma ação vem primeiro. */
	static final List<TipoDeAviso> ORDEM_NO_RESUMO = List.of(TipoDeAviso.CERTIFICADO, TipoDeAviso.INDICACAO,
			TipoDeAviso.ESTREIA, TipoDeAviso.CHECK_IN, TipoDeAviso.MEDIR, TipoDeAviso.REVISAO);

	/** Quantos avisos do sino o resumo semanal mostra (o resto fica no "e mais N no seu sino"). */
	static final int NO_RESUMO = 3;

	/** Quantos avisos por página. */
	static final int POR_PAGINA = 30;

	/** O histórico do sino guarda 90 dias depois de sair do sino; a faxina apaga o resto. */
	static final Duration GUARDA = Duration.ofDays(90);

	/** O adiado volta às 8h (de amanhã ou da próxima segunda). */
	static final int HORA_DO_ADIADO = 8;

	/** Os que a pessoa pode adiar: o que é para ela fazer (as novidades e os resumos não). */
	static final Set<TipoDeAviso> ADIAVEIS = EnumSet.of(TipoDeAviso.CERTIFICADO, TipoDeAviso.INDICACAO, TipoDeAviso.ESTREIA,
			TipoDeAviso.REVISAO, TipoDeAviso.CHECK_IN, TipoDeAviso.MEDIR);

	private static final Pattern TOKEN = Pattern.compile("[A-Za-z0-9_-]{20,64}");

	private static final DateTimeFormatter DIA_DO_RESUMO = DateTimeFormatter.ofPattern("EEEE, d 'de' MMMM",
			Locale.forLanguageTag("pt-BR"));

	private static final SecureRandom ALEATORIO = new SecureRandom();

	/** Um aviso como o sino mostra. novo: não lido e chegou depois da última vez que a pessoa abriu o sino. */
	public record Aviso(Long id, String tipo, String categoria, boolean paraVoce, String titulo, String texto, String link,
			String conteudo, Instant quando, boolean lido, boolean novo, boolean adiavel) {
	}

	/**
	 * novos: o número do sino, só com os avisos para você que chegaram desde a última vez (as novidades do
	 * portal entram na lista sem tocar o sino: número que conta o que é de todos ensina a ignorar o sino).
	 * naoLidos: o que o filtro "Não lidos" mostra.
	 */
	public record Contagem(int novos, int naoLidos) {
	}

	public record Pagina(Contagem contagem, List<Aviso> avisos, boolean mais) {
	}

	/** Para quando adiar: amanhã às 8h ou na próxima segunda às 8h. */
	public enum Adiamento {
		AMANHA, SEGUNDA
	}

	/**
	 * sinoSem: as categorias desligadas no sino. pushSem: os assuntos que não tocam o celular ({@link AssuntoDoPush}).
	 * proximoResumo: "segunda-feira, 14 de dezembro, a partir das 7h".
	 */
	public record Preferencias(boolean resumoSemanal, List<String> sinoSem, List<String> pushSem, String proximoResumo) {
	}

	/** O que a página do descadastro mostra: o e-mail mascarado ("cl•••@empresa.com.br") e se o resumo está ligado. */
	public record Descadastro(String email, boolean inscrito) {
	}

	private final AvisoPortalRepository avisos;

	private final PreferenciaPortalRepository preferencias;

	private final ContaPortalRepository contas;

	private final RetratoDoLider retratos;

	private final TransactionTemplate transacao;

	private final AvisosProperties propriedades;

	private final Clock clock;

	private final ConcurrentHashMap<Long, Instant> sincronizadas = new ConcurrentHashMap<>();

	AvisosDoPortal(AvisoPortalRepository avisos, PreferenciaPortalRepository preferencias, ContaPortalRepository contas,
			RetratoDoLider retratos, TransactionTemplate transacao, AvisosProperties propriedades, Clock clock) {
		this.avisos = avisos;
		this.preferencias = preferencias;
		this.contas = contas;
		this.retratos = retratos;
		this.transacao = transacao;
		this.propriedades = propriedades;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ atualizar o sino

	/** Algo mudou na conta (o progresso, uma avaliação, um certificado): a próxima leitura atualiza o sino. */
	public void mudou(Long contaId) {
		sincronizadas.remove(contaId);
	}

	/**
	 * Um aviso da Store, que nasce de um fato (um pedido mudou de etapa, um item do "Avise-me" abriu) e não do
	 * retrato do líder: entra direto no sino, na transação de quem chamou. A mesma chave não entra duas vezes.
	 * link: o caminho do portal que o aviso abre.
	 */
	public void daLoja(Long contaId, String chave, String titulo, String texto, String link) {
		Instant agora = clock.instant();
		TipoDeAviso tipo = TipoDeAviso.LOJA;
		avisos.criar(contaId, tipo.name(), cortar(chave, 200), cortar(titulo, 200), cortar(texto, 600), link, null, agora, agora,
				agora.plus(tipo.validade()));
	}

	/**
	 * Um aviso da Comunidade (uma resposta numa conversa, uma conversa nova num conteúdo seguido), que nasce de um fato:
	 * entra direto no sino, na transação de quem chamou. A mesma chave não entra duas vezes (a chave é por conversa e
	 * por dia: o sino não lota). link: o caminho do portal que o aviso abre; conteudo: o conteúdo de que a conversa
	 * fala (nulo: nenhum).
	 */
	public void daComunidade(Long contaId, String chave, String titulo, String texto, String link, String conteudo) {
		Instant agora = clock.instant();
		TipoDeAviso tipo = TipoDeAviso.COMUNIDADE;
		avisos.criar(contaId, tipo.name(), cortar(chave, 200), cortar(titulo, 200), cortar(texto, 600), link, conteudo, agora, agora,
				agora.plus(tipo.validade()));
	}

	/**
	 * Um aviso do mentor (uma pergunta nova numa aula dele, o lembrete das que esperam): entra direto no sino, na
	 * transação de quem chamou. A mesma chave não entra duas vezes.
	 */
	public void doMentor(Long contaId, String chave, String titulo, String texto, String link, String conteudo) {
		Instant agora = clock.instant();
		TipoDeAviso tipo = TipoDeAviso.MENTOR;
		avisos.criar(contaId, tipo.name(), cortar(chave, 200), cortar(titulo, 200), cortar(texto, 600), link, conteudo, agora, agora,
				agora.plus(tipo.validade()));
	}

	/** A pergunta já não espera o mentor (respondida, passada para a equipe ou excluída): o aviso sai do sino. */
	public void resolvidoParaOMentor(String chave) {
		avisos.ocultarDeTodos(TipoDeAviso.MENTOR, chave, clock.instant());
	}

	/** O plano da pessoa mudou (começou, o pagamento não passou, terminou): entra direto no sino, na transação de quem chamou. */
	public void doPlano(Long contaId, String chave, String titulo, String texto, String link) {
		Instant agora = clock.instant();
		TipoDeAviso tipo = TipoDeAviso.PLANO;
		avisos.criar(contaId, tipo.name(), cortar(chave, 200), cortar(titulo, 200), cortar(texto, 600), link, null, agora, agora,
				agora.plus(tipo.validade()));
	}

	/** O "Como foi?" de um combinado das Mensagens. O que foi combinado não vem no texto: o sino não é cifrado. */
	public void doCombinado(Long contaId, String chave, String titulo, String texto, String link) {
		Instant agora = clock.instant();
		TipoDeAviso tipo = TipoDeAviso.COMBINADO;
		avisos.criar(contaId, tipo.name(), cortar(chave, 200), cortar(titulo, 200), cortar(texto, 600), link, null, agora, agora,
				agora.plus(tipo.validade()));
	}

	/** A pessoa contou como foi (ou apagou o combinado): a pergunta sai do sino. */
	public void resolvidoOCombinado(String chave) {
		avisos.ocultarDeTodos(TipoDeAviso.COMBINADO, chave, clock.instant());
	}

	/**
	 * Atualiza o sino da pessoa, se faz tempo (ou se forcar). Duas abas ao mesmo tempo: só uma atualiza. Um
	 * problema aqui não impede de ler o sino (fica o que já estava).
	 */
	void sincronizar(PortalService.Pessoa pessoa, boolean forcar) {
		Instant agora = clock.instant();
		AtomicBoolean minha = new AtomicBoolean();
		sincronizadas.compute(pessoa.contaId(), (conta, ultima) -> {
			if (forcar || ultima == null || !ultima.plus(SINCRONIA).isAfter(agora)) {
				minha.set(true);
				return agora;
			}
			return ultima;
		});
		if (!minha.get()) {
			return;
		}
		try {
			ProdutoresDeAvisos.Producao producao = ProdutoresDeAvisos.todos(retratos.de(pessoa));
			transacao.executeWithoutResult(s -> aplicar(pessoa.contaId(), producao, clock.instant()));
		}
		catch (RuntimeException e) {
			sincronizadas.remove(pessoa.contaId());
			log.warn("Não foi possível atualizar o sino da conta {}", pessoa.contaId(), e);
		}
	}

	/** Atualiza o sino com um retrato já montado (o do resumo semanal). Um problema aqui não impede o resumo. */
	void sincronizar(RetratoDoLider.Retrato r) {
		Long contaId = r.pessoa().contaId();
		sincronizadas.put(contaId, clock.instant());
		try {
			ProdutoresDeAvisos.Producao producao = ProdutoresDeAvisos.todos(r);
			transacao.executeWithoutResult(s -> aplicar(contaId, producao, clock.instant()));
		}
		catch (RuntimeException e) {
			sincronizadas.remove(contaId);
			log.warn("Não foi possível atualizar o sino da conta {} para o resumo", contaId, e);
		}
	}

	/** Os avisos desejados entram; os que perderam o sentido se resolvem; os vencidos saem do sino. */
	void aplicar(Long contaId, ProdutoresDeAvisos.Producao producao, Instant agora) {
		Map<String, AvisoPortal> existentes = new HashMap<>();
		avisos.findByContaId(contaId).forEach(a -> existentes.put(a.getChave(), a));
		Set<String> desejadas = new HashSet<>();
		for (ProdutoresDeAvisos.Desejado d : producao.desejados()) {
			desejadas.add(d.chave());
			AvisoPortal a = existentes.get(d.chave());
			if (a != null) {
				if (a.getOcultoEm() == null) {
					a.atualizar(d);
				}
				continue;
			}
			Instant quando = d.quando() == null ? agora : d.quando();
			Duration validade = d.tipo().validade();
			Instant expira = validade == null ? null : quando.plus(validade);
			if (expira != null && !expira.isAfter(agora)) {
				// Já venceu (um certificado de muito tempo atrás, na primeira leitura): nem entra.
				continue;
			}
			avisos.criar(contaId, d.tipo().name(), cortar(d.chave(), 200), cortar(d.titulo(), 200), cortar(d.texto(), 600), d.link(),
					d.conteudo(), quando, agora, expira);
		}
		for (AvisoPortal a : existentes.values()) {
			if (a.getOcultoEm() != null) {
				continue;
			}
			if (a.venceu(agora)) {
				a.ocultar(AvisoPortal.QuemOcultou.SISTEMA, agora);
			}
			else if (!desejadas.contains(a.getChave()) && producao.cobertos().contains(a.getTipo())) {
				a.resolver(agora);
			}
		}
	}

	// ------------------------------------------------------------------ ler

	/** Uma página do sino (0: a primeira), do mais recente para o mais antigo. soNaoLidos: o filtro "Não lidos". */
	public Pagina listar(PortalService.Pessoa pessoa, int pagina, boolean soNaoLidos) {
		sincronizar(pessoa, false);
		return transacao.execute(s -> {
			Instant agora = clock.instant();
			PreferenciaPortal p = preferenciaDa(pessoa.contaId());
			List<AvisoPortal> visiveis = visiveis(pessoa.contaId(), p, agora);
			List<AvisoPortal> filtrados = soNaoLidos ? visiveis.stream().filter(a -> a.getLidoEm() == null).toList() : visiveis;
			int inicio = Math.max(0, pagina) * POR_PAGINA;
			List<Aviso> lista = filtrados.stream()
				.skip(inicio)
				.limit(POR_PAGINA)
				.map(a -> paraTela(a, p.getVistosEm()))
				.toList();
			return new Pagina(contagem(visiveis, p.getVistosEm()), lista, filtrados.size() > inicio + POR_PAGINA);
		});
	}

	/** O número do sino (leve: o portal pergunta enquanto a aba está aberta). */
	public Contagem contagem(PortalService.Pessoa pessoa) {
		sincronizar(pessoa, false);
		return comPreferencia(pessoa, (p, agora) -> contagem(visiveis(pessoa.contaId(), p, agora), p.getVistosEm()));
	}

	/** O número no ícone do app, no iPhone: quantos avisos novos a conta tem, dos que o app mostra, sem atualizar o sino. */
	int novosDaConta(Long contaId) {
		Integer novos = transacao.execute(s -> {
			PreferenciaPortal p = preferenciaDa(contaId);
			List<AvisoPortal> noApp = visiveis(contaId, p, clock.instant()).stream().filter(a -> AssuntoDoPush.apareceNoApp(a.getTipo())).toList();
			return contagem(noApp, p.getVistosEm()).novos();
		});
		return novos == null ? 0 : novos;
	}

	// ------------------------------------------------------------------ mexer

	/** Abriu o sino: o contador zera (os avisos continuam não lidos). */
	public Contagem vistos(PortalService.Pessoa pessoa) {
		return comPreferencia(pessoa, (p, agora) -> {
			p.viu(agora);
			return contagem(visiveis(pessoa.contaId(), p, agora), agora);
		});
	}

	public Contagem lido(PortalService.Pessoa pessoa, Long id, boolean lido) {
		return comAviso(pessoa, id, (a, agora) -> {
			if (lido) {
				a.marcarLido(agora);
			}
			else {
				a.marcarNaoLido();
			}
		});
	}

	/** "Marcar todos como lidos": os que estão no sino agora (e o contador zera). */
	public Contagem todosLidos(PortalService.Pessoa pessoa) {
		return comPreferencia(pessoa, (p, agora) -> {
			List<AvisoPortal> visiveis = visiveis(pessoa.contaId(), p, agora);
			visiveis.forEach(a -> a.marcarLido(agora));
			p.viu(agora);
			return contagem(visiveis, agora);
		});
	}

	/** "Remover": sai do sino e não volta (o mesmo assunto não aparece de novo). Dá para desfazer. */
	public Contagem remover(PortalService.Pessoa pessoa, Long id) {
		return comAviso(pessoa, id, (a, agora) -> a.ocultar(AvisoPortal.QuemOcultou.PESSOA, agora));
	}

	/** Desfaz o "Remover". */
	public Contagem restaurar(PortalService.Pessoa pessoa, Long id) {
		return comAviso(pessoa, id, (a, agora) -> a.restaurar());
	}

	/** "Lembrar amanhã" ou "na segunda": o aviso some e volta às 8h como novo e não lido. */
	public Contagem adiar(PortalService.Pessoa pessoa, Long id, Adiamento para) {
		return comAviso(pessoa, id, (a, agora) -> {
			if (!ADIAVEIS.contains(a.getTipo())) {
				throw new NaoEncontradoException("Este aviso não pode ser adiado.");
			}
			a.adiar(quandoVolta(agora, para), agora);
		});
	}

	static Instant quandoVolta(Instant agora, Adiamento para) {
		LocalDate hoje = agora.atZone(Datas.FUSO).toLocalDate();
		LocalDate dia = para == Adiamento.AMANHA ? hoje.plusDays(1) : hoje.with(TemporalAdjusters.next(DayOfWeek.MONDAY));
		return dia.atTime(HORA_DO_ADIADO, 0).atZone(Datas.FUSO).toInstant();
	}

	// ------------------------------------------------------------------ preferências

	public Preferencias preferencias(PortalService.Pessoa pessoa) {
		return comPreferencia(pessoa, (p, agora) -> preferenciasDe(p, agora));
	}

	/**
	 * Liga ou desliga o resumo semanal e escolhe o que aparece no sino (as essenciais aparecem sempre) e o que toca o
	 * celular. pushSem nulo: não mexe (o site e as versões do app de antes do push não mandam).
	 */
	public Preferencias salvar(PortalService.Pessoa pessoa, boolean resumoSemanal, Collection<String> sinoSem,
			Collection<String> pushSem) {
		Set<TipoDeAviso.Categoria> sem = EnumSet.noneOf(TipoDeAviso.Categoria.class);
		for (String nome : sinoSem == null ? List.<String>of() : sinoSem) {
			for (TipoDeAviso.Categoria c : TipoDeAviso.Categoria.values()) {
				if (c.name().equals(nome) && c.opcional()) {
					sem.add(c);
				}
			}
		}
		return comPreferencia(pessoa, (p, agora) -> {
			p.resumo(resumoSemanal, PreferenciaPortal.Origem.PREFERENCIAS, agora);
			p.semNoSino(sem);
			if (pushSem != null) {
				p.semNoCelular(pushSem.stream().map(AssuntoDoPush::doNome).filter(Objects::nonNull).toList());
			}
			return preferenciasDe(p, agora);
		});
	}

	/** Com o envio desligado (RESUMO_SEMANAL_ATIVO), a página não promete a data do próximo resumo. */
	private Preferencias preferenciasDe(PreferenciaPortal p, Instant agora) {
		return new Preferencias(p.isResumoSemanal(), p.semNoSino().stream().map(Enum::name).toList(),
				AssuntoDoPush.nomes(p.semNoCelular()),
				p.isResumoSemanal() && propriedades.resumoSemanal().ativo() ? proximoResumo(agora) : null);
	}

	/** Quando sai o próximo resumo: "segunda-feira, 14 de dezembro, a partir das 7h" (feriado passa para o dia útil seguinte). */
	String proximoResumo(Instant agora) {
		AvisosProperties.ResumoSemanal r = propriedades.resumoSemanal();
		ZonedDateTime aqui = agora.atZone(Datas.FUSO);
		LocalDate semana = aqui.toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		LocalDate dia = DiaDoResumo.da(semana, r.dia());
		if (aqui.toLocalDate().isAfter(dia) || (dia.equals(aqui.toLocalDate()) && aqui.getHour() >= r.hora())) {
			dia = DiaDoResumo.da(semana.plusWeeks(1), r.dia());
		}
		return DIA_DO_RESUMO.format(dia) + ", a partir das " + r.hora() + "h";
	}

	// ------------------------------------------------------------------ o link do e-mail (sem login)

	/** O que a página do descadastro mostra. Link que não vale: 404. */
	public Descadastro descadastro(String token) {
		return comToken(token, (p, agora) -> descadastroDe(p));
	}

	/** Desliga o resumo semanal pelo link do e-mail (a página ou o descadastro em um clique do provedor). */
	public Descadastro descadastrar(String token, boolean umClique) {
		return comToken(token, (p, agora) -> {
			if (p.resumo(false, umClique ? PreferenciaPortal.Origem.UM_CLIQUE : PreferenciaPortal.Origem.LINK, agora)) {
				log.info("Resumo semanal desligado pelo link do e-mail (conta {}, {})", p.getContaId(), umClique ? "um clique" : "página");
			}
			return descadastroDe(p);
		});
	}

	/** Desfaz o descadastro (o "Desfazer" da página). */
	public Descadastro desfazer(String token) {
		return comToken(token, (p, agora) -> {
			p.resumo(true, PreferenciaPortal.Origem.LINK, agora);
			return descadastroDe(p);
		});
	}

	/** "Sim, quero continuar recebendo" (a pergunta do resumo para quem não entra há um tempo). */
	public Descadastro continuar(String token) {
		return comToken(token, (p, agora) -> {
			p.resumo(true, PreferenciaPortal.Origem.LINK, agora);
			p.confirmarResumo(agora);
			return descadastroDe(p);
		});
	}

	/** O e-mail do resumo voltou ou foi marcado como spam: o resumo para (para não pesar na reputação do domínio). */
	void desligarResumo(Long contaId, PreferenciaPortal.Origem por) {
		transacao.executeWithoutResult(s -> {
			if (preferenciaDa(contaId).resumo(false, por, clock.instant())) {
				log.info("Resumo semanal desligado para a conta {} ({})", contaId, por);
			}
		});
	}

	// ------------------------------------------------------------------ para o resumo semanal

	/**
	 * O que o resumo semanal leva do sino. token: o do link de descadastro. paraVoce: até 3 avisos da pessoa
	 * que chegaram desde o último resumo e ela ainda não leu (o resumo da semana e os marcos o próprio
	 * e-mail conta). novidade: um conteúdo novo indicado para o diagnóstico dela, se houver. maisNoSino: os
	 * outros não lidos.
	 */
	record ParaOResumo(String token, boolean ligado, Instant confirmadoEm, Set<TipoDeAviso.Categoria> sinoSem,
			List<Aviso> paraVoce, Aviso novidade, int maisNoSino) {
	}

	/** Atualiza o sino da pessoa e separa o que vai no resumo (desde: a última vez que o resumo saiu). */
	ParaOResumo paraOResumo(RetratoDoLider.Retrato r, Instant desde) {
		sincronizar(r);
		PortalService.Pessoa pessoa = r.pessoa();
		return comPreferencia(pessoa, (p, agora) -> {
			List<AvisoPortal> naoLidos = visiveis(pessoa.contaId(), p, agora).stream().filter(a -> a.getLidoEm() == null).toList();
			List<AvisoPortal> recentes = naoLidos.stream().filter(a -> desde == null || a.getQuando().isAfter(desde)).toList();
			List<Aviso> paraVoce = recentes.stream()
				.filter(a -> ORDEM_NO_RESUMO.contains(a.getTipo()))
				.sorted(Comparator.comparingInt((AvisoPortal a) -> ORDEM_NO_RESUMO.indexOf(a.getTipo()))
					.thenComparing(AvisoPortal::getQuando, Comparator.reverseOrder()))
				.limit(NO_RESUMO)
				.map(a -> paraTela(a, p.getVistosEm()))
				.toList();
			Aviso novidade = recentes.stream()
				.filter(a -> a.getTipo() == TipoDeAviso.NOVIDADE && a.getTexto().startsWith(ProdutoresDeAvisos.INDICADO))
				.findFirst()
				.map(a -> paraTela(a, p.getVistosEm()))
				.orElse(null);
			int mostrados = paraVoce.size() + (novidade == null ? 0 : 1);
			int outros = (int) naoLidos.stream()
				.filter(a -> a.getTipo() != TipoDeAviso.SEMANA && a.getTipo() != TipoDeAviso.MARCO)
				.count() - mostrados;
			return new ParaOResumo(p.getToken(), p.isResumoSemanal(), p.getResumoConfirmadoEm(), p.semNoSino(), paraVoce, novidade,
					Math.max(0, outros));
		});
	}

	private Descadastro descadastroDe(PreferenciaPortal p) {
		String email = contas.findById(p.getContaId()).map(ContaPortal::getEmail).orElse("");
		return new Descadastro(mascarar(email), p.isResumoSemanal());
	}

	/** "clara@empresa.com.br" vira "cl•••@empresa.com.br": quem recebe o link reconhece, quem não deveria ver não lê. */
	static String mascarar(String email) {
		int arroba = email == null ? -1 : email.indexOf('@');
		if (arroba <= 0) {
			return "";
		}
		String nome = email.substring(0, arroba);
		return nome.substring(0, Math.min(2, Math.max(1, nome.length() - 1))) + "•••" + email.substring(arroba);
	}

	// ------------------------------------------------------------------ faxina

	/** Apaga o que saiu do sino há mais de 90 dias. */
	int faxina() {
		Integer apagados = transacao.execute(s -> avisos.apagarAntesDe(clock.instant().minus(GUARDA)));
		return apagados == null ? 0 : apagados;
	}

	// ------------------------------------------------------------------ apoio

	/** As preferências da conta (cria as padrão na primeira vez, com um token novo). */
	PreferenciaPortal preferenciaDa(Long contaId) {
		return preferencias.findById(contaId).orElseGet(() -> {
			preferencias.criar(contaId, novoToken(), clock.instant());
			return preferencias.findById(contaId).orElseThrow();
		});
	}

	/** O que está no sino agora (sem as categorias desligadas), do mais recente para o mais antigo. */
	private List<AvisoPortal> visiveis(Long contaId, PreferenciaPortal p, Instant agora) {
		Set<TipoDeAviso.Categoria> sem = p.semNoSino();
		return avisos.findByContaId(contaId)
			.stream()
			.filter(a -> a.visivel(agora) && !sem.contains(a.getTipo().categoria()))
			.sorted(Comparator.comparing(AvisoPortal::getQuando).reversed().thenComparing(AvisoPortal::getId, Comparator.reverseOrder()))
			.toList();
	}

	static Contagem contagem(List<AvisoPortal> visiveis, Instant vistosEm) {
		int novos = 0;
		int naoLidos = 0;
		for (AvisoPortal a : visiveis) {
			if (a.getLidoEm() == null) {
				naoLidos++;
				if (a.getTipo().paraVoce() && a.novoDesde(vistosEm)) {
					novos++;
				}
			}
		}
		return new Contagem(novos, naoLidos);
	}

	private static Aviso paraTela(AvisoPortal a, Instant vistosEm) {
		boolean lido = a.getLidoEm() != null;
		return new Aviso(a.getId(), a.getTipo().name(), a.getTipo().categoria().name(), a.getTipo().paraVoce(), a.getTitulo(),
				a.getTexto(), a.getLink(), a.getConteudo(), a.getQuando(), lido, !lido && a.novoDesde(vistosEm),
				ADIAVEIS.contains(a.getTipo()));
	}

	private interface ComPreferencia<T> {

		T aplicar(PreferenciaPortal p, Instant agora);

	}

	private interface ComAviso {

		void aplicar(AvisoPortal a, Instant agora);

	}

	private <T> T comPreferencia(PortalService.Pessoa pessoa, ComPreferencia<T> acao) {
		return transacao.execute(s -> acao.aplicar(preferenciaDa(pessoa.contaId()), clock.instant()));
	}

	private Contagem comAviso(PortalService.Pessoa pessoa, Long id, ComAviso acao) {
		return transacao.execute(s -> {
			Instant agora = clock.instant();
			AvisoPortal a = avisos.findByIdAndContaId(id, pessoa.contaId())
				.orElseThrow(() -> new NaoEncontradoException("Este aviso não está mais no sino."));
			acao.aplicar(a, agora);
			PreferenciaPortal p = preferenciaDa(pessoa.contaId());
			return contagem(visiveis(pessoa.contaId(), p, agora), p.getVistosEm());
		});
	}

	private <T> T comToken(String token, ComPreferencia<T> acao) {
		if (token == null || !TOKEN.matcher(token).matches()) {
			throw linkInvalido();
		}
		return transacao.execute(s -> acao.aplicar(preferencias.findByToken(token).orElseThrow(AvisosDoPortal::linkInvalido),
				clock.instant()));
	}

	private static NaoEncontradoException linkInvalido() {
		return new NaoEncontradoException(
				"Este link não vale mais. Entre no Portal do Líder e mude seus avisos e e-mails em Avisos e e-mails.");
	}

	private static String novoToken() {
		byte[] bytes = new byte[32];
		ALEATORIO.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	private static String cortar(String texto, int maximo) {
		if (texto == null) {
			return "";
		}
		return texto.length() <= maximo ? texto : texto.substring(0, maximo - 1) + "…";
	}

}
