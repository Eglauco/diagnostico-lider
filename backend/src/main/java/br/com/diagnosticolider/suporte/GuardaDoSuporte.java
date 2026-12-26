package br.com.diagnosticolider.suporte;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.LongConsumer;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.diagnosticolider.arquivos.Armazenamento;
import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.suporte.Atendimento.Quem;
import tools.jackson.databind.json.JsonMapper;

/**
 * O prazo de guarda e a prova do registro. As imagens saem primeiro; a conversa inteira, com o registro dela, sai quando o prazo dela acaba
 * (Suporte, Ajustes). E, a cada noite, a última marca de cada corrente que andou no dia vai para fora do banco: num arquivo do dia, que nunca
 * muda, e no de cada corrente, com todas as noites dela, que é o que a conferência lê. Quem mudasse o registro inteiro no banco, refazendo as
 * marcas, ou tirasse as últimas linhas dele, ainda ficaria diferente desses arquivos.
 */
@Component
class GuardaDoSuporte {

	private static final Logger log = LoggerFactory.getLogger(GuardaDoSuporte.class);

	/** Se o servidor ficou parado numa noite, a seguinte faz as que faltam. */
	private static final int NOITES = 10;

	/** O arquivo de um dia. correntes: a última linha de cada uma ("número da linha:marca"). */
	record DoDia(LocalDate dia, Map<String, String> correntes) {
	}

	/** O arquivo de uma corrente. noites: a última linha dela em cada dia em que andou, também "número da linha:marca". */
	record DaCorrente(long corrente, Map<String, String> noites) {
	}

	private final BancoDoSuporte banco;

	private final JdbcClient consultas;

	private final RegistroDoSuporte registro;

	private final AjustesDoSuporte ajustes;

	private final Armazenamento armazenamento;

	private final JsonMapper json;

	private final TransactionTemplate transacao;

	private final Clock clock;

	GuardaDoSuporte(BancoDoSuporte banco, JdbcClient consultas, RegistroDoSuporte registro, AjustesDoSuporte ajustes, Armazenamento armazenamento,
			JsonMapper json, PlatformTransactionManager transacoes, Clock clock) {
		this.banco = banco;
		this.consultas = consultas;
		this.registro = registro;
		this.ajustes = ajustes;
		this.armazenamento = armazenamento;
		this.json = json;
		this.transacao = new TransactionTemplate(transacoes);
		this.clock = clock;
	}

	// ------------------------------------------------------------------ o prazo de guarda

	void limpar() {
		AjustesDoSuporte.Geral g = ajustes.geral();
		int imagens = cada(banco.comImagensVencidas(haMeses(g.guardaDasImagens())), this::semImagens);
		int conversas = cada(banco.vencidosDeVez(haMeses(g.guardaDaConversa())), this::deVez);
		if (imagens + conversas > 0) {
			log.info("Suporte: as imagens de {} atendimentos e {} atendimentos inteiros passaram do prazo de guarda", imagens, conversas);
		}
	}

	private Instant haMeses(int meses) {
		return ZonedDateTime.ofInstant(clock.instant(), Datas.FUSO).minusMonths(meses).toInstant();
	}

	private int cada(List<Long> ids, LongConsumer passo) {
		int feitos = 0;
		for (Long id : ids) {
			try {
				passo.accept(id);
				feitos++;
			}
			catch (RuntimeException e) {
				log.warn("O atendimento {} passou do prazo de guarda e não foi limpo; tenta de novo amanhã", id, e);
			}
		}
		return feitos;
	}

	/** O arquivo sai antes: se a S3 falhar, o banco ainda sabe o nome dele e a próxima noite tenta de novo. */
	private void semImagens(long id) {
		apagarArquivos(id);
		transacao.executeWithoutResult(s -> banco.travar(id).ifPresent(a -> {
			Instant agora = RegrasDoSuporte.agora(clock);
			registro.anotar(a, "IMAGENS_APAGADAS", Quem.SISTEMA, null, "o prazo de guarda acabou", agora);
			banco.salvar(a);
			banco.semImagens(id, agora);
		}));
	}

