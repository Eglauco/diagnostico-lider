import { Component, computed, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA } from './dados-lider';
import { dataCurta, PeriodoDoHistorico, tempo, textoDaVariacao, textoDoPico } from './historico-do-lider';
import { Impresso } from './impressao-do-relatorio';
import { emBrasilia } from './relatorio-do-lider';
import { COMO_LER_O_RITMO, COR_DA_FAIXA, corDoHorario, DiaDoCalendario, diaPorExtenso, FAIXAS_DO_DIA, GRANULARIDADES, intervalo, noPeriodo, nomeDoPdfDoRitmo, RitmoDoLider } from './ritmo-do-lider';
import { SITUACOES } from './situacoes';
import cssDaBase from './impresso-base.css' with { loader: 'text' };
import cssDoRitmo from './ritmo-impresso.css' with { loader: 'text' };

/** O ritmo de estudo do período na tela, para imprimir ou virar PDF. */
export function impressoDoRitmo(r: RitmoDoLider, agora: Date): Impresso {
  return {
    componente: RitmoImpresso,
    entradas: { ritmo: r, geradoEm: emBrasilia(agora) },
    css: cssDaBase + cssDoRitmo,
    titulo: `Ritmo de estudo - ${r.lider.nome} - ${r.periodo.nome}`,
    rodape: `Ritmo de estudo de ${r.lider.nome} · ${r.periodo.nome} · ${r.empresa}`,
    arquivo: nomeDoPdfDoRitmo(r),
  };
}

const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const INICIAIS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

interface Numero {
  rotulo: string;
  valor: string;
  detalhe: string;
}

/**
 * O ritmo de estudo de um líder em A4, no período que estava na tela: o tempo assistido com as
 * comparações, os números, os períodos em colunas, o dia a dia no calendário, os horários, o que assistiu,
 * a constância e a tabela dos períodos. Só existe na impressão (ver ImpressaoDoRelatorio).
 */
