import { DecimalPipe } from '@angular/common';
import { Component, computed, DOCUMENT, effect, ElementRef, inject, signal, viewChild } from '@angular/core';

import { Curva, PontoGrupo } from '../../compartilhado/curva';
import { alturaNaCurva } from '../../compartilhado/curva-carreira';
import { FAIXAS } from '../../compartilhado/faixas';
import { numero } from '../../compartilhado/formatos';
import { telaDeComputador, telaQueCombina } from '../../compartilhado/util';
import { DadosDaAba } from './dados-da-aba';
import { MINIMO_DE_RESPOSTAS } from './dados-lider';
import { LiderCompleto, LinhaDoBenchmark } from './dados-time';
import { IconeDev } from './icone-dev';
import { haQuanto, iniciais, porcentagem, SITUACOES } from './situacoes';

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "8,1": uma casa, com vírgula. */
const decimal = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Impacto: a escada do aprendizado ao resultado, desenhada sobre a subida da curva da carreira
 * (aprenderam, aplicaram, a equipe sentiu, a carreira andou, o negócio sentiu) e um bloco para cada
 * degrau: avaliações dos conteúdos, desafios práticos (com a validação do gestor), a pesquisa mensal
 * com a equipe (anônima), o novo diagnóstico (só do grupo) e a retenção com a comparação de mercado.
 */
