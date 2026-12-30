import { Component, computed, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { NivelDeRisco } from './dados-lider';
import { dataCurta } from './historico-do-lider';
import { Impresso } from './impressao-do-relatorio';
import { emBrasilia } from './relatorio-do-lider';
import { nomeDoPdfDoTime, RelatorioDoTime } from './relatorio-do-time';
import { horas, porcentagem, SITUACOES } from './situacoes';
import cssDaBase from './impresso-base.css' with { loader: 'text' };
import cssDoTime from './time-impresso.css' with { loader: 'text' };

/** A lista de "Cada líder" para imprimir ou virar PDF. */
export function impressoDoTime(r: RelatorioDoTime, agora: Date): Impresso {
  return {
    componente: TimeImpresso,
    entradas: { relatorio: r, geradoEm: emBrasilia(agora) },
    css: cssDaBase + cssDoTime,
    titulo: `Líderes do portal - ${r.hoje}`,
    rodape: 'Desenvolvimento dos líderes · Portal do Líder',
    arquivo: nomeDoPdfDoTime(r),
  };
}

interface Numero {
  rotulo: string;
  valor: string;
  detalhe: string;
  alerta?: boolean;
}

const NIVEIS: Record<NivelDeRisco, string> = { alto: 'Alto', medio: 'Médio', baixo: 'Baixo' };

/** A altura de cada semana na escala do próprio líder; semana com algum tempo nunca some. */
function alturas(semanas: number[]): number[] {
  const maximo = Math.max(1, ...semanas);
  return semanas.map((m) => (m > 0 ? Math.max(8, Math.round((m / maximo) * 100)) : 0));
}

/**
 * A lista de "Cada líder" em A4, como estava na tela (o período, o cargo, o filtro, a busca e a ordem nos
 * selos): os números de quem está na lista e cada líder numa linha, com a situação, o último acesso, as
 * últimas 12 semanas, o tempo no período, o plano (exemplo, só com o diagnóstico individual no ar) e o risco de parar com o motivo principal.
 * Só existe na impressão (ver ImpressaoDoRelatorio).
 */
@Component({
  selector: 'app-time-impresso',
  host: { class: 'relatorio-impresso' },
  styleUrls: ['./impresso-base.css', './time-impresso.css'],
  template: `
    @let r = relatorio();
    <header class="topo">
      <p>Portal do Líder</p>
      <p>Cada líder · {{ gerado() }}</p>
    </header>

    <section class="quem">
      <h1 class="nome">Desenvolvimento dos líderes</h1>
      <p class="cargo">Cada líder no portal: a situação, o último acesso, o tempo assistido{{ comDiagnostico ? ', o plano' : '' }} e o risco de parar.</p>
      <ul class="selos">
        <li class="selo selo-neutro">Últimos {{ r.periodo }} dias</li>
        <li class="selo selo-neutro">{{ r.cargo ?? 'Todos os cargos' }}</li>
        @if (r.filtro) {
          <li class="selo selo-neutro">Filtro: {{ r.filtro }}</li>
        }
        @if (r.busca) {
          <li class="selo selo-neutro">Nome com “{{ r.busca }}”</li>
        }
        <li class="selo selo-neutro">Ordem: {{ r.ordem }}</li>
      </ul>
    </section>

    <dl class="numeros">
      @for (x of numeros(); track x.rotulo) {
        <div class="numero">
          <dt>{{ x.rotulo }}</dt>
          <dd class="valor" [class.alerta]="x.alerta">{{ x.valor }}</dd>
          <dd class="detalhe">{{ x.detalhe }}</dd>
        </div>
      }
    </dl>

    <section class="bloco">
      <h2 class="titulo">Cada líder <span class="conta">{{ numero(r.linhas.length) }}</span></h2>
      @if (linhas().length) {
        <table class="tabela">
          <thead>
            <tr>
              <th>Líder</th>
              <th class="c-situacao">Situação</th>
              <th class="c-semanas">12 semanas</th>
              <th class="c-tempo num">Em {{ r.periodo }} dias</th>
              @if (comDiagnostico) {
                <th class="c-plano num">Plano<span class="exemplo">exemplo</span></th>
              }
              <th class="c-risco">Risco de parar</th>
            </tr>
          </thead>
          <tbody>
            @for (l of linhas(); track $index) {
              @let s = situacoes[l.situacao];
              <tr>
                <td>
                  <span class="lider">{{ l.nome }}</span>
                  <span class="linha2">{{ l.cargo ?? 'Sem cargo informado' }}</span>
                </td>
                <td>
                  <span class="situacao" [style.color]="s.texto"><span class="ponto" [style.background]="s.cor"></span>{{ s.rotulo }}</span>
                  @if (l.ultimoAcesso) {
                    <span class="linha2">Entrou {{ l.ultimoAcesso }}</span>
                  } @else if (l.situacao !== 'SEM_CONTA') {
                    <span class="linha2">Ainda não entrou</span>
                  }
                </td>
                <td>
                  <span class="semanas" aria-hidden="true">
                    @for (a of l.alturas; track $index) {
                      <span class="semana" [style.height.%]="a" [style.background]="s.cor"></span>
                    }
                  </span>
                </td>
                <td class="num">{{ l.minutos ? horas(l.minutos) : '—' }}</td>
                @if (comDiagnostico) {
                  <td class="num">{{ l.plano === null ? '—' : porcentagem(l.plano) }}</td>
                }
                <td>
                  @if (l.risco; as k) {
                    <span class="risco" [attr.data-nivel]="k.nivel">{{ niveis[k.nivel] }}</span>
                    @if (k.motivo) {
                      <span class="linha2">{{ k.motivo }}</span>
                    }
                  } @else {
                    —
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="sub">Ninguém nesta lista{{ r.busca ? ' com “' + r.busca + '” no nome' : '' }}.</p>
      }
      @if (r.semDiagnostico) {
        <p class="nota">
          {{ r.semDiagnostico === 1 ? '1 líder ainda não respondeu' : numero(r.semDiagnostico) + ' líderes ainda não responderam' }} o diagnóstico: o portal libera
          depois que responderem.
        </p>
      }
    </section>

    <section class="como-ler">
      <h2>Como ler</h2>
      <p>A lista é a que estava na tela: o período, o cargo, o filtro, a busca e a ordem estão nos selos do topo. Os números são só de quem está nela.</p>
      <p>
        Situação, último acesso, semanas e tempo vêm do uso de verdade no Portal do Líder, medido pelo player. Em “12 semanas”, cada coluna é uma semana, da
        mais antiga à atual (a mais forte, ainda em andamento), na escala do próprio líder.
      </p>
      <p>
        Risco de parar: pelos sinais do uso (dias sem entrar, queda no tempo, sequência quebrada e conteúdo parado), com o principal embaixo. Quem já parou ou
        ainda não tem acesso fica sem risco.{{ comDiagnostico ? ' O plano indicado pelo diagnóstico ainda é de exemplo.' : '' }}
      </p>
    </section>
  `,
})
export class TimeImpresso {
  readonly relatorio = input.required<RelatorioDoTime>();
  /** "2026-12-08T16:09", no horário de Brasília. */
  readonly geradoEm = input.required<string>();

  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly situacoes = SITUACOES;
  protected readonly niveis = NIVEIS;
  protected readonly numero = numero;
  protected readonly horas = horas;
  protected readonly porcentagem = porcentagem;

  protected readonly gerado = computed(() => {
    const g = this.geradoEm();
    return `${dataCurta(g.slice(0, 10))} às ${g.slice(11, 16)}`;
  });

  protected readonly linhas = computed(() => this.relatorio().linhas.map((l) => ({ ...l, alturas: alturas(l.semanas) })));

  protected readonly numeros = computed((): Numero[] => {
    const r = this.relatorio();
    const n = r.numeros;
    const naLista = r.linhas.length;
    return [
      {
        rotulo: 'Na lista',
        valor: numero(naLista),
        detalhe: !r.liberados
          ? 'nenhum líder ainda'
          : naLista === r.liberados
            ? 'todos os líderes'
            : `de ${numero(r.liberados)} líderes`,
      },
      { rotulo: `Entraram em ${r.periodo} dias`, valor: numero(n.ativos), detalhe: `de ${numero(n.comAcesso)} com acesso ao portal` },
      {
        rotulo: `Assistido em ${r.periodo} dias`,
        valor: n.minutos ? horas(n.minutos) : '—',
        detalhe: n.ativos ? `${horas(n.minutos / n.ativos)} por líder que entrou` : 'ninguém entrou no período',
      },
      {
        rotulo: 'Podem parar',
        valor: numero(n.podemParar),
        detalhe: n.podemParar ? 'com risco alto, pelo uso' : 'ninguém com risco alto',
        alerta: n.podemParar > 0,
      },
    ];
  });
}