@Component({
  selector: 'app-ritmo-impresso',
  host: { class: 'relatorio-impresso' },
  styleUrls: ['./impresso-base.css', './ritmo-impresso.css'],
  template: `
    @let r = ritmo();
    @let s = situacoes[r.situacao.codigo];
    @let n = r.numeros;
    <header class="topo">
      <p>{{ r.empresa }} · Portal do Líder</p>
      <p>Ritmo de estudo · {{ gerado() }}</p>
    </header>

    <section class="quem">
      <h1 class="nome">{{ r.lider.nome }}</h1>
      <p class="cargo">{{ r.lider.cargo ?? 'Sem cargo informado' }} · {{ r.lider.email }}</p>
      <ul class="selos">
        <li class="selo" [style.background]="s.fundo" [style.color]="s.texto"><span class="ponto" [style.background]="s.cor"></span>{{ r.situacao.rotulo }}</li>
        <li class="selo selo-neutro">No portal desde {{ data(r.desde) }}</li>
      </ul>
    </section>

    <section class="periodo">
      <p class="periodo-tipo">{{ nomeDoJeito() }}</p>
      <h2 class="periodo-nome">{{ r.periodo.nome }}</h2>
      <p class="sub">{{ subtitulo() }}</p>
      <div class="destaque">
        <p class="total">{{ tempo(n.minutos) }}</p>
        <div class="destaque-texto">
          <p>de vídeo assistido{{ r.periodo.atual ? ' até hoje' : '' }}</p>
          <p class="comparacao" [attr.data-tom]="comparacao().tom">{{ comparacao().texto }}</p>
          @if (r.empresaNoPeriodo; as x) {
            <p class="comparacao" [attr.data-tom]="x.tom">{{ x.texto }}: a mediana foi {{ tempo(x.mediana) }}, entre {{ numero(x.lideres) }} líderes com acesso no período.</p>
          }
        </div>
      </div>
    </section>

    <dl class="numeros">
      @for (x of numeros(); track x.rotulo) {
        <div class="numero">
          <dt>{{ x.rotulo }}</dt>
          <dd class="valor">{{ x.valor }}</dd>
          <dd class="detalhe">{{ x.detalhe }}</dd>
        </div>
      }
    </dl>
    @if (n.concluidos.length) {
      <p class="concluidos"><strong>Concluiu no período:</strong> {{ concluidos() }}</p>
    }

    <section class="bloco inteiro">
      <h2 class="titulo">{{ nomeDaSerie() }}</h2>
      <p class="sub">Tempo assistido em cada período. Em destaque, o deste relatório{{ temParcial() ? '; listrado, o de hoje, que ainda não acabou' : '' }}.</p>
      <div class="barras">
        @for (p of r.serie; track p.chave; let i = $index) {
          <div class="coluna" [class.escolhida]="i === r.naSerie" [class.parcial]="p.atual">
            <span class="rotulo-barra">{{ p.minutos > 0 ? tempo(p.minutos) : '0' }}</span>
            <span class="barra" [style.height.px]="altura(p)"></span>
          </div>
        }
      </div>
      <div class="eixo-barras">
        @for (p of r.serie; track p.chave; let i = $index) {
          <span [class.escolhido]="i === r.naSerie">{{ p.curto }}</span>
        }
      </div>
    </section>

    <section class="bloco inteiro">
      <h2 class="titulo">Dia a dia</h2>
      <p class="sub">{{ resumoDosDias() }}</p>
      @if (r.calendario.dias; as semana) {
        <div class="semana">
          @for (d of semana; track d.data) {
            <div class="semana-dia">
              <span class="semana-nome">{{ diaCurto(d) }}</span>
              <span class="dia grande" [class.fora]="d.fora" [class.escuro]="d.faixa === 4" [class.hoje]="d.hoje" [style.background]="d.fora ? null : cores[d.faixa]">
                <b>{{ d.dia }}</b>
                @if (!d.fora && d.minutos > 0) {
                  <small>{{ tempo(d.minutos) }}</small>
                } @else if (d.soOlhou) {
                  <small>só entrou</small>
                }
              </span>
            </div>
          }
        </div>
      } @else if (r.calendario.meses.length === 1) {
        @let m = r.calendario.meses[0];
        <div class="folhinha">
          @for (x of iniciais; track $index) {
            <span class="cabeca">{{ x }}</span>
          }
          @for (v of vazios(m.antes); track $index) {
            <span></span>
          }
          @for (d of m.dias; track d.data) {
            <span class="dia" [class.fora]="d.fora" [class.escuro]="d.faixa === 4" [class.hoje]="d.hoje" [style.background]="d.fora ? null : cores[d.faixa]">
              <b>{{ d.dia }}</b>
              @if (!d.fora && d.minutos > 0) {
                <small>{{ tempo(d.minutos) }}</small>
              } @else if (d.soOlhou) {
                <small>só entrou</small>
              }
            </span>
          }
        </div>
      } @else {
        <div class="meses" [class.seis]="r.calendario.meses.length === 6">
          @for (m of r.calendario.meses; track m.chave) {
            <div class="mes" [class.fora]="m.fora">
              <p class="mes-topo">
                <b>{{ maiuscula(m.nome) }}</b><span>{{ m.fora ? '' : m.minutos > 0 ? tempo(m.minutos) : '—' }}</span>
              </p>
              <div class="mini">
                @for (v of vazios(m.antes); track $index) {
                  <span class="vazio"></span>
                }
                @for (d of m.dias; track d.data) {
                  <span [class.fora]="d.fora" [style.background]="d.fora ? null : cores[d.faixa]"></span>
                }
              </div>
            </div>
          }
        </div>
      }
      <p class="legenda">
        @for (f of faixas; track f; let i = $index) {
          <span class="item"><i [style.background]="cores[i]"></i>{{ f }}</span>
        }
      </p>
    </section>

    <section class="bloco inteiro">
      <h2 class="titulo">Quando {{ r.lider.primeiroNome }} assiste</h2>
      @if (r.horarios.pico; as pico) {
        <p class="sub">Vídeo por dia da semana e faixa de horário, {{ noPeriodo(r.periodo, r.granularidade) }}. Mais tempo {{ textoDoPico(pico) }}. Horário de Brasília.</p>
        <table class="calor">
          <thead>
            <tr>
              <td></td>
              @for (b of blocos; track b) {
                <th scope="col">{{ b }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (d of diasDaSemana; track d; let i = $index) {
              <tr>
                <th scope="row">{{ d }}</th>
                @for (m of r.horarios.minutos[i]; track $index) {
                  <td [class.escuro]="m > r.horarios.maximo * 0.87" [style.background]="corDoHorario(m, r.horarios.maximo)">{{ m >= 1 ? tempo(m) : '' }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="sub">Nenhum vídeo neste período.</p>
      }
    </section>

    <section class="bloco">
      <h2 class="titulo">O que assistiu <span class="conta">{{ numero(r.conteudos.length) }}</span></h2>
      @if (r.conteudos.length) {
        <table class="tabela">
          <thead>
            <tr>
              <th>Conteúdo</th>
              <th>Categoria</th>
              <th class="num">Tempo</th>
              <th class="num">Do período</th>
            </tr>
          </thead>
          <tbody>
            @for (t of r.conteudos; track t.id) {
              <tr>
                <td>
                  <strong>{{ t.nome }}</strong>
                </td>
                <td>{{ t.categoria }}</td>
                <td class="num">{{ tempo(t.minutos) }}</td>
                <td class="num">{{ porcento(t.parte) }}</td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="sub">Nenhum conteúdo assistido neste período.</p>
      }
    </section>

    <section class="bloco">
      <h2 class="titulo">{{ nomeDaSerie() }} em números</h2>
      <table class="tabela">
        <thead>
          <tr>
            <th>Período</th>
            <th class="num">Tempo</th>
            <th class="num">Contra o anterior</th>
            <th class="num">Dias com acesso</th>
            <th class="num">Visitas</th>
            <th class="num">No celular</th>
          </tr>
        </thead>
        <tbody>
          @for (p of serieDecrescente(); track p.chave) {
            <tr [class.linha-escolhida]="p.chave === r.periodo.chave">
              <td>
                <strong>{{ p.nome }}</strong>
                <span class="linha2">{{ intervalo(p) }}{{ p.atual ? ' · até hoje' : '' }}</span>
              </td>
              <td class="num">{{ tempo(p.minutos) }}</td>
              <td class="num">{{ contraOAnterior(p) }}</td>
              <td class="num">{{ numero(p.diasComAcesso) }} de {{ numero(p.dias) }}</td>
              <td class="num">{{ numero(p.visitas) }}</td>
              <td class="num">{{ p.celular === null ? '—' : porcento(p.celular) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </section>

    <section class="bloco inteiro">
      <h2 class="titulo">Constância</h2>
      <p class="constancia">
        <span><b>{{ numero(r.constancia.semanas) }}</b> {{ r.constancia.semanas === 1 ? 'semana seguida' : 'semanas seguidas' }} assistindo, até hoje</span>
        <span><b>{{ numero(r.constancia.maiorDeSemanas) }}</b> no recorde de semanas seguidas</span>
      </p>
      @if (r.tendencia; as t) {
        <p class="sub">
          Nos últimos 3 meses, {{ tempo(t.recente) }} por mês, contra {{ tempo(t.noAno) }} por mês no último ano{{ t.variacao === null ? '' : ' (' + textoDaVariacao(t.variacao) + ')' }}.
        </p>
      }
    </section>

    <footer class="como-ler">
      <h2>Como ler</h2>
      <ul>
        @for (x of comoLer; track x) {
          <li>{{ x }}</li>
        }
      </ul>
    </footer>
  `,
})
export class RitmoImpresso {
  readonly ritmo = input.required<RitmoDoLider>();
  /** Quando saiu, no horário de Brasília (AAAA-MM-DDTHH:mm). */
  readonly geradoEm = input.required<string>();

