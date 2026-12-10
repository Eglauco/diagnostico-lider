import { Component, computed, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { RISCOS } from './dados-lider';
import { COMO_LER_O_RELATORIO, LinhaDeConteudo, PRIORIDADE_DO_PASSO, RelatorioDoLider } from './relatorio-do-lider';
import { haQuanto, horas, porcentagem, SITUACOES } from './situacoes';

/** "AAAA-MM-DD" → "07/12/2026" ("—" sem data). */
const dataBr = (iso: string | null): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);

interface Numero {
  rotulo: string;
  valor: string;
  detalhe: string;
  tom?: 'bom' | 'ruim';
}

/**
 * O relatório do líder (a aba Conteúdos) para imprimir ou salvar em PDF (A4): só existe na impressão,
 * solto no fim da página (ver ImpressaoDoRelatorio). Primeiro o que decide (a situação, os números e o
 * que fazer agora); depois o detalhe (os conteúdos e as indicações). As semanas, o dia a dia e os
 * horários estão no PDF do ritmo de estudo (ritmo-impresso.ts); as notas, no das avaliações
 * (avaliacoes-impresso.ts).
 */
@Component({
  selector: 'app-relatorio-impresso',
  host: { class: 'relatorio-impresso' },
  styleUrls: ['./impresso-base.css', './relatorio-impresso.css'],
  template: `
    @let r = relatorio();
    @let s = situacoes[r.situacao.codigo];
    <header class="topo">
      <p>{{ r.empresa }} · Portal do Líder</p>
      <p>Relatório do líder · {{ geradoEm() }}</p>
    </header>

    <section class="quem">
      <h1 class="nome">{{ r.lider.nome }}</h1>
      <p class="cargo">{{ r.lider.cargo ?? 'Sem cargo informado' }} · {{ r.lider.email }}</p>
      <ul class="selos">
        <li class="selo" [style.background]="s.fundo" [style.color]="s.texto"><span class="ponto" [style.background]="s.cor"></span>{{ r.situacao.rotulo }}</li>
        @if (r.risco; as k) {
          <li class="selo" [style.background]="riscos[k.nivel].fundo" [style.color]="riscos[k.nivel].texto">{{ riscos[k.nivel].rotulo }} de parar</li>
        }
        @if (r.uso.desde) {
          <li class="selo selo-neutro">No portal desde {{ data(r.uso.desde) }}</li>
        }
      </ul>
      <p class="frase">{{ r.situacao.frase }}</p>
      @if (r.risco?.motivos?.length) {
        <p class="motivos"><strong>Por que o risco:</strong> {{ r.risco?.motivos?.join(' · ') }}</p>
      }
    </section>

    @if (r.temConta) {
      <dl class="numeros">
        @for (n of numeros(); track n.rotulo) {
          <div class="numero">
            <dt>{{ n.rotulo }}</dt>
            <dd class="valor">{{ n.valor }}</dd>
            <dd class="detalhe" [class.bom]="n.tom === 'bom'" [class.ruim]="n.tom === 'ruim'">{{ n.detalhe }}</dd>
          </div>
        }
      </dl>
    }

    <section class="bloco">
      <h2 class="titulo">O que fazer agora</h2>
      <ol class="passos">
        @for (p of r.passos; track p.titulo) {
          <li class="passo" [attr.data-tom]="p.tom">
            <span class="passo-tag">{{ prioridade[p.tom] }}</span>
            <p class="passo-titulo">{{ p.titulo }}</p>
            <p class="passo-detalhe">{{ p.detalhe }}</p>
          </li>
        }
      </ol>
    </section>

    @if (r.temConta) {
      <section class="bloco">
        <h2 class="titulo">Conteúdos <span class="conta">{{ numero(r.conteudos.length) }}</span></h2>
        @if (r.conteudos.length) {
          <table class="tabela">
            <thead>
              <tr>
                <th>Conteúdo</th>
                <th>Situação</th>
                <th>Última atividade</th>
                <th class="num">Tempo (91 dias)</th>
                <th>O que achou</th>
              </tr>
            </thead>
            <tbody>
              @for (t of r.conteudos; track t.id) {
                <tr>
                  <td>
                    <strong>{{ t.nome }}</strong>
                    <span class="linha2">{{ t.categoria }}{{ t.indicadoEm ? ' · indicado em ' + data(t.indicadoEm) : '' }}</span>
                  </td>
                  <td>{{ situacaoDo(t) }}</td>
                  <td>
                    {{ maiuscula(haQuanto(t.ultimaHa)) }}
                    <span class="linha2">{{ data(t.ultimaAtividade) }}</span>
                  </td>
                  <td class="num">{{ t.minutos ? horas(t.minutos) : '—' }}</td>
                  <td>{{ t.curtida ?? '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <p class="sub">{{ r.lider.primeiroNome }} ainda não começou nenhum conteúdo.</p>
        }
      </section>

      @if (r.indicacoes.length) {
        <section class="bloco">
          <h2 class="titulo">Conteúdos indicados <span class="conta">{{ numero(r.indicacoes.length) }}</span></h2>
          <table class="tabela">
            <thead>
              <tr>
                <th>Conteúdo</th>
                <th>Indicado</th>
                <th>Situação</th>
                <th class="num">Progresso</th>
              </tr>
            </thead>
            <tbody>
              @for (i of r.indicacoes; track $index) {
                <tr>
                  <td>
                    <strong>{{ i.conteudo }}</strong>
                    <span class="linha2">{{ i.categoria }}</span>
                  </td>
                  <td>
                    {{ maiuscula(haQuanto(i.indicadoHa)) }}
                    <span class="linha2">{{ data(i.indicadoEm) }}</span>
                  </td>
                  <td>
                    <span class="resultado" [attr.data-resultado]="i.estado === 'Concluiu' ? 'bom' : i.estado === 'Ainda não começou' && i.indicadoHa >= 7 ? 'atencao' : 'neutro'">{{ i.estado }}</span>
                  </td>
                  <td class="num">{{ i.progresso === null ? '—' : porcentagem(i.progresso) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      }
    }

    <footer class="como-ler">
      <h2>Como ler</h2>
      <ul>
        @for (n of comoLer; track n) {
          <li>{{ n }}</li>
        }
      </ul>
    </footer>
  `,
})
export class RelatorioImpresso {
  readonly relatorio = input.required<RelatorioDoLider>();

