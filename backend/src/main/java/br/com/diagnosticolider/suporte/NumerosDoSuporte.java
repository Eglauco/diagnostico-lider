package br.com.diagnosticolider.suporte;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.suporte.HorarioDoSuporte.Intervalo;
import br.com.diagnosticolider.suporte.SuporteDtos.Avaliacoes;
import br.com.diagnosticolider.suporte.SuporteDtos.NaHora;
import br.com.diagnosticolider.suporte.SuporteDtos.NoDia;
import br.com.diagnosticolider.suporte.SuporteDtos.Numeros;
import br.com.diagnosticolider.suporte.SuporteDtos.Placar;
import br.com.diagnosticolider.suporte.SuporteDtos.PorAssunto;
import br.com.diagnosticolider.suporte.SuporteDtos.PorPessoa;
import br.com.diagnosticolider.suporte.SuporteDtos.Tempos;

/**
 * Os números do Suporte num período. Os tempos são o do meio e o de quase todos (nunca a média, que um caso ruim distorce), e as notas aparecem
 * inteiras: um NPS de poucas respostas engana.
 */
@Component
class NumerosDoSuporte {

	private static final int DIAS_NO_MAXIMO = 366;

	/** Antes disso, a porcentagem de acertos da espera não diz nada. */
	private static final int MINIMO_DA_CONTA = 5;

	private static final int POUCAS = 50;

	/** O meio (mediana) e o de 9 em cada 10 de uma coluna, com o filtro. */
	private static String tempos(String nome, String coluna, String filtro) {
		return "percentile_cont(array[0.5, 0.9]) within group (order by " + coluna + ") filter (where " + coluna + " is not null and " + filtro + ") as " + nome;
	}

	private final JdbcClient banco;

	private final AjustesDoSuporte ajustes;

	private final EquipeDoSuporte equipe;

	NumerosDoSuporte(JdbcClient banco, AjustesDoSuporte ajustes, EquipeDoSuporte equipe) {
		this.banco = banco;
		this.ajustes = ajustes;
		this.equipe = equipe;
	}

	@Transactional(readOnly = true)
	public Numeros doPeriodo(LocalDate de, LocalDate ate) {
		if (de == null || ate == null || ate.isBefore(de)) {
			throw ErrosDoSuporte.invalido("Escolha o começo e o fim do período.", "de");
		}
		long dias = ChronoUnit.DAYS.between(de, ate) + 1;
		if (dias > DIAS_NO_MAXIMO) {
			throw ErrosDoSuporte.invalido("Escolha um período de até um ano.", "de");
		}
		return new Numeros(de, ate, placar(de, ate), placar(de.minusDays(dias), de.minusDays(1)), avaliacoes(de, ate), porDia(de, ate), porHora(de, ate),
				assuntos(de, ate), pessoas(de, ate));
	}

	// ------------------------------------------------------------------ o placar

	private JdbcClient.StatementSpec noPeriodo(String sql, LocalDate de, LocalDate ate) {
		return banco.sql(sql).param("de", BancoDoSuporte.data(comeco(de))).param("ate", BancoDoSuporte.data(comeco(ate.plusDays(1))));
	}

	private static Instant comeco(LocalDate dia) {
		return dia.atStartOfDay(Datas.FUSO).toInstant();
	}

	private Placar placar(LocalDate de, LocalDate ate) {
		return noPeriodo("""
				select count(*) filter (where abriu) as abertos, count(*) filter (where abriu and recado) as recados,
				       count(*) filter (where abriu and origem = 'APP') as pelo_app, count(*) filter (where encerrou) as encerrados,
				       count(*) filter (where encerrou and fim = 'RESOLVIDO') as resolvidos, count(*) filter (where encerrou and fim = 'NAO_RESOLVIDO') as nao_resolvidos,
				       count(*) filter (where encerrou and fim = 'INATIVIDADE') as sem_resposta, count(*) filter (where encerrou and fim = 'DESISTENCIA') as desistencias,
				       count(*) filter (where encerrou and reaberturas > 0) as reabertos,
				       count(*) filter (where abriu and conta_certa is not null) as com_conta,
				       count(*) filter (where abriu and conta_certa) as conta_certa,
				\s""" + tempos("espera", "espera", "abriu and not recado") + ", " + tempos("resposta", "resposta", "abriu and not recado") + ", "
				+ tempos("conversa", "conversa", "encerrou and conversa > 0") + """
				\s  from (select a.*, aberto_em >= :de and aberto_em < :ate as abriu,
				                 coalesce(encerrado_em >= :de and encerrado_em < :ate, false) as encerrou
				            from suporte_atendimento a
				           where not teste and (aberto_em >= :de and aberto_em < :ate or encerrado_em >= :de and encerrado_em < :ate)) u
				""", de, ate)
			.query((rs, n) -> new Placar(rs.getInt("abertos"), rs.getInt("recados"), rs.getInt("pelo_app"), rs.getInt("encerrados"), rs.getInt("resolvidos"),
					rs.getInt("nao_resolvidos"), rs.getInt("sem_resposta"), rs.getInt("desistencias"), rs.getInt("reabertos"), tempos(rs, "espera"),
					tempos(rs, "resposta"), tempos(rs, "conversa"),
					rs.getInt("com_conta") < MINIMO_DA_CONTA ? null : Math.round(100f * rs.getInt("conta_certa") / rs.getInt("com_conta"))))
			.single();
	}

