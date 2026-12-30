package br.com.diagnosticolider.portal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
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
import br.com.diagnosticolider.portal.ContasDosPontos.AulaConcluida;
import br.com.diagnosticolider.portal.ContasDosPontos.ConteudoDoCatalogo;
import br.com.diagnosticolider.portal.ContasDosPontos.Tipo;

/**
 * O ranking do Portal do Líder, o do mês e o do ano: um só para todos os líderes do portal (desde 19/12/2026), sem
 * empresa (desde 20/12/2026). Cada líder vê só o Top 10 e a própria posição (a dos outros fora do Top 10 ninguém vê).
 * No Top 10 aparecem o primeiro nome e a inicial do sobrenome, com o link para o perfil na comunidade; quem desligar a
 * chave aparece só com as iniciais ("J. R."). A chave vem ligada desde 20/12/2026 (V49). O portal não mostra a empresa
 * de ninguém. O mês zera todo mês e o ano, em 1º de janeiro. No empate, fica à frente quem chegou antes aos pontos (a
 * última conquista do período mais cedo), o que deixa cada posição sem dúvida para uma premiação futura. Nenhuma empresa
 * vê o ranking; só a equipe do painel. Os créditos (que vêm dos pontos e não zeram) ficam só na Loja desde 20/12/2026,
 * para não misturar a competição com a moeda.
 */
@Service
public class RankingDoPortal {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	/** Quantos aparecem no ranking. */
	static final int TOP = 10;

	/**
	 * O ranking como o líder vê. acumulado: os pontos do mês no fim de cada dia, do dia 1 até hoje. corte: os pontos de
	 * quem está em 10º (nulo com menos de 10). proximo: quanto falta para passar quem está logo acima.
	 */
	public record Ranking(int ano, int mesNumero, String mes, String mesCurto, int hoje, int diasNoMes,
			Integer participantes, List<Colocado> top, Voce voce, boolean mostrarNome,
			List<Lancamento> lancamentos, List<Integer> acumulado, Integer corte, Proximo proximo,
			List<Oportunidade> oportunidades, Regras regras, Placar anual) {
	}

	/**
	 * O ranking do ano do calendário (de 1º de janeiro até hoje; zera na virada). participantes: quem pontuou no ano. voce:
	 * nulo antes do primeiro ponto do ano. corte e proximo como no mês.
	 */
	public record Placar(int ano, int participantes, List<Colocado> top, Voce voce, Integer corte, Proximo proximo) {
	}

	/**
	 * Alguém do Top 10. nome: com o nome ligado, o primeiro nome e a inicial ("Clara S."); desligado, só as iniciais
	 * ("C. S."). perfil: o código do perfil na comunidade, só com o nome ligado e um perfil que os outros veem (nulo sem
	 * isso). foto: o endereço da foto desse perfil (nulo sem foto).
	 */
	public record Colocado(int posicao, String nome, boolean comNome, int pontos, boolean voce, String perfil, String foto) {
	}

	/** Você no ranking (posição nula: fora do ranking, como a equipe do painel e os gestores). */
	public record Voce(Integer posicao, int pontos) {
	}

	public record Proximo(int posicao, int faltam) {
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

	private final CertificadosDoPortal certificados;

	private final Clock clock;

	RankingDoPortal(PontosDoLider pontosDoLider, PontoPortalRepository pontos, ContaPortalRepository contas,
			CertificadosDoPortal certificados, Clock clock) {
		this.pontosDoLider = pontosDoLider;
		this.pontos = pontos;
		this.contas = contas;
		this.certificados = certificados;
		this.clock = clock;
	}

	@Transactional
	public Ranking doLider(PortalService.Pessoa pessoa) {
		if (!pessoa.lider() && !pessoa.equipe()) {
			throw RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "O ranking é dos líderes.");
		}
		PontosDoLider.Conferencia conferencia = pontosDoLider.conferir(pessoa.contaId())
			.orElseThrow(() -> RegraNegocioException.comStatus(HttpStatus.FORBIDDEN, "Esta conta não está ativa."));
		Instant agora = clock.instant();
		LocalDate hoje = agora.atZone(Datas.FUSO).toLocalDate();
		YearMonth mes = YearMonth.from(hoje);
		Instant inicio = mes.atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		Instant fim = mes.plusMonths(1).atDay(1).atStartOfDay(Datas.FUSO).toInstant();

		ContaPortal conta = contas.findById(pessoa.contaId()).orElse(null);
		boolean mostrarNome = conta != null && conta.isNomeNoRanking();

		List<PontoPortal> meus = pontos.findByContaIdOrderByGanhoEmAscIdAsc(pessoa.contaId());
		List<PontoPortal> doMes = meus.stream().filter(p -> !p.getGanhoEm().isBefore(inicio) && p.getGanhoEm().isBefore(fim)).toList();
		int noMes = doMes.stream().mapToInt(PontoPortal::getPontos).sum();

		Contagem doMesTodo = contar(inicio, fim, pessoa, noMes);