@Component({
  selector: 'app-secao-impacto',
  imports: [Curva, DecimalPipe, IconeDev],
  host: { class: 'block' },
  templateUrl: './secao-impacto.html',
  styleUrls: ['./secoes.css', './desenvolvimento-grupo.css', './impacto.css'],
})
export class SecaoImpacto {
  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);

  constructor() {
    // Acompanha a largura do cartão da pesquisa (ele só existe quando a seção tem a pesquisa).
    effect((aoLimpar) => {
      const caixa = this.caixaDaLinha()?.nativeElement;
      if (!caixa) return;
      const observador = new ResizeObserver(([e]) => this.larguraDaCaixa.set(Math.round(e.contentRect.width)));
      observador.observe(caixa);
      aoLimpar(() => observador.disconnect());
    });
  }

  protected readonly decimal = decimal;
  protected readonly porcentagem = porcentagem;
  protected readonly haQuanto = haQuanto;
  protected readonly iniciais = iniciais;
  protected readonly situacoes = SITUACOES;
  protected readonly faixas = FAIXAS;
  protected readonly minimo = MINIMO_DE_RESPOSTAS;
  protected readonly Math = Math;

  // ---------------------------------------------------------------- a escada
  /**
   * A subida da curva da carreira, de 0 a 0,56 (antes do platô). O desenho tem a largura da tela (360 no
   * celular, 1000 no computador e 1320 a partir de 1.280 px), para os números dos degraus ficarem do
   * mesmo tamanho em todos.
   */
  protected readonly subida = computed(() => {
    const largura = this.largo() ? 1320 : this.computador() ? 1000 : 360;
    const altura = this.computador() ? 170 : 150;
    const a0 = alturaNaCurva(0);
    const a1 = alturaNaCurva(0.56);
    const ponto = (t: number) => ({ x: 12 + (t / 0.56) * (largura - 24), y: altura - 18 - ((alturaNaCurva(t) - a0) / (a1 - a0)) * (altura - 44) });
    const caminho = Array.from({ length: 57 }, (_, i) => {
      const p = ponto(i / 100);
      return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }).join(' ');
    return { largura, altura, caminho, degraus: [0, 1, 2, 3, 4].map((i) => ponto((0.56 * (i + 0.5)) / 5)) };
  });

  protected readonly escada = computed(() => {
    const a = this.dados.avaliacoes();
    const d = this.dados.desafios();
    const p = this.dados.pesquisa();
    const g = this.dados.grupo();
    const i = this.dados.impacto();
    const delta = Math.round((p.media - p.anterior) * 10) / 10;
    return [
      { id: 'aprenderam', titulo: 'Aprenderam', valor: decimal(a.media), texto: 'de nota média nas avaliações dos conteúdos' },
      { id: 'aplicaram', titulo: 'Aplicaram', valor: numero(d.validados.length), texto: d.validados.length === 1 ? 'desafio prático validado' : 'desafios práticos validados' },
      { id: 'equipe', titulo: 'A equipe sentiu', valor: decimal(p.media), texto: `de 5 na pesquisa com a equipe${delta ? ` (${delta > 0 ? '+' : '−'}${decimal(Math.abs(delta))} no mês)` : ''}` },
      { id: 'carreira', titulo: 'A carreira andou', valor: g ? `+${g.depois.media - g.antes.media}` : '—', texto: g ? 'pontos no índice de quem refez o diagnóstico' : 'abre com 3 líderes que refizeram o diagnóstico' },
      {
        id: 'negocio',
        titulo: 'O negócio sentiu',
        valor: porcentagem(i.ativos.taxa),
        texto: `de saída nas equipes de quem está ativo no portal, contra ${porcentagem(i.outros.taxa)} nas outras`,
      },
    ];
  });

  protected irPara(id: string): void {
    const behavior: ScrollBehavior = this.documento.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    this.documento.getElementById(id)?.scrollIntoView({ behavior, block: 'start' });
  }

  // ---------------------------------------------------------------- desafios
  protected readonly ajustando = signal<string | null>(null);
  protected readonly comentario = signal('');
  protected readonly completosAguardando = computed(() => this.paraCompletos(this.dados.desafios().aguardando));
  protected readonly completosValidados = computed(() => this.paraCompletos(this.dados.desafios().validados).slice(0, 3));

  private paraCompletos(lista: { e: { lider: { id: number } } }[]): LiderCompleto[] {
    const todos = this.dados.todos();
    return lista.flatMap((x) => todos.filter((l) => l.e.lider.id === x.e.lider.id));
  }

  protected validar(l: LiderCompleto): void {
    this.dados.decidirDesafio(l, 'validado', '');
    this.ajustando.set(null);
  }

  protected abrirAjuste(l: LiderCompleto): void {
    this.comentario.set('');
    this.ajustando.set(l.x.desafio?.id ?? null);
  }

  protected pedirAjuste(l: LiderCompleto): void {
    this.dados.decidirDesafio(l, 'ajuste', this.comentario().trim());
    this.ajustando.set(null);
  }

  // ---------------------------------------------------------------- pesquisa
  protected readonly porLiderVisivel = computed(() => this.dados.pesquisa().porLider.filter((x) => x.visivel));
  protected readonly escondidos = computed(() => this.dados.pesquisa().porLider.filter((x) => !x.visivel).length);
  protected readonly pontoAtivo = signal<number | null>(null);
  /** O cartão da linha, medido na tela: o desenho tem a largura dele, sem esticar o texto dos meses. */
  private readonly caixaDaLinha = viewChild<ElementRef<HTMLElement>>('caixaDaLinha');
  protected readonly larguraDaCaixa = signal(0);
  /** A linha dos 6 meses: escala de 1 a 5 aproximada (a linha pode começar acima de zero). */
  protected readonly linha = computed(() => {
    const valores = this.dados.pesquisa().historico;
    const largura = Math.max(280, this.larguraDaCaixa() || 320);
    const altura = 120;
    const min = Math.max(1, Math.floor((Math.min(...valores) - 0.3) * 2) / 2);
    const max = Math.min(5, Math.ceil((Math.max(...valores) + 0.3) * 2) / 2);
    const hoje = new Date();
    const pontos = valores.map((v, i) => ({
      v,
      x: 16 + (i * (largura - 32)) / (valores.length - 1),
      y: 10 + (1 - (v - min) / Math.max(0.1, max - min)) * (altura - 30),
      mes: MESES_CURTOS[(hoje.getMonth() - (valores.length - 1 - i) + 12) % 12],
    }));
    return {
      largura,
      altura,
      min,
      max,
      pontos,
      caminho: pontos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '),
    };
  });

  protected variacaoDe(media: number, anterior: number): string {
    const d = Math.round((media - anterior) * 10) / 10;
    return d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${decimal(Math.abs(d))}`;
  }

  // ---------------------------------------------------------------- novo diagnóstico (do grupo)
  protected readonly momento = signal<'antes' | 'depois'>('depois');
  private readonly computador = telaDeComputador();
  private readonly largo = telaQueCombina('(min-width: 80rem)');
  protected readonly larguraDaCurva = computed(() => (this.computador() ? 420 : 340));
  protected readonly pontosDaCurva = computed<PontoGrupo[]>(() => {
    const g = this.dados.grupo();
    if (!g) return [];
    return g[this.momento()].pontos.map((p) => ({ indice: p.indice, cor: FAIXAS[p.faixa]?.cor ?? 'var(--color-abeto)' }));
  });

  protected textoDasFaixas(faixas: { codigo: string; quantidade: number }[]): string {
    return faixas.map((f) => `${FAIXAS[f.codigo]?.rotulo ?? f.codigo} ${numero(f.quantidade)}`).join(', ');
  }

  // ---------------------------------------------------------------- comparação
  /** A posição (0 a 100%) de um valor na régua da linha: de zero até um pouco além do maior. */
  protected naRegua(b: LinhaDoBenchmark, v: number): number {
    const teto = Math.max(b.seu, b.media, b.top) * 1.15 || 1;
    return Math.min(100, (v / teto) * 100);
  }

  protected acima(b: LinhaDoBenchmark): boolean {
    return b.seu >= b.media;
  }
}