	private void deVez(long id) {
		apagarArquivos(id);
		transacao.executeWithoutResult(s -> banco.travar(id).filter(Atendimento::encerrado).ifPresent(a -> banco.apagarDeVez(id)));
		armazenamento.apagar(arquivo(id));
	}

	private void apagarArquivos(long id) {
		banco.imagens(id).forEach(chave -> armazenamento.apagar(ImagensDoSuporte.caminho(id, chave)));
	}

	// ------------------------------------------------------------------ a prova fora do banco

	/** Grava o que falta de cada noite. O arquivo do dia vai por último: sem ele, a próxima noite refaz as correntes que faltaram. */
	void provar() {
		LocalDate hoje = LocalDate.ofInstant(clock.instant(), Datas.FUSO);
		for (int i = NOITES; i >= 1; i--) {
			LocalDate dia = hoje.minusDays(i);
			if (armazenamento.ler(arquivo(dia)).isPresent()) {
				continue;
			}
			Map<String, String> correntes = ultimasDoDia(dia);
			correntes.forEach((corrente, marca) -> guardar(Long.parseLong(corrente), dia, marca));
			if (!correntes.isEmpty()) {
				armazenamento.gravar(arquivo(dia), json.writeValueAsBytes(new DoDia(dia, correntes)), "application/json");
			}
		}
	}

	/** O que já está guardado de uma noite nunca é trocado: se o banco mudou depois, a conferência é que conta. */
	private void guardar(long corrente, LocalDate dia, String marca) {
		Map<String, String> noites = guardadas(corrente);
		if (noites.putIfAbsent(dia.toString(), marca) == null) {
			armazenamento.gravar(arquivo(corrente), json.writeValueAsBytes(new DaCorrente(corrente, noites)), "application/json");
		}
	}

	private Map<String, String> guardadas(long corrente) {
		return new TreeMap<>(armazenamento.ler(arquivo(corrente)).map(bytes -> json.readValue(bytes, DaCorrente.class).noites()).orElse(Map.of()));
	}

	private Map<String, String> ultimasDoDia(LocalDate dia) {
		Map<String, String> correntes = new TreeMap<>();
		consultas.sql("""
				select distinct on (corrente) corrente, seq, esta from suporte_registro where quando >= :de and quando < :ate order by corrente, seq desc
				""")
			.param("de", BancoDoSuporte.data(dia.atStartOfDay(Datas.FUSO).toInstant()))
			.param("ate", BancoDoSuporte.data(dia.plusDays(1).atStartOfDay(Datas.FUSO).toInstant()))
			.query((rs, n) -> correntes.put(String.valueOf(rs.getLong("corrente")), marca(rs.getInt("seq"), rs.getBytes("esta"))))
			.list();
		return correntes;
	}

	/**
	 * Compara as linhas de uma corrente com o que foi guardado a cada noite. Vazio: tudo o que está lá continua aqui, igual (ou ainda não passou
	 * nenhuma noite). Com um número: a primeira linha que mudou, ou que sumiu, mesmo que tenha sido a última.
	 */
	Optional<Integer> diferente(long corrente, List<CorrenteDoRegistro.Linha> linhas) {
		Set<String> aqui = linhas.stream().map(l -> marca(l.seq(), l.esta())).collect(Collectors.toSet());
		return guardadas(corrente).values()
			.stream()
			.filter(guardada -> !aqui.contains(guardada))
			.map(guardada -> Integer.valueOf(guardada.substring(0, guardada.indexOf(':'))))
			.min(Comparator.naturalOrder());
	}

	private static String marca(int seq, byte[] esta) {
		return seq + ":" + HexFormat.of().formatHex(esta);
	}

	private static String arquivo(LocalDate dia) {
		return "suporte/registro/" + dia + ".json";
	}

	private static String arquivo(long corrente) {
		return "suporte/registro/atendimentos/" + corrente + ".json";
	}

}
