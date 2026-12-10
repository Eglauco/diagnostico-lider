package br.com.diagnosticolider.relatorio;

import java.util.List;

import br.com.diagnosticolider.empresa.PaletaMarca;

/**
 * Relatório consolidado de uma empresa, já calculado para o template. Só números
 * agregados: nenhum campo identifica um líder.
 */
public record RelatorioEmpresaDados(String empresa, String emitidoEm, String periodo, String questionario, int lideres,
		Participacao participacao, Indice indice, Referencia referencia, FaixaResumo faixaDaMedia,
		List<FaixaResumo> faixas, List<Destaque> destaques, CurvaGrupo curva, List<Coluna> histograma,
		Limites limites, List<List<DimensaoResumo>> paginasDimensoes, DimensaoResumo maisFragil,
		List<List<PerguntaResumo>> paginasPerguntas, String notaVersoes, int minimoLideres, Paginacao paginas,
		String nomeArquivo, PaletaMarca.Tema tema, String sigla, String logo, boolean logoPedeNome, PorCargo porCargo,
		Situacao situacao, String notaAnonimato, boolean completo, List<RelatorioEmpresaService.Lider> pontos) {

	/**
	 * O que vai para o gestor da empresa (página do RH, PDF e e-mail final): o diagnóstico, sem o
	 * que a empresa pode fazer (as ações por faixa e por dimensão). O plano fica para a reunião com
	 * a diretoria, apresentada pelo painel. As páginas do PDF continuam as mesmas: a de faixas
	 * passa a explicar o que cada faixa quer dizer.
	 */
	public RelatorioEmpresaDados semAcoes() {
		return new RelatorioEmpresaDados(empresa, emitidoEm, periodo, questionario, lideres, participacao, indice,
				referencia, semAcoes(faixaDaMedia), faixas.stream().map(RelatorioEmpresaDados::semAcoes).toList(),
				destaques, curva, histograma, limites,
				paginasDimensoes.stream().map(p -> p.stream().map(RelatorioEmpresaDados::semAcao).toList()).toList(),
				semAcao(maisFragil), paginasPerguntas, notaVersoes, minimoLideres, paginas, nomeArquivo, tema, sigla,
				logo, logoPedeNome, porCargo, situacao, notaAnonimato, completo, pontos);
	}

	/** Alguma faixa traz ações (o PDF do painel): a página das faixas vira "O que fazer com cada grupo". */
	public boolean comAcoes() {
		return faixas.stream().anyMatch(f -> !f.acoes().isEmpty());
	}

	private static FaixaResumo semAcoes(FaixaResumo f) {
		return f == null ? null
				: new FaixaResumo(f.codigo(), f.titulo(), f.leitura(), f.minimo(), f.maximo(), f.quantidade(),
						f.percentual(), List.of());
	}

	private static DimensaoResumo semAcao(DimensaoResumo d) {
		return d == null ? null
				: new DimensaoResumo(d.codigo(), d.nome(), d.media(), d.menor(), d.maior(), d.emAlerta(), d.fortes(),
						d.referencia(), null, d.destaque());
	}

	/** Resultado final (avaliação encerrada) ou parcial (ainda aberta); null sem data de encerramento. */
	public record Situacao(String rotulo, String explicacao) {
	}


	/** Quantos começaram, quantos terminaram e quanto tempo levaram. */
	public record Participacao(int iniciaram, int concluiram, int emAndamento, int taxaConclusao,
			String tempoMediano) {
	}

	public record Indice(int media, int mediana, int menor, int maior) {
	}

	/** Média de todos os líderes que já fizeram o diagnóstico, para comparação. */
	public record Referencia(int media, int lideres, String comparacao) {
	}

	public record FaixaResumo(String codigo, String titulo, String leitura, int minimo, int maximo, int quantidade,
			int percentual, List<String> acoes) {

		public String rotuloCurto() {
			return switch (codigo) {
				case "TRAVADA" -> "Travada";
				case "PLATO" -> "Platô";
				case "ASCENSAO" -> "Ascensão";
				default -> titulo;
			};
		}

	}

	/** Uma frase do resumo executivo; o código colore o marcador (faixa ou "neutro"). */
	public record Destaque(String codigo, String titulo, String texto) {
	}

	/** A curva da capa: o desenho, uma bolinha por trecho do índice e a etiqueta da média. */
	public record CurvaGrupo(CurvaCarreira.Desenho desenho, List<BolinhaNaCurva> bolinhas, EtiquetaMedia media) {
	}

	/**
	 * A etiqueta "Média do grupo" (140 × 22, centro em x, topo em y) e a linha pontilhada que a liga
	 * à curva (de linhaDe até linhaAte).
	 */
	public record EtiquetaMedia(double x, double y, double linhaDe, double linhaAte) {
	}

	/**
	 * Uma bolinha da curva: os líderes de um trecho do índice (centro, raio e a faixa de quem é maioria
	 * nele) e o número que diz quantos são (texto e centro).
	 */
	public record BolinhaNaCurva(double x, double y, double r, String faixa, String texto, double numeroX,
			double numeroY) {
	}

	/** Uma barra do histograma de índices (ex.: 40–49). */
	public record Coluna(String rotulo, int quantidade, int altura, String faixa) {
	}

	/** Onde a faixa mais baixa termina e onde a mais alta começa (ex.: 40 e 70). */
	public record Limites(int alerta, int forte) {
	}

	public record DimensaoResumo(String codigo, String nome, int media, int menor, int maior, int emAlerta, int fortes,
			Integer referencia, String acao, String destaque) {
	}

	public record PerguntaResumo(int numero, String dimensao, String enunciado, int respondentes, int indice,
			int alerta, List<OpcaoResumo> opcoes) {
	}

	public record OpcaoResumo(String letra, String texto, int pontos, int quantidade, int percentual,
			boolean maisEscolhida) {
	}

	/** Número da primeira página de cada parte (as páginas têm tamanho fixo; cargos = 0: sem a parte). */
	public record Paginacao(int total, int cargos, int dimensoes, int perguntas, int faixas, int metodologia) {
	}

	/**
	 * Por cargo e por tempo no cargo. grupos: os cargos com o mínimo de líderes, na ordem da
	 * hierarquia, e por último "Outros cargos" (se houver). maisTravado: nulo sem comparação possível.
	 */
	public record PorCargo(List<GrupoCargo> grupos, GrupoCargo maisTravado, List<String> dimensoes,
			List<TempoResumo> tempos, String notaAnonimato, String notaSemCargo) {
	}

	/** travados: % na faixa mais baixa. dimensoes: a média de cada dimensão, na ordem de PorCargo.dimensoes. */
	public record GrupoCargo(String nome, boolean outros, int lideres, int media, String faixaDaMedia,
			List<ParteFaixa> faixas, int travados, List<Celula> dimensoes) {
	}

	public record ParteFaixa(String codigo, String rotulo, int quantidade, int percentual) {
	}

	/** Média de uma dimensão num cargo (nula se ninguém do cargo tem a dimensão). */
	public record Celula(Integer media, String faixa) {
	}

	/** oculto: há líderes, mas menos que o mínimo (sem números, para ninguém ser identificado). */
	public record TempoResumo(String rotulo, int lideres, boolean oculto, Integer media, String faixaDaMedia,
			List<ParteFaixa> faixas) {
	}

}