  protected readonly situacoes = SITUACOES;
  protected readonly cores = COR_DA_FAIXA;
  protected readonly faixas = FAIXAS_DO_DIA;
  protected readonly blocos = BLOCOS_DO_DIA;
  protected readonly diasDaSemana = DIAS_DA_SEMANA;
  protected readonly iniciais = INICIAIS;
  protected readonly comoLer = COMO_LER_O_RITMO;
  protected readonly tempo = tempo;
  protected readonly numero = numero;
  protected readonly data = dataCurta;
  protected readonly maiuscula = maiuscula;
  protected readonly intervalo = intervalo;
  protected readonly textoDoPico = textoDoPico;
  protected readonly textoDaVariacao = textoDaVariacao;
  protected readonly corDoHorario = corDoHorario;
  protected readonly noPeriodo = noPeriodo;

  /** "07/12/2026 às 14:32". */
  protected readonly gerado = computed(() => {
    const g = this.geradoEm();
    return `${dataCurta(g.slice(0, 10))} às ${g.slice(11, 16)}`;
  });

  protected readonly nomeDoJeito = computed(() => {
    const g = this.ritmo().granularidade;
    return { semana: 'Semana', mes: 'Mês', semestre: 'Semestre', ano: 'Ano' }[g];
  });
  protected readonly nomeDaSerie = computed(() => GRANULARIDADES.find((g) => g.id === this.ritmo().granularidade)?.serie ?? '');
  protected readonly temParcial = computed(() => this.ritmo().serie.some((p) => p.atual));

  protected readonly subtitulo = computed(() => {
    const p = this.ritmo().periodo;
    return [intervalo(p), p.atual ? 'até hoje' : '', !p.inteiro ? 'desde que criou o acesso' : ''].filter(Boolean).join(' · ');
  });

