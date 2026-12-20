package br.com.diagnosticolider.comunidade;

import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.NaoEncontradoException;
import br.com.diagnosticolider.conteudos.CatalogoService;
import br.com.diagnosticolider.convite.LideresSemEmpresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;

/**
 * Os líderes de uma empresa na comunidade de todos, na aba Desenvolvimento do painel do administrador: os números do
 * mês corrente, do dia 1º até agora (horário de Brasília), contando quem veio da empresa (ou sem empresa). Cada número
 * só a partir de 5 (abaixo disso, nulo: a tela mostra "menos de 5"); com menos de 5 líderes da empresa na comunidade,
 * nenhum número (nem as conversas, que diriam quanto 2 ou 3 pessoas escreveram); nunca textos, nomes ou denúncias.
 * Conta o que a moderação tirou do ar (são contagens, não textos).
 */
@Service
class NumerosDaComunidade {

	/** Quantos conteúdos mais conversados a seção mostra. */
	static final int CONTEUDOS = 5;

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	/**
	 * Os números da comunidade. lideres: quem aceitou os combinados; ativos: quem escreveu, respondeu ou reagiu no mês;
	 * conversas: os posts do mês, sem o ritual; sobreConteudos: os que falam de um conteúdo; perguntas: as perguntas ao
	 * mentor dos líderes da empresa no mês; respondidas: as que já têm resposta; conteudos: os mais conversados no mês,
	 * cada um com 5 conversas ou mais.
	 */
	record ComunidadeDaEmpresa(String mes, Integer lideres, Integer ativos, Integer conversas, Integer sobreConteudos,
			Integer perguntas, Integer respondidas, List<ConteudoConversado> conteudos) {
	}

	record ConteudoConversado(String nome, int conversas) {
	}

	/** O mês corrente: o nome ("dezembro de 2026") e o período, do dia 1º (incluso) até agora (exclusivo). */
	record Mes(String nome, Instant inicio, Instant fim) {
	}

	private final ConsultasDosNumeros numeros;

	private final CatalogoService catalogo;

	private final EmpresaRepository empresas;

	private final Clock clock;

	NumerosDaComunidade(ConsultasDosNumeros numeros, CatalogoService catalogo, EmpresaRepository empresas, Clock clock) {
		this.numeros = numeros;
		this.catalogo = catalogo;
		this.empresas = empresas;
		this.clock = clock;
	}

	/** Os números de todos os líderes do portal (o Desenvolvimento do painel). */
	@Transactional(readOnly = true)
	public ComunidadeDaEmpresa deTodos() {
		return doGrupo(ConsultasDosNumeros.TODOS);
	}

	/** Os números dos líderes de uma empresa ou, com {@link LideresSemEmpresa#GRUPO} (0), dos que vieram sem empresa. */
	@Transactional(readOnly = true)
	public ComunidadeDaEmpresa daEmpresa(long empresaId) {
		boolean semEmpresa = empresaId == LideresSemEmpresa.GRUPO;
		if (!semEmpresa && !empresas.existsById(empresaId)) {
			throw new NaoEncontradoException("Empresa não encontrada.");
		}
		return doGrupo(empresaId);
	}

	private ComunidadeDaEmpresa doGrupo(long grupo) {
		Mes mes = mes(clock.instant());
		Integer lideres = RegrasDaComunidade.contagem(numeros.lideres(grupo));
		if (lideres == null) {
			return new ComunidadeDaEmpresa(mes.nome(), null, null, null, null, null, null, List.of());
		}
		long[] conversas = numeros.conversas(grupo, mes.inicio(), mes.fim());
		long[] perguntas = numeros.perguntas(grupo, mes.inicio(), mes.fim());
		Map<String, Long> porConteudo = numeros.conversasPorConteudo(grupo, mes.inicio(), mes.fim(),
				RegrasDaComunidade.MINIMO_PARA_CONTAR);
		Map<String, String> nomes = porConteudo.isEmpty() ? Map.of() : catalogo.nomes(porConteudo.keySet());
		return new ComunidadeDaEmpresa(mes.nome(), lideres,
				RegrasDaComunidade.contagem(numeros.ativos(grupo, mes.inicio(), mes.fim())), RegrasDaComunidade.contagem(conversas[0]),
				RegrasDaComunidade.contagem(conversas[1]), RegrasDaComunidade.contagem(perguntas[0]),
				RegrasDaComunidade.contagem(perguntas[1]), maisConversados(porConteudo, nomes));
	}

	/** O mês de agora (horário de Brasília): do dia 1º, à meia-noite, até agora. */
	static Mes mes(Instant agora) {
		YearMonth mes = YearMonth.from(agora.atZone(Datas.FUSO));
		String nome = mes.getMonth().getDisplayName(TextStyle.FULL, PT_BR).toLowerCase(PT_BR) + " de " + mes.getYear();
		return new Mes(nome, mes.atDay(1).atStartOfDay(Datas.FUSO).toInstant(), agora);
	}

	/**
	 * Os conteúdos mais conversados: só os que têm 5 conversas ou mais e ainda estão no catálogo, do mais conversado ao
	 * menos (no empate, pelo nome), até 5.
	 */
	static List<ConteudoConversado> maisConversados(Map<String, Long> porConteudo, Map<String, String> nomes) {
		return porConteudo.entrySet()
			.stream()
			.filter(e -> e.getValue() >= RegrasDaComunidade.MINIMO_PARA_CONTAR && nomes.containsKey(e.getKey()))
			.map(e -> new ConteudoConversado(nomes.get(e.getKey()), Math.toIntExact(e.getValue())))
			.sorted(Comparator.comparingInt(ConteudoConversado::conversas)
				.reversed()
				.thenComparing(ConteudoConversado::nome, String.CASE_INSENSITIVE_ORDER))
			.limit(CONTEUDOS)
			.toList();
	}

}
