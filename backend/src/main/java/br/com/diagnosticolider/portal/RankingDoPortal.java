package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.diagnosticolider.compartilhado.Datas;
import br.com.diagnosticolider.compartilhado.RegraNegocioException;
import br.com.diagnosticolider.diagnostico.Diagnostico;
import br.com.diagnosticolider.diagnostico.DiagnosticoRepository;
import br.com.diagnosticolider.empresa.Empresa;
import br.com.diagnosticolider.empresa.EmpresaRepository;
import br.com.diagnosticolider.portal.ContasDosPontos.AulaConcluida;
import br.com.diagnosticolider.portal.ContasDosPontos.ConteudoDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.Tipo;

/**
 * O ranking do mês no Portal do Líder. Cada líder entra no ranking da empresa do diagnóstico mais recente
 * ou no dos líderes sem empresa, e vê só o Top 10 e a própria posição (a dos outros fora do Top 10 ninguém
 * vê). No Top 10, o nome só aparece para quem escolheu mostrar (começa desligado). Empresa com o ranking
 * desligado: o líder vê só os próprios pontos e créditos. Os pontos zeram todo mês; os créditos, não. O
 * Portal do Gestor não mostra nada disso.
 */
@Service
public class RankingDoPortal {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	/** Quantos aparecem no ranking. */
	static final int TOP = 10;

	/**
	 * O ranking como o líder vê. grupo: "empresa" ou "sem-empresa". ligado: falso quando a empresa ainda não
	 * ligou o ranking (sem participantes, Top 10, posição nem corte). acumulado: os pontos do mês no fim de
	 * cada dia, do dia 1 até hoje. corte: os pontos de quem está em 10º (nulo com menos de 10). proximo:
	 * quanto falta para passar quem está logo acima.
	 */
	public record Ranking(int ano, int mesNumero, String mes, String mesCurto, int hoje, int diasNoMes, String grupo,
			String nomeDoGrupo, boolean ligado, Integer participantes, List<Colocado> top, Voce voce, boolean mostrarNome,
			List<Lancamento> lancamentos, List<Integer> acumulado, Integer corte, Proximo proximo, Creditos creditos,
			List<Oportunidade> oportunidades, Regras regras) {
	}

	/** Alguém do Top 10. nome: o primeiro nome e a inicial ("Clara S."); nulo para quem não mostra o nome. */
	public record Colocado(int posicao, String nome, int pontos, boolean voce) {
	}

	/** Você no ranking (posição nula: ranking desligado ou fora do grupo). */
	public record Voce(Integer posicao, int pontos) {
	}

	public record Proximo(int posicao, int faltam) {
	}

	/** Os créditos: o saldo (de sempre) e os que entraram no mês. */
	public record Creditos(int saldo, int noMes) {
	}

	/** Uma conquista do mês: o dia, o tipo ("aula", "conteudo"…), o que mostrar e quanto valeu. */
	public record Lancamento(int dia, String tipo, String titulo, String detalhe, int pontos, Integer numero, Integer de) {
	}

	/** O que ainda dá para ganhar no mês: o tipo, o que fazer, quanto vale e o progresso (0 a 1, nulo sem barra). */
	public record Oportunidade(String tipo, String titulo, String detalhe, int pontos, Double progresso) {
	}

	/** Quanto vale cada conquista, o teto de aulas por dia e quantos pontos dão 1 crédito. */
	public record Regras(int certificado, int conteudo, int avaliacao, int aula, int aulasPorDia, int pontosPorCredito) {
	}

	private static final Regras REGRAS = new Regras(ContasDosPontos.VALE.get(Tipo.CERTIFICADO), ContasDosPontos.VALE.get(Tipo.CONTEUDO),
			ContasDosPontos.VALE.get(Tipo.AVALIACAO), ContasDosPontos.VALE.get(Tipo.AULA), ContasDosPontos.AULAS_POR_DIA,
			ContasDosPontos.PONTOS_POR_CREDITO);

	private final PontosDoLider pontosDoLider;

	private final PontoPortalRepository pontos;

	private final ContaPortalRepository contas;

	private final DiagnosticoRepository diagnosticos;

