package br.com.diagnosticolider.portal;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * O que cada pessoa fez no Portal do Líder, para a ficha do líder no painel do administrador: a
 * conta, o último acesso e o que o portal guarda (onde parou em cada título, as provas dos módulos,
 * os desafios práticos, a Minha lista e as avaliações). Só lê.
 */
@Service
public class AtividadeNoPortal {

	/** A conta de um e-mail: desde quando existe, o último acesso e o estado guardado. */
	public record Atividade(Instant contaDesde, Instant ultimoAcesso, Estado estado) {
	}

	/**
	 * O estado no formato do front (PortalEstado), com os títulos pelo endereço (slug). lembretes: os "em
	 * breve" em que a pessoa tocou em "Lembrar-me". jornada: a meta, as pausas e o horário da Minha jornada.
	 */
	@JsonIgnoreProperties(ignoreUnknown = true)
	public record Estado(List<String> lista, Map<String, String> avaliacoes, Map<String, Progresso> progresso,
			Map<String, Prova> provas, Map<String, Long> desafios, List<String> lembretes, PreferenciasDaJornada jornada) {

		static final Estado VAZIO = new Estado(null, null, null, null, null);

		public Estado {
			lista = lista == null ? List.of() : lista.stream().filter(Objects::nonNull).toList();
			avaliacoes = semNulos(avaliacoes);
			progresso = semNulos(progresso);
			provas = semNulos(provas);
			desafios = semNulos(desafios);
			lembretes = lembretes == null ? List.of() : lembretes.stream().filter(Objects::nonNull).distinct().toList();
			jornada = jornada == null ? PreferenciasDaJornada.VAZIAS : jornada;
		}

		public Estado(List<String> lista, Map<String, String> avaliacoes, Map<String, Progresso> progresso,
				Map<String, Prova> provas, Map<String, Long> desafios) {
			this(lista, avaliacoes, progresso, provas, desafios, null, null);
		}

	}

	/**
	 * A Minha jornada no formato do front: as metas (cada troca vale da semana dela em diante), as pausas, se
	 * a contagem das semanas no ritmo está escondida e o horário de estudo. Só a pessoa vê.
	 */
	@JsonIgnoreProperties(ignoreUnknown = true)
	public record PreferenciasDaJornada(List<SemanasDoLider.Meta> metas, List<SemanasDoLider.Pausa> pausas,
			boolean contagemOculta, Horario horario) {

		static final PreferenciasDaJornada VAZIAS = new PreferenciasDaJornada(null, null, false, null);

		public PreferenciasDaJornada {
			metas = metas == null ? List.of() : metas.stream().filter(Objects::nonNull).toList();
			pausas = pausas == null ? List.of() : pausas.stream().filter(Objects::nonNull).toList();
		}

	}

	/** O horário de estudo que a pessoa combinou com ela mesma: os dias (0: segunda … 6: domingo), a hora ("07:30") e quanto tempo. */
	@JsonIgnoreProperties(ignoreUnknown = true)
	public record Horario(List<Integer> dias, String hora, Integer minutos) {
	}

	/**
	 * Onde parou num título: a aula ("a" + id; na palestra, a única), o tempo dentro dela, a última vez
	 * que assistiu (em milissegundos), se terminou o título inteiro e quando terminou pela primeira vez.
	 * Rever um concluído não tira a conclusão: o ponto da revisão anda à parte. Os registros de antes
	 * não têm o concluidoEm: neles, a conclusão foi no quando.
	 */
	@JsonIgnoreProperties(ignoreUnknown = true)
	public record Progresso(String aula, Double segundos, Double duracao, Long quando, Boolean concluido, Long concluidoEm) {

		/** Quando terminou o título (nulo: ainda não terminou). */
		public Long dataDaConclusao() {
			if (!Boolean.TRUE.equals(concluido)) {
				return null;
			}
			return concluidoEm != null ? concluidoEm : quando;
		}

	}

	/** A última vez que fez a avaliação de um módulo (a chave é "título:número do módulo"). */
	@JsonIgnoreProperties(ignoreUnknown = true)
	public record Prova(Integer acertos, Integer total, Long quando) {
	}

	private final ContaPortalRepository contas;

	private final EstadoPortalRepository estados;

	private final JsonMapper json;

	AtividadeNoPortal(ContaPortalRepository contas, EstadoPortalRepository estados, JsonMapper json) {
		this.contas = contas;
		this.estados = estados;
		this.json = json;
	}

	/** O e-mail como a conta guarda (sem espaços, em minúsculas): a chave do mapa de {@link #dosEmails}. */
	public static String chave(String email) {
		return PortalService.normalizar(email);
	}

	/** As contas ativas destes e-mails, pela {@link #chave}. Quem não criou a conta fica de fora. */
	@Transactional(readOnly = true)
	public Map<String, Atividade> dosEmails(Collection<String> emails) {
		Set<String> chaves = emails.stream().map(AtividadeNoPortal::chave).filter(e -> !e.isEmpty())
			.collect(Collectors.toSet());
		if (chaves.isEmpty()) {
			return Map.of();
		}
		List<ContaPortal> ativas = contas.findByEmailIn(chaves).stream().filter(ContaPortal::isAtiva).toList();
		Map<Long, String> guardados = estados.findAllById(ativas.stream().map(ContaPortal::getId).toList()).stream()
			.collect(Collectors.toMap(EstadoPortal::getContaId, EstadoPortal::getDados));
		Map<String, Atividade> atividades = new HashMap<>();
		for (ContaPortal c : ativas) {
			atividades.put(c.getEmail(), new Atividade(c.getCriadaEm(), c.getUltimoAcesso(), ler(guardados.get(c.getId()))));
		}
		return atividades;
	}

	/** O JSON guardado pelo front. Estragado ou vazio: como se a pessoa ainda não tivesse mexido em nada. */
	Estado ler(String dados) {
		if (dados == null || dados.isBlank()) {
			return Estado.VAZIO;
		}
		try {
			Estado estado = json.readValue(dados, Estado.class);
			return estado == null ? Estado.VAZIO : estado;
		}
		catch (JacksonException e) {
			return Estado.VAZIO;
		}
	}

	private static <V> Map<String, V> semNulos(Map<String, V> mapa) {
		if (mapa == null) {
			return Map.of();
		}
		Map<String, V> limpo = new LinkedHashMap<>();
		mapa.forEach((chave, valor) -> {
			if (chave != null && valor != null) {
				limpo.put(chave, valor);
			}
		});
		return limpo;
	}

}