	private static Tempos tempos(ResultSet rs, String coluna) throws SQLException {
		var lista = rs.getArray(coluna);
		if (lista == null) {
			return null;
		}
		Double[] valores = (Double[]) lista.getArray();
		if (valores.length < 2 || valores[0] == null) {
			return null;
		}
		int meio = (int) Math.round(valores[0]);
		int quase = (int) Math.round(valores[1]);
		return new Tempos(meio, ContaDaEspera.tempo(meio), quase, ContaDaEspera.tempo(quase));
	}

	// ------------------------------------------------------------------ as avaliações

	private Avaliacoes avaliacoes(LocalDate de, LocalDate ate) {
		Map<Integer, Integer> porNota = new HashMap<>();
		int[] resolveu = new int[3];
		noPeriodo("""
				select v.nota, v.resolveu from suporte_atendimento a
				  join lateral (select * from suporte_avaliacao x where x.atendimento_id = a.id order by x.numero desc limit 1) v on true
				 where not a.teste and a.encerrado_em >= :de and a.encerrado_em < :ate
				""", de, ate).query((rs, n) -> {
			Integer nota = BancoDoSuporte.inteiro(rs, "nota");
			if (nota != null) {
				porNota.merge(nota, 1, Integer::sum);
			}
			String r = rs.getString("resolveu");
			if (r != null) {
				resolveu["SIM".equals(r) ? 0 : "EM_PARTE".equals(r) ? 1 : 2]++;
			}
			return n;
		}).list();
		int atendidos = noPeriodo("""
				select count(*) from suporte_atendimento where not teste and assumido_em is not null and encerrado_em >= :de and encerrado_em < :ate
				""", de, ate).query(Integer.class).single();
		return contar(atendidos, porNota, resolveu[0], resolveu[1], resolveu[2]);
	}

	/** A conta do NPS: a parte de quem deu 9 e 10 menos a de quem deu de 0 a 6. */
	static Avaliacoes contar(int atendidos, Map<Integer, Integer> porNota, int sim, int emParte, int nao) {
		List<Integer> notas = new ArrayList<>();
		int responderam = 0;
		int soma = 0;
		int promotores = 0;
		int detratores = 0;
		for (int nota = 0; nota <= 10; nota++) {
			int quantas = porNota.getOrDefault(nota, 0);
			notas.add(quantas);
			responderam += quantas;
			soma += nota * quantas;
			promotores += nota >= 9 ? quantas : 0;
			detratores += nota <= 6 ? quantas : 0;
		}
		Double media = responderam == 0 ? null : Math.round(10.0 * soma / responderam) / 10.0;
		Integer nps = responderam < RegrasDoSuporte.NOTAS_PARA_O_NPS ? null : (int) Math.round(100.0 * (promotores - detratores) / responderam);
		return new Avaliacoes(atendidos, responderam, media, nps, promotores, responderam - promotores - detratores, detratores, notas,
				responderam > 0 && responderam < POUCAS, sim, emParte, nao);
	}

	// ------------------------------------------------------------------ quando e sobre o quê

	private List<NoDia> porDia(LocalDate de, LocalDate ate) {
		Map<LocalDate, Integer> abertos = contarPorDia("aberto_em", de, ate);
		Map<LocalDate, Integer> encerrados = contarPorDia("encerrado_em", de, ate);
		return de.datesUntil(ate.plusDays(1)).map(dia -> new NoDia(dia, abertos.getOrDefault(dia, 0), encerrados.getOrDefault(dia, 0))).toList();
	}

	private Map<LocalDate, Integer> contarPorDia(String coluna, LocalDate de, LocalDate ate) {
		Map<LocalDate, Integer> dias = new HashMap<>();
		noPeriodo("select cast(" + coluna + " at time zone 'America/Sao_Paulo' as date) as dia, count(*) as quantos from suporte_atendimento where not teste and "
				+ coluna + " >= :de and " + coluna + " < :ate group by 1", de, ate)
			.query((rs, n) -> dias.put(rs.getObject("dia", LocalDate.class), rs.getInt("quantos")))
			.list();
		return dias;
	}