	private final CertificadosDoPortal certificados;

	private final SaldoDeCreditos saldoDeCreditos;

	private final EmpresaRepository empresas;

	private final Clock clock;

	RankingDoPortal(PontosDoLider pontosDoLider, PontoPortalRepository pontos, ContaPortalRepository contas,
			DiagnosticoRepository diagnosticos, CertificadosDoPortal certificados, SaldoDeCreditos saldoDeCreditos,
			EmpresaRepository empresas, Clock clock) {
		this.saldoDeCreditos = saldoDeCreditos;
		this.empresas = empresas;
		this.pontosDoLider = pontosDoLider;
		this.pontos = pontos;
		this.contas = contas;
		this.diagnosticos = diagnosticos;
		this.certificados = certificados;
		this.clock = clock;
	}

	@Transactional
	public Ranking doLider(PortalService.Pessoa pessoa) {
		if (!pessoa.lider() && !pessoa.equipe()) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "O ranking é dos líderes que fizeram o diagnóstico.");
		}
		PontosDoLider.Conferencia conferencia = pontosDoLider.conferir(pessoa.contaId())
			.orElseThrow(() -> RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "Esta conta não está ativa."));
		Instant agora = clock.instant();
		LocalDate hoje = agora.atZone(Datas.FUSO).toLocalDate();
		YearMonth mes = YearMonth.from(hoje);
		Instant inicio = mes.atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		Instant fim = mes.plusMonths(1).atDay(1).atStartOfDay(Datas.FUSO).toInstant();

		Empresa empresa = pessoa.equipe() && pessoa.visao() != null ? empresaDaVisao(pessoa.visao())
				: empresaDoLider(pessoa.email());
		boolean ligado = empresa == null || empresa.isRankingLigado();
		boolean mostrarNome = contas.findById(pessoa.contaId()).map(ContaPortal::isNomeNoRanking).orElse(false);

		List<PontoPortal> meus = pontos.findByContaIdOrderByGanhoEmAscIdAsc(pessoa.contaId());
		List<PontoPortal> doMes = meus.stream().filter(p -> !p.getGanhoEm().isBefore(inicio) && p.getGanhoEm().isBefore(fim)).toList();
		int noMes = doMes.stream().mapToInt(PontoPortal::getPontos).sum();

		Integer participantes = null;
		List<Colocado> top = List.of();
		Integer posicao = null;
		Integer corte = null;
		Proximo proximo = null;
		if (ligado) {
			List<Linha> linhas = pontos.colocados(inicio, fim, empresa == null ? 0 : empresa.getId())
				.stream()
				.map(r -> new Linha(((Number) r[0]).longValue(), (String) r[1], Boolean.TRUE.equals(r[2]), ((Number) r[3]).intValue()))
				.toList();
			participantes = linhas.size();
			List<Colocado> lista = new ArrayList<>();
			for (int i = 0; i < linhas.size(); i++) {
				Linha l = linhas.get(i);
				boolean voce = l.conta() == pessoa.contaId().longValue();
				if (voce) {
					posicao = i + 1;
				}
				if (i < TOP) {
					lista.add(new Colocado(i + 1, l.nomeNoRanking() ? nomeCurto(l.nome()) : null, l.pontos(), voce));
				}
			}
			top = List.copyOf(lista);
			corte = linhas.size() >= TOP ? linhas.get(TOP - 1).pontos() : null;
			if (posicao != null && posicao > 1) {
				Linha acima = linhas.get(posicao - 2);
				proximo = new Proximo(posicao - 1, acima.pontos() - noMes + REGRAS.aula());
			}
		}

		List<Lancamento> lancamentos = doMes.stream()
			.map(p -> new Lancamento(ContasDosPontos.diaDoMes(p.getGanhoEm()), p.getTipo().name().toLowerCase(Locale.ROOT), p.getTitulo(),
					p.getDetalhe(), p.getPontos(), p.getAulaNumero(), p.getAulasNoConteudo()))
			.toList();
		List<Integer> acumulado = new ArrayList<>();
		int soma = 0;
		for (int dia = 1; dia <= hoje.getDayOfMonth(); dia++) {
			int d = dia;
			soma += lancamentos.stream().filter(l -> l.dia() == d).mapToInt(Lancamento::pontos).sum();
			acumulado.add(soma);
		}

		String mesCurto = mes.getMonth().getDisplayName(TextStyle.SHORT, PT_BR).replace(".", "");
		return new Ranking(mes.getYear(), mes.getMonthValue(), mes.getMonth().getDisplayName(TextStyle.FULL, PT_BR), mesCurto,
				hoje.getDayOfMonth(), mes.lengthOfMonth(), empresa == null ? "sem-empresa" : "empresa",
				empresa == null ? "Líderes sem empresa" : empresa.getNome(), ligado, participantes, top,
				noMes > 0 ? new Voce(posicao, noMes) : null, mostrarNome, lancamentos, List.copyOf(acumulado), corte, proximo,
				new Creditos(saldoDeCreditos.saldo(pessoa.contaId()), noMes / ContasDosPontos.PONTOS_POR_CREDITO),
				oportunidades(pessoa, conferencia, noMes), REGRAS);
	}

	/**
	 * Uma posição no ranking de um grupo, para o painel e o Portal do Gestor (que veem o nome de todos).
	 * nomeNoRanking: o líder mostra o nome aos colegas no Top 10.
	 */
	public record Colocacao(int posicao, long contaId, String nome, boolean nomeNoRanking, int pontos, String email) {
	}

	/**
	 * O ranking inteiro de um grupo num mês, na ordem: mais pontos primeiro e, no empate, quem chegou antes.
	 * empresa: o id da empresa ou 0 para os líderes sem empresa. Fora: a equipe do painel e os gestores.
	 */
	@Transactional(readOnly = true)
	public List<Colocacao> colocacoes(long empresa, YearMonth mes) {
		Instant inicio = mes.atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		Instant fim = mes.plusMonths(1).atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		List<Object[]> linhas = pontos.colocados(inicio, fim, empresa);
		List<Colocacao> lista = new ArrayList<>();
		for (int i = 0; i < linhas.size(); i++) {
			Object[] r = linhas.get(i);
			lista.add(new Colocacao(i + 1, ((Number) r[0]).longValue(), (String) r[1], Boolean.TRUE.equals(r[2]), ((Number) r[3]).intValue(),
					(String) r[5]));
		}
		return List.copyOf(lista);
	}

	/** O primeiro mês do ranking (os pontos contam a partir dele). */
	public static YearMonth primeiroMes() {
		return YearMonth.from(ContasDosPontos.INICIO);
	}

	/** Mostrar (ou esconder) o nome no Top 10. */
	@Transactional
	public void mostrarNome(PortalService.Pessoa pessoa, boolean mostrar) {
		contas.findById(pessoa.contaId()).ifPresent(c -> c.mostrarNomeNoRanking(mostrar));
	}

	private record Linha(long conta, String nome, boolean nomeNoRanking, int pontos) {
	}

	/**
	 * A empresa do diagnóstico mais recente que vale (o que não foi trocado por outra resposta), como no portal. Nula:
	 * sem empresa. A comunidade do líder segue a mesma regra.
	 */
	@Transactional(readOnly = true)
	public Empresa empresaDoLider(String email) {
		List<Diagnostico> feitos = diagnosticos.concluidosDoEmail(email);
		Diagnostico ultimo = feitos.stream()
			.filter(d -> d.getSubstituidoPor() == null)
			.findFirst()
			.orElse(feitos.isEmpty() ? null : feitos.getFirst());
		return ultimo == null ? null : ultimo.getEmpresa();
	}

	/**
	 * A empresa que a equipe do painel escolheu ver: o ranking dela, como os líderes de lá veem (a equipe não entra na
	 * lista). Nula: os líderes sem empresa.
	 */
	private Empresa empresaDaVisao(PortalService.Visao visao) {
		return visao.empresaId() == null ? null : empresas.findById(visao.empresaId()).orElse(null);
	}

	/** "Clara Martins Souza" vira "Clara S."; um nome só fica como está. */
	static String nomeCurto(String nome) {
		String[] partes = nome == null ? new String[0] : nome.strip().split("\\s+");
		if (partes.length == 0 || partes[0].isEmpty()) {
			return "Líder";
		}
		if (partes.length == 1) {
			return partes[0];
		}
		String ultimo = partes[partes.length - 1];
		return partes[0] + " " + ultimo.substring(0, ultimo.offsetByCodePoints(0, 1)).toUpperCase(PT_BR) + ".";
	}

	/**
	 * O que ainda dá para ganhar, até três: o certificado pronto para emitir, o conteúdo mais perto do fim e
	 * a avaliação que falta. Sem nada disso: a primeira aula e um conteúdo inteiro.
	 */
	private List<Oportunidade> oportunidades(PortalService.Pessoa pessoa, PontosDoLider.Conferencia c, int noMes) {
		List<Oportunidade> lista = new ArrayList<>();
		CertificadosDoPortal.DaPessoa dosCertificados = certificados.daPessoa(pessoa);
		dosCertificados.certificados()
			.stream()
			.filter(cert -> cert.codigo() == null)
			.findFirst()
			.ifPresent(cert -> lista.add(new Oportunidade("certificado", "Certificado de " + cert.nome(),
					cert.avaliado() ? "As avaliações já estão aprovadas: é só emitir." : "Você concluiu o conteúdo: é só emitir.",
					REGRAS.certificado(), 1.0)));

		conteudoMaisPerto(c).ifPresent(lista::add);

		dosCertificados.pendentes()
			.stream()
			.filter(p -> !p.faltam().isEmpty())
			.findFirst()
			.ifPresent(p -> lista.add(new Oportunidade("avaliacao", "Avaliação de " + p.nome(),
					"Módulo " + p.faltam().getFirst().modulo() + ". A nota 7 aprova.", REGRAS.avaliacao(), null)));

		if (noMes == 0 && lista.size() < 3) {
			lista.add(new Oportunidade("aula", "Sua primeira aula do mês", "Coloca você no ranking deste mês.", REGRAS.aula(), null));
		}
		if (lista.stream().noneMatch(o -> o.tipo().equals("conteudo")) && lista.size() < 3) {
			lista.add(new Oportunidade("conteudo", "Um conteúdo inteiro", "Do começo ao fim, com todas as aulas.", REGRAS.conteudo(), null));
		}
		return List.copyOf(lista.subList(0, Math.min(3, lista.size())));
	}

	/**
	 * O conteúdo começado e ainda não concluído com menos aulas para acabar (no empate, o visto por último):
	 * as aulas que faltam e o conteúdo.
	 */
	private static Optional<Oportunidade> conteudoMaisPerto(PontosDoLider.Conferencia c) {
		record Perto(ConteudoDoCatalogo conteudo, int feitas, int faltam, long quando) {
		}
		List<Perto> candidatos = new ArrayList<>();
		c.progresso().forEach((slug, p) -> {
			ConteudoDoCatalogo conteudo = c.catalogo().get(slug);
			if (conteudo == null || conteudo.aulas().isEmpty() || p.dataDaConclusao() != null) {
				return;
			}
			Set<String> feitas = new HashSet<>();
			for (AulaConcluida a : c.aulas()) {
				if (a.conteudo().equals(slug)) {
					feitas.add(a.aula().id());
				}
			}
			int total = conteudo.aulas().size();
			int faltam = total - feitas.size();
			if (faltam > 0) {
				candidatos.add(new Perto(conteudo, feitas.size(), faltam, p.quando() == null ? 0 : p.quando()));
			}
		});
		return candidatos.stream()
			.min(Comparator.comparingInt(Perto::faltam).thenComparing(Comparator.comparingLong(Perto::quando).reversed()))
			.map(p -> new Oportunidade("conteudo", "Terminar " + p.conteudo().nome(),
					(p.faltam() == 1 ? "Falta 1 aula: " + REGRAS.aula() + " pela aula"
							: "Faltam " + p.faltam() + " aulas: " + p.faltam() * REGRAS.aula() + " pelas aulas")
							+ " e " + REGRAS.conteudo() + " pelo conteúdo.",
					p.faltam() * REGRAS.aula() + REGRAS.conteudo(), (double) p.feitas() / (p.feitas() + p.faltam())));
	}

}