  protected readonly comparacao = computed<{ texto: string; tom: string }>(() => {
    const r = this.ritmo();
    const c = r.comparacao;
    if (!c) return { texto: 'Primeiro período com o acesso: ainda sem comparação.', tom: 'neutro' };
    if (c.variacao === null) {
      return r.numeros.minutos > 0 ? { texto: `Nada assistido no período anterior (${c.contra.replace('contra ', '')}).`, tom: 'bom' } : { texto: 'Nenhum vídeo neste período nem no anterior.', tom: 'ruim' };
    }
    return { texto: `${textoDaVariacao(c.variacao)} ${c.contra} (${tempo(c.antes)}).`, tom: c.variacao > 0 ? 'bom' : c.variacao < 0 ? 'ruim' : 'neutro' };
  });

  protected readonly numeros = computed((): Numero[] => {
    const r = this.ritmo();
    const n = r.numeros;
    return [
      { rotulo: 'Dias com acesso', valor: `${numero(n.diasComAcesso)} de ${numero(n.dias)}`, detalhe: n.diasComVideo ? `assistiu em ${numero(n.diasComVideo)}` : 'em nenhum assistiu' },
      r.granularidade === 'semana'
        ? { rotulo: 'Dias com vídeo', valor: `${numero(n.diasComVideo)} de ${numero(n.dias)}`, detalhe: 'na semana' }
        : { rotulo: 'Semanas com vídeo', valor: `${numero(n.semanasComVideo)} de ${numero(n.semanas)}`, detalhe: 'de segunda a domingo' },
      { rotulo: 'Média', valor: tempo(n.media.minutos), detalhe: `por ${n.media.por}` },
      { rotulo: 'Visitas', valor: numero(n.visitas), detalhe: !n.visitas ? 'nenhuma no período' : [n.visitaMedia === null ? '' : `${tempo(n.visitaMedia)} cada`, n.semVideo ? `${numero(n.semVideo)} sem vídeo` : ''].filter(Boolean).join(' · ') },
      { rotulo: 'No celular', valor: n.celular === null ? '—' : this.porcento(n.celular), detalhe: n.celular === null ? 'nada assistido' : `${this.porcento(1 - n.celular)} no computador` },
      { rotulo: 'Conteúdos concluídos', valor: numero(n.concluidos.length), detalhe: 'no período' },
      { rotulo: 'Conteúdos assistidos', valor: numero(r.conteudos.length), detalhe: r.conteudos.length ? 'com vídeo no período' : 'nenhum no período' },
      { rotulo: 'Semanas seguidas', valor: numero(r.constancia.semanas), detalhe: `recorde: ${numero(r.constancia.maiorDeSemanas)}` },
    ];
  });

  protected readonly concluidos = computed(() =>
    this.ritmo()
      .numeros.concluidos.map((c) => `${c.nome} (${dataCurta(c.data)})`)
      .join(' · '),
  );

  protected readonly resumoDosDias = computed(() => {
    const r = this.ritmo();
    const maior = r.diaDeMaisTempo;
    const partes = ['Cada dia pinta pela faixa de minutos assistidos, a mesma em qualquer período.'];
    if (maior && maior.minutos > 0) partes.push(`Dia de mais tempo: ${diaPorExtenso(maior.data, r.hoje)}, com ${tempo(maior.minutos)}.`);
    if (r.mesDeMaisTempo) partes.push(`Mês de mais tempo: ${r.mesDeMaisTempo.nome}, com ${tempo(r.mesDeMaisTempo.minutos)}.`);
    return partes.join(' ');
  });

  /** A série da tabela: do mais novo para o mais antigo. */
  protected readonly serieDecrescente = computed(() => [...this.ritmo().serie].reverse());

  private readonly maiorDaSerie = computed(() => Math.max(1, ...this.ritmo().serie.map((p) => p.minutos)));

  protected altura(p: PeriodoDoHistorico): number {
    return p.minutos > 0 ? Math.max(3, (p.minutos / this.maiorDaSerie()) * 104) : 0;
  }

  /** "+35%" contra o período anterior da série (só entre períodos inteiros; o de hoje, sem conta parcial aqui). */
  protected contraOAnterior(p: PeriodoDoHistorico): string {
    const serie = this.ritmo().serie;
    const i = serie.findIndex((x) => x.chave === p.chave);
    const antes = serie[i - 1];
    if (!antes || !antes.inteiro || !p.inteiro || p.atual || antes.minutos <= 0) return '—';
    return textoDaVariacao(Math.round(((p.minutos - antes.minutos) / antes.minutos) * 100));
  }

  protected porcento(parte: number): string {
    return `${Math.round(parte * 100)}%`;
  }

  protected vazios(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  protected diaCurto(d: DiaDoCalendario): string {
    return DIAS_DA_SEMANA[d.diaDaSemana].slice(0, 3);
  }

}