  protected readonly situacoes = SITUACOES;
  protected readonly riscos = RISCOS;
  protected readonly prioridade = PRIORIDADE_DO_PASSO;
  protected readonly comoLer = COMO_LER_O_RELATORIO;
  protected readonly data = dataBr;
  protected readonly maiuscula = maiuscula;
  protected readonly haQuanto = haQuanto;
  protected readonly horas = horas;
  protected readonly porcentagem = porcentagem;
  protected readonly numero = numero;

  /** "07/12/2026 às 14:32". */
  protected readonly geradoEm = computed(() => {
    const g = this.relatorio().geradoEm;
    return `${dataBr(g.slice(0, 10))} às ${g.slice(11, 16)}`;
  });

  protected readonly numeros = computed((): Numero[] => {
    const u = this.relatorio().uso;
    const v = u.variacao;
    return [
      {
        rotulo: 'Último acesso',
        valor: u.ultimoAcessoHa === null ? 'Nunca' : maiuscula(haQuanto(u.ultimoAcessoHa)),
        detalhe: u.ultimoAcesso ? dataBr(u.ultimoAcesso) : 'Ainda não entrou',
      },
      {
        rotulo: 'Últimos 30 dias',
        valor: horas(u.minutosMes),
        detalhe: v ? (v.curto === 'igual' ? 'Igual aos 30 dias anteriores' : `${v.curto} contra os 30 dias anteriores`) : 'de vídeo assistido',
        tom: v && v.curto !== 'igual' ? (v.subiu ? 'bom' : 'ruim') : undefined,
      },
      { rotulo: 'Dias com acesso', valor: `${u.diasAtivos} de 30`, detalhe: 'nos últimos 30 dias' },
      { rotulo: 'Semanas seguidas', valor: numero(u.sequencia), detalhe: u.sequencia === 1 ? 'semana assistindo' : 'semanas assistindo' },
      {
        rotulo: 'Conteúdos concluídos',
        valor: numero(u.concluidos),
        detalhe: `${numero(u.emAndamento)} em andamento${u.concluidosNoMes ? ` · ${numero(u.concluidosNoMes)} no mês` : ''}`,
      },
      {
        rotulo: 'Visitas',
        valor: numero(u.visitasMes),
        detalhe: u.visitaMedia === null ? 'Nenhuma nos últimos 30 dias' : `${numero(u.visitaMedia)} min cada, nos últimos 30 dias`,
      },
      { rotulo: 'Desde o começo', valor: horas(u.minutosTotal), detalhe: 'de vídeo assistido no portal' },
      {
        rotulo: 'Quando mais assiste',
        valor: u.quando?.dia ?? '—',
        detalhe: u.quando ? `${u.quando.faixa}${u.celular === null ? '' : ` · ${porcentagem(u.celular)} no celular`}` : 'Nada assistido nos 91 dias',
      },
    ];
  });

  protected situacaoDo(t: LinhaDeConteudo): string {
    // A data da conclusão só aparece quando difere da última atividade (a coluna ao lado já tem a data).
    if (t.estado === 'Concluído') return t.concluidoEm === t.ultimaAtividade ? 'Concluído' : `Concluído em ${dataBr(t.concluidoEm)}`;
    return `${porcentagem(t.progresso)} feito${t.ondeParou ? ` · parou em ${t.ondeParou}` : ''}`;
  }
}
