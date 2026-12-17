package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.comunidade.ConsultasDoRitual.PerguntaDaSemana;
import br.com.diagnosticolider.comunidade.RitualDtos.Lista;
import br.com.diagnosticolider.comunidade.RitualDtos.Pergunta;
import br.com.diagnosticolider.comunidade.RitualDtos.PerguntaPedido;
import br.com.diagnosticolider.compartilhado.Datas;

/**
 * As perguntas da "Pergunta de segunda": a lista do painel (na ordem do rodízio), salvar a lista inteira de uma vez e a
 * pergunta de cada semana. As ativas se revezam pela semana, na ordem da lista, e todas as comunidades recebem a mesma
 * na mesma semana. A semana conta a partir de uma segunda fixa: o rodízio não recomeça na virada do ano. A pergunta da
 * semana fica gravada quando sai a primeira vez: mudar a lista no meio da semana não troca a desta semana (nem o texto
 * dos rituais já publicados).
 */
@Service
class PerguntasDeSegunda {

	/** O tamanho máximo de uma pergunta (o mesmo LIMITE_DA_PERGUNTA_DE_SEGUNDA do painel). */
	static final int TEXTO = 300;

	/** O ritual sai às 8h da segunda (horário de Brasília). */
	static final LocalTime HORA = LocalTime.of(8, 0);

	/** A segunda de onde o rodízio conta as semanas. */
	static final LocalDate PRIMEIRA_SEGUNDA = LocalDate.of(1970, 1, 5);

	static final String SEM_ATIVA = "Deixe ao menos uma pergunta ativa: sem ela, a segunda passa sem ritual.";

	static final String SALVA_FORA_DA_LISTA = "As perguntas salvas não saem da lista: desative a que não quer mais no rodízio. "
			+ "Se a lista mudou em outra aba, recarregue a página.";

	static final String LISTA_DESATUALIZADA = "A lista mudou enquanto você editava. Recarregue a página.";

	private final PerguntaDeSegundaRepository perguntas;

	private final ConsultasDoRitual consultas;

	private final Clock clock;

	PerguntasDeSegunda(PerguntaDeSegundaRepository perguntas, ConsultasDoRitual consultas, Clock clock) {
		this.perguntas = perguntas;
		this.consultas = consultas;
		this.clock = clock;
	}

	// ------------------------------------------------------------------ painel

	/** A lista na ordem do rodízio e a pergunta desta semana. */
	@Transactional(readOnly = true)
	public Lista lista() {
		return lista(perguntas.findAllByOrderByOrdemAscIdAsc());
	}

	/**
	 * Salva a lista inteira: a ordem dela é a nova ordem do rodízio; a pergunta sem id é nova. As salvas nunca se apagam
	 * (só se desativam): uma salva que falta na lista é 422. Cada texto de 1 a 300 caracteres e ao menos uma ativa.
	 */
	@Transactional
	public Lista salvar(List<PerguntaPedido> pedido) {
		List<PerguntaPedido> lista = pedido == null ? List.of() : pedido;
		List<String> textos = textos(lista);
		List<PerguntaDeSegunda> salvas = perguntas.findAllByOrderByOrdemAscIdAsc();
		Map<Long, PerguntaDeSegunda> porId = salvas.stream().collect(Collectors.toMap(PerguntaDeSegunda::getId, Function.identity()));
		List<Long> ids = ids(lista, porId);
		if (!porId.keySet().stream().allMatch(new HashSet<>(ids)::contains)) {
			throw ErrosDaComunidade.regra(SALVA_FORA_DA_LISTA);
		}
		if (lista.stream().noneMatch(PerguntasDeSegunda::ativa)) {
			throw ErrosDaComunidade.invalidos(Map.of("perguntas", SEM_ATIVA));
		}
		List<PerguntaDeSegunda> naOrdem = new ArrayList<>();
		for (int i = 0; i < lista.size(); i++) {
			int ordem = i + 1;
			boolean ativa = ativa(lista.get(i));
			Long id = ids.get(i);
			if (id == null) {
				naOrdem.add(perguntas.save(new PerguntaDeSegunda(textos.get(i), ordem, ativa)));
			}
			else {
				PerguntaDeSegunda p = porId.get(id);
				p.mudar(textos.get(i), ordem, ativa);
				naOrdem.add(p);
			}
		}
		return lista(naOrdem);
	}

	// ------------------------------------------------------------------ o rodízio