	/**
	 * As 168 horas da semana: onde os pedidos caem fora do horário aparece se vale atender mais cedo ou até mais tarde. Fora do horário é o que
	 * estava valendo quando a pessoa pediu: mudar a tabela hoje não muda o passado.
	 */
	private List<NaHora> porHora(LocalDate de, LocalDate ate) {
		Map<Integer, int[]> quantos = new HashMap<>();
		noPeriodo("""
				select cast(extract(isodow from aberto_em at time zone 'America/Sao_Paulo') as int) as dia,
				       cast(extract(hour from aberto_em at time zone 'America/Sao_Paulo') as int) as hora, count(*) as quantos,
				       count(*) filter (where not na_hora) as fora
				  from suporte_atendimento where not teste and aberto_em >= :de and aberto_em < :ate group by 1, 2
				""", de, ate)
			.query((rs, n) -> quantos.put(rs.getInt("dia") * 24 + rs.getInt("hora"), new int[] { rs.getInt("quantos"), rs.getInt("fora") }))
			.list();
		HorarioDoSuporte horario = ajustes.horario();
		List<NaHora> horas = new ArrayList<>();
		for (int dia = 1; dia <= 7; dia++) {
			List<Intervalo> intervalos = horario.semana().getOrDefault(DayOfWeek.of(dia), List.of());
			for (int hora = 0; hora < 24; hora++) {
				int meio = hora * 60 + 30;
				int[] q = quantos.getOrDefault(dia * 24 + hora, new int[2]);
				horas.add(new NaHora(dia, hora, q[0], q[1], intervalos.stream().anyMatch(i -> i.abre() <= meio && meio < i.fecha())));
			}
		}
		return horas;
	}

	/** Pelo nome que estava no atendimento: um assunto que saiu do ar continua na conta. */
	private List<PorAssunto> assuntos(LocalDate de, LocalDate ate) {
		return noPeriodo("""
				select coalesce(assunto, 'Sem assunto') as nome, count(*) as abertos, count(*) filter (where fim <> 'DESISTENCIA') as conversas,
				       count(*) filter (where fim = 'RESOLVIDO') as resolvidos
				  from suporte_atendimento where not teste and aberto_em >= :de and aberto_em < :ate group by 1 order by 2 desc, 1
				""", de, ate)
			.query((rs, n) -> new PorAssunto(rs.getString("nome"), rs.getInt("abertos"), rs.getInt("conversas"), rs.getInt("resolvidos")))
			.list();
	}

	// ------------------------------------------------------------------ cada pessoa

	private record Notas(int quantas, double media) {
	}

	/** A nota é de quem estava com a conversa quando ela foi dada: se depois outra pessoa a continuou, cada uma fica com o que é seu. */
	private List<PorPessoa> pessoas(LocalDate de, LocalDate ate) {
		Map<Long, Notas> dadas = new HashMap<>();
		noPeriodo("""
				select v.atendente_id as quem, count(*) as notas, avg(v.nota) as media from suporte_atendimento a
				  join lateral (select * from suporte_avaliacao x where x.atendimento_id = a.id order by x.numero desc limit 1) v on true
				 where not a.teste and v.atendente_id is not null and v.nota is not null and a.encerrado_em >= :de and a.encerrado_em < :ate group by 1
				""", de, ate).query((rs, n) -> dadas.put(rs.getLong("quem"), new Notas(rs.getInt("notas"), rs.getDouble("media")))).list();
		Map<Long, PorPessoa> porId = new HashMap<>();
		Map<Long, EquipeDoSuporte.Atendente> usuarios = CartoesDoSuporte.porId(equipe.usuarios());
		noPeriodo("select coalesce(a.atendente_id, a.preferido_id) as quem, count(*) as atendidos, " + tempos("resposta", "a.resposta", "not a.recado") + ", "
				+ tempos("conversa", "a.conversa", "a.conversa > 0") + """
				\s from suporte_atendimento a
				 where not a.teste and coalesce(a.atendente_id, a.preferido_id) is not null and a.encerrado_em >= :de and a.encerrado_em < :ate group by 1
				""", de, ate).query((rs, n) -> {
			EquipeDoSuporte.Atendente u = usuarios.get(rs.getLong("quem"));
			if (u != null) {
				porId.put(u.id(), pessoa(u, rs.getInt("atendidos"), tempos(rs, "resposta"), tempos(rs, "conversa"), dadas.get(u.id())));
			}
			return n;
		}).list();
		// Quem ganhou uma nota numa conversa que terminou com outra pessoa também aparece.
		dadas.keySet().stream().map(usuarios::get).filter(Objects::nonNull).forEach(u -> porId.computeIfAbsent(u.id(), id -> pessoa(u, 0, null, null, dadas.get(id))));
		return equipe.usuarios().stream().map(u -> porId.get(u.id())).filter(Objects::nonNull).toList();
	}

	private static PorPessoa pessoa(EquipeDoSuporte.Atendente u, int atendidos, Tempos resposta, Tempos conversa, Notas notas) {
		int quantas = notas == null ? 0 : notas.quantas();
		Double media = quantas < RegrasDoSuporte.NOTAS_PARA_O_DA_PESSOA ? null : Math.round(10 * notas.media()) / 10.0;
		return new PorPessoa(u.id(), u.nomeNoPainel(), RetratoDaMesa.colega(u, 0).foto(), atendidos, resposta, conversa, quantas, media);
	}

}