		Year ano = Year.from(hoje);
		Instant inicioDoAno = ano.atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		Instant fimDoAno = ano.plusYears(1).atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		int noAno = meus.stream()
			.filter(p -> !p.getGanhoEm().isBefore(inicioDoAno) && p.getGanhoEm().isBefore(fimDoAno))
			.mapToInt(PontoPortal::getPontos)
			.sum();
		Contagem doAno = contar(inicioDoAno, fimDoAno, pessoa, noAno);
		Placar anual = new Placar(ano.getValue(), doAno.participantes(), doAno.top(),
				noAno > 0 ? new Voce(doAno.posicao(), noAno) : null, doAno.corte(), doAno.proximo());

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
				hoje.getDayOfMonth(), mes.lengthOfMonth(), doMesTodo.participantes(), doMesTodo.top(),
				noMes > 0 ? new Voce(doMesTodo.posicao(), noMes) : null, mostrarNome, lancamentos, List.copyOf(acumulado),
				doMesTodo.corte(), doMesTodo.proximo(), oportunidades(pessoa, conferencia, noMes), REGRAS, anual);
	}

	/** Um período contado: quantos pontuaram, a sua posição (nula: fora), o Top 10, o corte do 10º e o próximo acima. */
	private record Contagem(int participantes, Integer posicao, List<Colocado> top, Integer corte, Proximo proximo) {
	}

	/** O ranking de um período (o mês ou o ano), visto por quem tem {@code meus} pontos nele. */
	private Contagem contar(Instant inicio, Instant fim, PortalService.Pessoa pessoa, int meus) {
		List<Linha> linhas = pontos.colocados(inicio, fim, pessoa.teste()).stream().map(RankingDoPortal::linha).toList();
		Integer posicao = null;
		List<Colocado> lista = new ArrayList<>();
		for (int i = 0; i < linhas.size(); i++) {
			Linha l = linhas.get(i);
			boolean voce = l.conta() == pessoa.contaId();
			if (voce) {
				posicao = i + 1;
			}
			if (i < TOP) {
				lista.add(colocado(i + 1, l, voce));
			}
		}
		Integer corte = linhas.size() >= TOP ? linhas.get(TOP - 1).pontos() : null;
		Proximo proximo = null;
		if (posicao != null && posicao > 1) {
			Linha acima = linhas.get(posicao - 2);
			proximo = new Proximo(posicao - 1, acima.pontos() - meus + REGRAS.aula());
		}
		return new Contagem(linhas.size(), posicao, List.copyOf(lista), corte, proximo);
	}

	private static Linha linha(Object[] r) {
		return new Linha(((Number) r[0]).longValue(), (String) r[1], Boolean.TRUE.equals(r[2]), ((Number) r[3]).intValue(),
				(String) r[6], (String) r[7]);
	}

	/** Como alguém do Top 10 aparece: o nome curto e o perfil, ou só as iniciais. */
	static Colocado colocado(int posicao, Linha l, boolean voce) {
		if (!l.nomeNoRanking()) {
			return new Colocado(posicao, iniciais(l.nome()), false, l.pontos(), voce, null, null);
		}
		String foto = l.perfil() == null || l.foto() == null ? null
				: "/api/portal/comunidade/lideres/" + l.perfil() + "/foto/" + l.foto() + "/" + PerfilDoPortal.LARGURAS_DA_FOTO.getFirst() + ".jpg";
		return new Colocado(posicao, nomeCurto(l.nome()), true, l.pontos(), voce, l.perfil(), foto);
	}

	/**
	 * Uma posição no ranking de todos, para o painel do administrador (que vê o nome de todos). nomeNoRanking: o líder
	 * mostra o nome aos colegas no Top 10.
	 */
	public record Colocacao(int posicao, long contaId, String nome, boolean nomeNoRanking, int pontos, String email) {
	}

	/**
	 * O ranking inteiro de todos num mês, na ordem: mais pontos primeiro e, no empate, quem chegou antes. Fora: a
	 * equipe do painel e os gestores. teste: o das contas de teste, que é outro.
	 */
	@Transactional(readOnly = true)
	public List<Colocacao> colocacoes(YearMonth mes, boolean teste) {
		Instant inicio = mes.atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		Instant fim = mes.plusMonths(1).atDay(1).atStartOfDay(Datas.FUSO).toInstant();
		List<Object[]> linhas = pontos.colocados(inicio, fim, teste);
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

	/** Mostrar o nome no ranking (desligado: só as iniciais, "J. R."). */
	@Transactional
	public void mostrarNome(PortalService.Pessoa pessoa, boolean mostrar) {
		contas.findById(pessoa.contaId()).ifPresent(c -> c.mostrarNomeNoRanking(mostrar));
	}

	/** Uma linha do ranking. perfil: o código do perfil visível na comunidade (nulo: sem); foto: a chave da foto. */
	record Linha(long conta, String nome, boolean nomeNoRanking, int pontos, String perfil, String foto) {
	}

	/** "Clara Martins Souza" vira "C. S."; um nome só, "C."; sem nome, "Líder". */
	static String iniciais(String nome) {
		String[] partes = nome == null ? new String[0] : nome.strip().split("\\s+");
		if (partes.length == 0 || partes[0].isEmpty()) {
			return "Líder";
		}
		String primeira = inicial(partes[0]) + ".";
		return partes.length == 1 ? primeira : primeira + " " + inicial(partes[partes.length - 1]) + ".";
	}

	private static String inicial(String parte) {
		return parte.substring(0, parte.offsetByCodePoints(0, 1)).toUpperCase(PT_BR);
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
	 * as aulas que faltam e o conteúdo. Só um que está no ar: o que saiu do portal ninguém consegue terminar.
	 */
	private static Optional<Oportunidade> conteudoMaisPerto(PontosDoLider.Conferencia c) {
		record Perto(ConteudoDoCatalogo conteudo, int feitas, int faltam, long quando) {
		}
		List<Perto> candidatos = new ArrayList<>();
		c.progresso().forEach((slug, p) -> {
			ConteudoDoCatalogo conteudo = c.catalogo().get(slug);
			if (conteudo == null || !conteudo.noAr() || conteudo.aulas().isEmpty() || p.dataDaConclusao() != null) {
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
