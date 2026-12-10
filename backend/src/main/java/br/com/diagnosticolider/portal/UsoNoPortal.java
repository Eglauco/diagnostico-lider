package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.portal.AtividadeNoPortal.Estado;

/**
 * O uso do Portal do Líder: o tempo realmente assistido (o player avisa a cada 30 segundos enquanto
 * o vídeo toca, com a aula) e as visitas (de abrir o portal ao último sinal). Grava os avisos e entrega,
 * para a aba Desenvolvimento, o uso de cada conta de uma lista de e-mails e o tempo de cada uma num
 * conteúdo, aula a aula.
 */
@Service
public class UsoNoPortal {

	public enum Aparelho {
		CELULAR, COMPUTADOR
	}

	/** Sem sinal por este tempo, a próxima entrada é outra visita. */
	static final Duration PAUSA_DA_VISITA = Duration.ofMinutes(30);

	/** Um aviso traz no máximo isto (o player manda a cada 30 s; a folga cobre um atraso de rede). */
	static final int MAXIMO_POR_AVISO = 120;

	/**
	 * O uso de uma conta: desde quando ela existe, o último acesso, o total assistido desde sempre, as
	 * horas assistidas e as visitas a partir da data pedida e o que o portal guarda (onde parou em
	 * cada conteúdo, as avaliações).
	 */
	public record UsoDaConta(Instant contaDesde, Instant ultimoAcesso, long segundosNoTotal, List<Hora> horas,
			List<Visita> visitas, Estado estado) {
	}

	/** O tempo assistido numa hora (o começo dela), num conteúdo e num aparelho. */
	public record Hora(Instant hora, String conteudo, Aparelho aparelho, int segundos) {
	}

	/** Uma visita: do primeiro sinal ao último, o aparelho em que começou e o tempo assistido nela. */
	public record Visita(Instant inicio, Instant fim, Aparelho aparelho, int segundos) {
	}

	/**
	 * O tempo de uma conta num conteúdo, desde sempre: a primeira e a última hora em que assistiu, o total
	 * e os segundos de cada aula ("a" + id; a aula vazia é o tempo de antes de o player dizer a aula).
	 */
	public record UsoNoConteudo(Instant comecou, Instant ultimaVez, long segundos, Map<String, Long> aulas) {
	}

	private final ContaPortalRepository contas;

	private final EstadoPortalRepository estados;

	private final UsoPortalRepository usos;

	private final VisitaPortalRepository visitas;

	private final AtividadeNoPortal atividade;

	private final Clock clock;

	UsoNoPortal(ContaPortalRepository contas, EstadoPortalRepository estados, UsoPortalRepository usos,
			VisitaPortalRepository visitas, AtividadeNoPortal atividade, Clock clock) {
		this.contas = contas;
		this.estados = estados;
		this.usos = usos;
		this.visitas = visitas;
		this.atividade = atividade;
		this.clock = clock;
	}

	/**
	 * Um aviso do portal: com conteúdo e segundos, o tempo assistido (soma na hora atual e na aula; sem a
	 * aula, na aula vazia); sem conteúdo, só que a pessoa está no portal. Os dois mantêm a visita aberta (ou
	 * começam outra).
	 */
	@Transactional
	public void registrar(Long contaId, String conteudo, String aula, int segundos, Aparelho aparelho) {
		Instant agora = clock.instant();
		Aparelho onde = aparelho == null ? Aparelho.COMPUTADOR : aparelho;
		int assistidos = conteudo == null || conteudo.isBlank() ? 0 : Math.clamp(segundos, 0, MAXIMO_POR_AVISO);
		if (assistidos > 0) {
			usos.somar(contaId, agora.truncatedTo(ChronoUnit.HOURS), conteudo, aula == null ? "" : aula, onde.name(), assistidos);
		}
		visitas.findFirstByContaIdAndFimGreaterThanEqualOrderByFimDesc(contaId, agora.minus(PAUSA_DA_VISITA))
			.ifPresentOrElse(v -> v.estender(agora, assistidos),
					() -> visitas.save(new VisitaPortal(contaId, agora, onde, assistidos)));
	}