	/**
	 * A pergunta da semana: a que já saiu nela ou, na primeira vez, a do rodízio, que fica gravada para as outras
	 * comunidades. Vazia sem pergunta ativa.
	 */
	@Transactional
	public Optional<PerguntaDaSemana> daSemana(LocalDate semana, Instant agora) {
		Optional<PerguntaDaSemana> gravada = consultas.daSemana(semana);
		if (gravada.isPresent()) {
			return gravada;
		}
		PerguntaDeSegunda escolhida = doRodizio(perguntas.findAllByOrderByOrdemAscIdAsc(), semana);
		if (escolhida == null) {
			return Optional.empty();
		}
		consultas.gravarSemana(semana, escolhida.getId(), escolhida.getTexto(), agora);
		// Outra instância pode ter gravado antes: vale a dela, a mesma para todas as comunidades.
		return consultas.daSemana(semana);
	}

	/** A semana de um instante: a segunda-feira (horário de Brasília) do dia. */
	static LocalDate semana(Instant agora) {
		return agora.atZone(Datas.FUSO).toLocalDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
	}

	/** Quando o ritual da semana sai: a segunda às 8h, horário de Brasília. */
	static Instant saida(LocalDate semana) {
		return semana.atTime(HORA).atZone(Datas.FUSO).toInstant();
	}

	/**
	 * A pergunta do rodízio na semana: das ativas, na ordem da lista, a da vez (uma por semana, voltando ao começo depois
	 * da última). Nula sem ativa.
	 */
	static PerguntaDeSegunda doRodizio(List<PerguntaDeSegunda> naOrdem, LocalDate semana) {
		List<PerguntaDeSegunda> ativas = naOrdem.stream().filter(PerguntaDeSegunda::isAtiva).toList();
		if (ativas.isEmpty()) {
			return null;
		}
		long semanas = ChronoUnit.WEEKS.between(PRIMEIRA_SEGUNDA, semana);
		return ativas.get(Math.toIntExact(Math.floorMod(semanas, (long) ativas.size())));
	}

	// ------------------------------------------------------------------ apoio

	/** A lista como o painel lê, com a pergunta desta semana (a gravada ou, antes de sair, a do rodízio). */
	private Lista lista(List<PerguntaDeSegunda> naOrdem) {
		LocalDate semana = semana(clock.instant());
		Long destaSemana = consultas.daSemana(semana).map(PerguntaDaSemana::perguntaId).orElseGet(() -> {
			PerguntaDeSegunda p = doRodizio(naOrdem, semana);
			return p == null ? null : p.getId();
		});
		return new Lista(naOrdem.stream().map(p -> new Pergunta(String.valueOf(p.getId()), p.getTexto(), p.isAtiva())).toList(),
				destaSemana == null ? null : String.valueOf(destaSemana));
	}

	/** Os textos sem espaços nas pontas; qualquer um vazio ou longo demais é 422 no campo dele ("perguntas[2].texto"). */
	static List<String> textos(List<PerguntaPedido> lista) {
		Map<String, String> campos = new LinkedHashMap<>();
		List<String> textos = new ArrayList<>();
		for (int i = 0; i < lista.size(); i++) {
			PerguntaPedido p = lista.get(i);
			String bruto = p == null ? null : p.texto();
			String t = bruto == null ? "" : bruto.replace("\r\n", "\n").strip();
			boolean salva = p != null && p.id() != null && !p.id().isBlank();
			if (t.isEmpty()) {
				campos.put("perguntas[" + i + "].texto",
						salva ? "Escreva a pergunta. Para tirá-la do rodízio, desative." : "Escreva a pergunta ou tire-a da lista.");
			}
			else if (t.length() > TEXTO) {
				campos.put("perguntas[" + i + "].texto", "A pergunta pode ter até 300 caracteres.");
			}
			textos.add(t);
		}
		if (!campos.isEmpty()) {
			throw ErrosDaComunidade.invalidos(campos);
		}
		return textos;
	}

	/** O id de cada pergunta da lista (nulo: nova). Um id que não existe ou que aparece duas vezes: a lista está velha. */
	private static List<Long> ids(List<PerguntaPedido> lista, Map<Long, PerguntaDeSegunda> porId) {
		List<Long> ids = new ArrayList<>();
		Set<Long> vistos = new HashSet<>();
		for (PerguntaPedido p : lista) {
			if (p.id() == null || p.id().isBlank()) {
				ids.add(null);
				continue;
			}
			Long id;
			try {
				id = Long.valueOf(p.id().strip());
			}
			catch (NumberFormatException e) {
				throw ErrosDaComunidade.regra(LISTA_DESATUALIZADA);
			}
			if (!porId.containsKey(id) || !vistos.add(id)) {
				throw ErrosDaComunidade.regra(LISTA_DESATUALIZADA);
			}
			ids.add(id);
		}
		return ids;
	}

	private static boolean ativa(PerguntaPedido p) {
		return p.ativa() == null || p.ativa();
	}

}
