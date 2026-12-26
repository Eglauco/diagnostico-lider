import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM, mostrarNaFileira } from '../../compartilhado/rolagem';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { AvaliacoesDoSuporte } from './avaliacoes-do-suporte';
import { CentralDoSuporte } from './central-do-suporte';
import type { Numeros, Placar, Tempos } from './dados-do-suporte';
import { comecoDoMes, diaCurto, diaISO, ehDia, maisDias, quantosDias } from './dias';
import { DiasDoSuporte } from './dias-do-suporte';
import { HorasDoSuporte } from './horas-do-suporte';
import { Rosto } from './rosto';
import { SuporteApi } from './suporte-api';
import { ValeAoEscolher } from './vale-ao-escolher';

interface Quadrinho {
  nome: string;
  valor: string;
  detalhe: string;
  antes: string | null;
}

/** O período mais longo que o servidor soma de uma vez (dias). */
const DIAS_NO_MAXIMO = 366;

/**
 * Suporte › Números: quantos pedidos chegaram, quanto os líderes esperaram, o que eles acharam e em que horas pedem ajuda, sempre ao
 * lado do período anterior do mesmo tamanho. Quem atendeu aparece em ordem de nome, sem colocação.
 */
@Component({
  selector: 'app-numeros-do-suporte',
  imports: [
    AvaliacoesDoSuporte,
    DiasDoSuporte,
    HorasDoSuporte,
    Icone,
    Rosto,
    RouterLink,
    ValeAoEscolher,
  ],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './numeros-do-suporte.css'],
  templateUrl: './numeros-do-suporte.html',
})
export class NumerosDoSuporte {
  private readonly api = inject(SuporteApi);
  private readonly central = inject(CentralDoSuporte);
  private readonly router = inject(Router);
  private readonly parametros = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });

  protected readonly numero = numero;
  protected readonly hoje = computed(() => diaISO(this.central.relogio()));
  protected readonly periodos = computed(() => periodosDe(this.hoje()));

  protected readonly periodo = computed(
    () => {
      const de = this.parametros().get('de') ?? '';
      const ate = this.parametros().get('ate') ?? '';
      if (!ehDia(de) || !ehDia(ate) || ate < de) {
        return { de: maisDias(this.hoje(), -29), ate: this.hoje() };
      }
      return { de, ate };
    },
    { equal: (a, b) => a.de === b.de && a.ate === b.ate },
  );
  /** O último atalho usado: em janeiro, "Este mês" e "Este ano" são os mesmos dias, e acende o que a pessoa escolheu. */
  private readonly atalho = signal('');
  protected readonly escolhido = computed(() => {
    const { de, ate } = this.periodo();
    const iguais = this.periodos().filter((p) => p.de === de && p.ate === ate);
    return (iguais.find((p) => p.nome === this.atalho()) ?? iguais[0])?.nome ?? null;
  });
  private readonly atalhos = viewChild.required<ElementRef<HTMLElement>>('atalhos');
  /** Nulo: as datas aparecem se nenhum atalho serve. */
  protected readonly comDatas = signal<boolean | null>(null);
  protected readonly mostraDatas = computed(() => this.comDatas() ?? !this.escolhido());
  protected readonly primeiroDia = computed(() => maisDias(this.periodo().ate, 1 - DIAS_NO_MAXIMO));
  /** No Histórico, os mesmos que estas contas somam: os que encerraram no período. */
  private readonly encerrados = computed(() => ({ ...this.periodo(), por: 'encerrado' }));
  protected readonly planilha = computed(() => this.api.enderecoDaPlanilha(this.encerrados()));
  protected readonly noHistorico = computed(() => ({ aba: 'historico', ...this.encerrados() }));

  protected readonly numeros = signal<Numeros | null>(null);
  protected readonly carregando = signal(false);
  protected readonly falha = signal<string | null>(null);
  private leitura = 0;

  protected readonly vazio = computed(() => {
    const n = this.numeros();
    return !!n && !n.agora.abertos && !n.agora.encerrados;
  });
  /** "De 25/11/2026 a 24/12/2026", ou "Em 24/12/2026". */
  protected readonly quando = computed(() => {
    const n = this.numeros();
    if (!n) return '';
    return n.de === n.ate ? `Em ${diaCurto(n.de)}` : `De ${diaCurto(n.de)} a ${diaCurto(n.ate)}`;
  });
  /** "o período anterior, de 26/10/2026 a 24/11/2026": com o que cada número se compara. */
  protected readonly antes = computed(() => {
    const n = this.numeros();
    if (!n || (!n.antes.abertos && !n.antes.encerrados)) return null;
    const vespera = diaCurto(maisDias(n.de, -1));
    if (n.de === n.ate) return `o dia anterior, ${vespera}`;
    return `o período anterior, de ${diaCurto(maisDias(n.de, -quantosDias(n.de, n.ate)))} a ${vespera}`;
  });
  protected readonly placar = computed<Quadrinho[]>(() => {
    const n = this.numeros();
    if (!n) return [];
    const contra = (valor: (p: Placar) => string | null) => (this.antes() ? valor(n.antes) : null);
    const tempo = (nome: string, de: (p: Placar) => Tempos | null, verbo: string): Quadrinho => {
      const t = de(n.agora);
      return {
        nome,
        valor: t?.meioPorExtenso ?? '–',
        detalhe: t
          ? `9 em cada 10 ${verbo} até ${t.quasePorExtenso}`
          : 'Nada para medir neste período',
        antes: contra((p) => de(p)?.meioPorExtenso ?? null),
      };
    };
    const a = n.agora;
    const conversas = a.encerrados - a.desistencias;
    return [
      {
        nome: 'Pedidos de ajuda',
        valor: numero(a.abertos),
        detalhe: `${numero(a.peloApp)} pelo app e ${numero(a.abertos - a.peloApp)} pelo site`,
        antes: contra((p) => numero(p.abertos)),
      },
      {
        nome: 'Resolvidos',
        valor: resolvidos(a) ?? '–',
        detalhe: conversas
          ? `${numero(a.resolvidos)} de ${numero(conversas)} ${conversas === 1 ? 'conversa' : 'conversas'}`
          : 'Nenhuma conversa terminou neste período',
        antes: contra(resolvidos),
      },
      tempo('Espera na fila', (p) => p.espera, 'esperaram'),
      tempo('Primeira resposta', (p) => p.resposta, 'tiveram em'),
      tempo('Tempo de conversa', (p) => p.conversa, 'duraram'),
      {
        nome: 'A fila acertou o tempo',
        valor: a.contaCerta === null ? '–' : `${a.contaCerta}%`,
        detalhe:
          a.contaCerta === null
            ? 'Aparece com 5 pedidos em que a tela disse o tempo'
            : 'esperaram no máximo o que a tela disse',
        antes: contra((p) => (p.contaCerta === null ? null : `${p.contaCerta}%`)),
      },
    ];
  });
  protected readonly assuntos = computed(() => {
    const lista = this.numeros()?.assuntos ?? [];
    const maior = Math.max(1, ...lista.map((a) => a.abertos));
    return lista.map((a) => ({
      ...a,
      largura: (100 * a.abertos) / maior,
      parte: a.conversas ? `${Math.round((100 * a.resolvidos) / a.conversas)}% resolvidos` : '',
    }));
  });

  constructor() {
    effect(() => {
      const p = this.periodo();
      untracked(() => void this.ler(p));
    });
    afterRenderEffect(() => {
      this.escolhido();
      const atalhos = this.atalhos().nativeElement;
      mostrarNaFileira(atalhos, atalhos.querySelector('.forte'));
    });
  }

  protected async ler(p = this.periodo()): Promise<void> {
    const minha = ++this.leitura;
    this.carregando.set(true);
    this.falha.set(null);
    try {
      const n = await this.api.numeros(p.de, p.ate);
      if (minha === this.leitura) this.numeros.set(n);
    } catch (e) {
      if (minha === this.leitura) {
        this.falha.set(falhaDe(e, 'Não deu para somar os números. Confira a internet.'));
      }
    } finally {
      if (minha === this.leitura) this.carregando.set(false);
    }
  }

  protected usarOAtalho(p: { nome: string; de: string; ate: string }): void {
    this.comDatas.set(null);
    this.atalho.set(p.nome);
    this.escolher(p.de, p.ate);
  }

  protected escolher(de: string, ate: string): void {
    if (!de || !ate) return;
    // Uma ponta passou da outra: as duas ficam no mesmo dia, e o período nunca passa de um ano.
    const fim = ate < de ? de : ate;
    const comeco = quantosDias(de, fim) > DIAS_NO_MAXIMO ? maisDias(fim, 1 - DIAS_NO_MAXIMO) : de;
    void this.router.navigate([], {
      queryParams: { aba: 'numeros', de: comeco, ate: fim },
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }
}

/** A parte das conversas que terminou resolvida. Quem saiu da fila não teve conversa. */
function resolvidos(p: Placar): string | null {
  const conversas = p.encerrados - p.desistencias;
  return conversas ? `${Math.round((100 * p.resolvidos) / conversas)}%` : null;
}

function periodosDe(hoje: string): { nome: string; de: string; ate: string }[] {
  const mes = comecoDoMes(hoje);
  const fimDoPassado = maisDias(mes, -1);
  return [
    { nome: '7 dias', de: maisDias(hoje, -6), ate: hoje },
    { nome: '30 dias', de: maisDias(hoje, -29), ate: hoje },
    { nome: 'Este mês', de: mes, ate: hoje },
    { nome: 'Mês passado', de: comecoDoMes(fimDoPassado), ate: fimDoPassado },
    { nome: 'Este ano', de: `${hoje.slice(0, 4)}-01-01`, ate: hoje },
  ];
}