	/**
	 * O uso das contas ativas destes e-mails, pela chave de {@link AtividadeNoPortal#chave}: as horas e
	 * as visitas a partir de {@code desde}. Quem não criou a conta fica de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, UsoDaConta> dosEmails(Collection<String> emails, Instant desde) {
		List<ContaPortal> ativas = ativas(emails);
		if (ativas.isEmpty()) {
			return Map.of();
		}
		List<Long> ids = ativas.stream().map(ContaPortal::getId).toList();
		Map<Long, String> guardados = estados.findAllById(ids).stream()
			.collect(Collectors.toMap(EstadoPortal::getContaId, EstadoPortal::getDados));
		Map<Long, Long> totais = new HashMap<>();
		for (Object[] linha : usos.totais(ids)) {
			totais.put((Long) linha[0], ((Number) linha[1]).longValue());
		}
		// As aulas da mesma hora, conteúdo e aparelho viram uma hora só: a aba conta o tempo por conteúdo.
		Map<Long, Map<String, Hora>> horas = new HashMap<>();
		for (UsoPortal u : usos.dasContasDesde(ids, desde)) {
			horas.computeIfAbsent(u.getContaId(), c -> new LinkedHashMap<>())
				.merge(u.getHora() + "|" + u.getConteudo() + "|" + u.getAparelho(), new Hora(u.getHora(), u.getConteudo(), u.getAparelho(), u.getSegundos()),
						(a, b) -> new Hora(a.hora(), a.conteudo(), a.aparelho(), Math.min(3600, a.segundos() + b.segundos())));
		}
		Map<Long, List<Visita>> visitasDaConta = new HashMap<>();
		for (VisitaPortal v : visitas.findByContaIdInAndFimGreaterThanEqual(ids, desde)) {
			visitasDaConta.computeIfAbsent(v.getContaId(), c -> new ArrayList<>())
				.add(new Visita(v.getInicio(), v.getFim(), v.getAparelho(), v.getSegundos()));
		}
		Map<Long, ContaPortal> porId = ativas.stream().collect(Collectors.toMap(ContaPortal::getId, Function.identity()));
		Map<String, UsoDaConta> resultado = new HashMap<>();
		porId.forEach((id, c) -> resultado.put(c.getEmail(),
				new UsoDaConta(c.getCriadaEm(), c.getUltimoAcesso(), totais.getOrDefault(id, 0L),
						List.copyOf(horas.getOrDefault(id, Map.of()).values()), List.copyOf(visitasDaConta.getOrDefault(id, List.of())),
						atividade.ler(guardados.get(id)))));
		return resultado;
	}

	/**
	 * O tempo das contas ativas destes e-mails num conteúdo, desde sempre, pela chave de
	 * {@link AtividadeNoPortal#chave}: quando começou, a última vez, o total e cada aula. Quem não criou a
	 * conta (ou nunca assistiu ao conteúdo) fica de fora.
	 */
	@Transactional(readOnly = true)
	public Map<String, UsoNoConteudo> noConteudo(Collection<String> emails, String conteudo) {
		Map<Long, String> emailDaConta = ativas(emails).stream().collect(Collectors.toMap(ContaPortal::getId, ContaPortal::getEmail));
		if (emailDaConta.isEmpty()) {
			return Map.of();
		}
		Map<Long, List<Object[]>> porConta = new HashMap<>();
		for (Object[] linha : usos.noConteudo(emailDaConta.keySet(), conteudo)) {
			porConta.computeIfAbsent((Long) linha[0], c -> new ArrayList<>()).add(linha);
		}
		Map<String, UsoNoConteudo> resultado = new HashMap<>();
		porConta.forEach((conta, linhas) -> {
			Instant comecou = null;
			Instant ultimaVez = null;
			long segundos = 0;
			Map<String, Long> aulas = new LinkedHashMap<>();
			for (Object[] linha : linhas) {
				Instant primeira = (Instant) linha[2];
				Instant ultima = (Instant) linha[3];
				long naAula = ((Number) linha[4]).longValue();
				comecou = comecou == null || primeira.isBefore(comecou) ? primeira : comecou;
				ultimaVez = ultimaVez == null || ultima.isAfter(ultimaVez) ? ultima : ultimaVez;
				segundos += naAula;
				aulas.merge(linha[1] == null ? "" : (String) linha[1], naAula, Long::sum);
			}
			if (segundos > 0) {
				resultado.put(emailDaConta.get(conta), new UsoNoConteudo(comecou, ultimaVez, segundos, Map.copyOf(aulas)));
			}
		});
		return resultado;
	}

	/** As contas ativas destes e-mails, pela chave de {@link AtividadeNoPortal#chave}. */
	private List<ContaPortal> ativas(Collection<String> emails) {
		Set<String> chaves = emails.stream().map(AtividadeNoPortal::chave).filter(e -> !e.isEmpty())
			.collect(Collectors.toSet());
		if (chaves.isEmpty()) {
			return List.of();
		}
		return contas.findByEmailIn(chaves).stream().filter(ContaPortal::isAtiva).toList();
	}

}
