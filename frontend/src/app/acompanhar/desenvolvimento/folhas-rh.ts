import { afterNextRender, Component, computed, DestroyRef, DOCUMENT, effect, inject, Injector, output, untracked } from '@angular/core';

import { Titulo } from '../../portal/catalogo';
import { DadosDaAba } from './dados-da-aba';
import { EvolucaoDoLider } from './dados-exemplo';
import { HUMORES, TIPOS_DE_ACAO } from './dados-lider';
import { dataPorExtenso } from './dados-time';
import { IndicarRh } from './indicar-rh';
import { LiderPortalRh } from './lider-portal-rh';
import { MensagemPortalRh } from './mensagem-portal-rh';
import { ObrigatoriaRh } from './obrigatoria-rh';
import { PautaRh } from './pauta-rh';
import { ResumoSemanalRh } from './resumo-semanal-rh';
import { haQuanto, horas, porcentagem, SITUACOES } from './situacoes';

/**
 * As folhas da aba Desenvolvimento, por cima de qualquer seção: o painel do líder, a mensagem pronta,
 * indicar trilha, a pauta do 1:1, a trilha obrigatória nova e o resumo semanal. Também o aviso do que
 * acabou de acontecer (com "Desfazer") e o relatório que só aparece na impressão.
 */
@Component({
  selector: 'app-folhas-rh',
  imports: [IndicarRh, LiderPortalRh, MensagemPortalRh, ObrigatoriaRh, PautaRh, ResumoSemanalRh],
  styleUrls: ['../acompanhar.css', './desenvolvimento-grupo.css'],
  template: `
    @if (dados.aberto(); as l) {
      <app-lider-portal-rh
        [evolucao]="l.e"
        [indicacoes]="indicacoesAbertas()"
        [posicao]="posicao()"
        [temAnterior]="dados.indiceAberto() > 0"
        [temProximo]="dados.indiceAberto() >= 0 && dados.indiceAberto() < dados.sequencia().length - 1"
        (fechar)="fecharLider.emit()"
        (anterior)="passar(-1)"
        (proximo)="passar(1)"
        (acao)="dados.escrever($event, [l.e])"
        (imprimir)="dados.imprimindo.set({ lider: l.e })"
        (removerIndicacao)="dados.indicacoes.remover(l.e.lider.id, $event)"
      />
    }
    @if (dados.indicando(); as i) {
      <app-indicar-rh
        [lideres]="i.lideres"
        [dimensao]="dados.dimensaoFraca()"
        [foco]="i.foco"
        [indicacoes]="i.lideres.length === 1 ? dados.indicacoes.de(i.lideres[0].lider.id) : []"
        (indicou)="indicou(i.lideres, $event)"
        (fechar)="dados.indicando.set(null)"
      />
    }
    @if (dados.pauta(); as l) {
      <app-pauta-rh [lider]="l" (fechar)="dados.fecharPauta()" />
    }
    @if (dados.novaObrigatoria()) {
      <app-obrigatoria-rh (fechar)="dados.novaObrigatoria.set(false)" />
    }
    @if (dados.resumoSemanal()) {
      <app-resumo-semanal-rh (fechar)="dados.resumoSemanal.set(false)" />
    }
    @if (dados.pedido(); as p) {
      <app-mensagem-portal-rh [pedido]="p" (fechar)="dados.pedido.set(null)" />
    }

    <!-- O que acabou de acontecer, com "Desfazer": acima das abas do celular. -->
    <div aria-live="polite">
      @if (dados.aviso(); as a) {
        <div class="aviso-rh" role="status">
          <span class="min-w-0 flex-1">{{ a.texto }}</span>
          @if (a.desfazer) {
            <button type="button" class="aviso-acao" (click)="a.desfazer()">Desfazer</button>
          }
        </div>
      }
    </div>

    <!-- O relatório para a reunião: só aparece na impressão ("Salvar como PDF"). -->
    @if (dados.imprimindo(); as imp) {
      <div class="so-impressao relatorio-portal">
        <p class="text-[12px] tracking-[0.12em] uppercase">{{ dados.painel().empresa.nome }} · Portal do Líder · dados de exemplo</p>
        @if (imp.lider; as e) {
          @let x = extrasDe(e);
          <h1 class="mt-1 text-[24px] font-bold">{{ e.lider.nome }}</h1>
          <p class="text-[13px]">{{ e.lider.cargo ?? 'Sem cargo' }} · {{ situacoes[e.situacao].rotulo }} · {{ hoje }}</p>
          @if (e.contaHa !== null) {
            <table class="mt-4">
              <tbody>
                <tr><th>Último acesso</th><td>{{ haQuanto(e.ultimoAcessoHa) }}</td></tr>
                <tr><th>Horas nos últimos 30 dias</th><td>{{ horas(e.minutosMes) }}</td></tr>
                <tr><th>Dias no portal (30 dias)</th><td>{{ e.diasAtivos }}</td></tr>
                <tr><th>Semanas seguidas</th><td>{{ e.sequencia }}</td></tr>
                <tr><th>Plano indicado pelo diagnóstico</th><td>{{ e.plano.feitos }} de {{ e.plano.total }} ({{ porcentagem(e.plano.feitos / e.plano.total) }})</td></tr>
                @if (x?.risco; as r) {
                  <tr><th>Risco de parar</th><td>{{ r.nivel === 'alto' ? 'Alto' : r.nivel === 'medio' ? 'Médio' : 'Baixo' }}{{ r.motivos.length ? ': ' + r.motivos.join('; ') : '' }}</td></tr>
                }
                <tr><th>Refez o diagnóstico</th><td>{{ e.refezHa === null ? 'Não' : 'Sim, ' + haQuanto(e.refezHa) }}</td></tr>
              </tbody>
            </table>
            <h2 class="mt-4 text-[15px] font-bold">Trilhas</h2>
            <table class="mt-1">
              <tbody>
                @for (t of e.trilhas; track t.titulo.id) {
                  <tr><th>{{ t.titulo.nome }}</th><td>{{ t.concluidaHa !== null ? 'Concluída ' + haQuanto(t.concluidaHa) : porcentagem(t.progresso) + ' · ' + t.aula }}</td></tr>
                }
              </tbody>
            </table>
          } @else {
            <p class="mt-4">Ainda não criou o acesso ao Portal do Líder.</p>
          }
          @if (x?.pdi; as pdi) {
            <h2 class="mt-4 text-[15px] font-bold">PDI: {{ pdi.objetivo }}</h2>
            <table class="mt-1">
              <tbody>
                @for (m of pdi.metas; track m.id) {
                  @for (a of m.acoes; track a.id) {
                    <tr>
                      <th>{{ a.texto }} ({{ tiposDeAcao[a.tipo] }})</th>
                      <td>{{ a.feita ? 'Feita' : a.prazoEm < 0 ? 'Atrasada' : 'Até ' + dataPorExtenso(a.prazoEm) }}</td>
                    </tr>
                  }
                }
              </tbody>
            </table>
            @if (pdi.checkins[0]; as c) {
              <p class="mt-2">Último check-in {{ haQuanto(c.ha) }}: {{ humores[c.humor].rotulo }}. {{ c.nota }}</p>
            }
          }
        } @else {
          @let r = dados.resumo();
          <h1 class="mt-1 text-[24px] font-bold">Desenvolvimento dos líderes</h1>
          <p class="text-[13px]">
            {{ hoje }}{{ dados.cargo() ? ' · ' + dados.cargo() : '' }} · {{ r.ativosMes }} de {{ r.comConta }} líderes com acesso estiveram no portal nos últimos 30 dias ·
            {{ horas(r.minutosMes) }} assistidas · {{ r.trilhasConcluidas }} trilhas concluídas
          </p>
          <table class="mt-4">
            <thead>
              <tr><th>Líder</th><th>Situação</th><th>Último acesso</th><th>No mês</th><th>Plano</th><th>PDI</th><th>Risco</th></tr>
            </thead>
            <tbody>
              @for (l of dados.lista(); track l.e.lider.id) {
                <tr>
                  <td>{{ l.e.lider.nome }}</td>
                  <td>{{ situacoes[l.e.situacao].rotulo }}</td>
                  <td>{{ l.e.contaHa === null ? '—' : haQuanto(l.e.ultimoAcessoHa) }}</td>
                  <td>{{ l.e.contaHa === null ? '—' : horas(l.e.minutosMes) }}</td>
                  <td>{{ l.e.contaHa === null ? '—' : porcentagem(l.e.plano.feitos / l.e.plano.total) }}</td>
                  <td>{{ l.x.pdi ? l.x.pdi.feitas + ' de ' + l.x.pdi.total : '—' }}</td>
                  <td>{{ l.x.risco ? (l.x.risco.nivel === 'alto' ? 'Alto' : l.x.risco.nivel === 'medio' ? 'Médio' : 'Baixo') : '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
          @if (dados.grupo(); as g) {
            <p class="mt-4">Novo diagnóstico: {{ g.refizeram }} líderes refizeram; índice médio do grupo de {{ g.antes.media }} para {{ g.depois.media }}.</p>
          }
        }
      </div>
    }
  `,
})
export class FolhasRh {
  readonly fecharLider = output<void>();
  readonly trocarLider = output<number>();

  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly situacoes = SITUACOES;
  protected readonly humores = HUMORES;
  protected readonly tiposDeAcao = TIPOS_DE_ACAO;
  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly dataPorExtenso = dataPorExtenso;
  protected readonly hoje = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

  protected readonly indicacoesAbertas = computed(() => {
    const l = this.dados.aberto();
    return l ? this.dados.indicacoes.de(l.e.lider.id) : [];
  });
  protected readonly posicao = computed(() => {
    const i = this.dados.indiceAberto();
    return i >= 0 ? `${i + 1} de ${this.dados.sequencia().length}` : '';
  });

  constructor() {
    // Pediu o PDF: desenha o relatório e chama a impressão do navegador.
    effect(() => {
      if (!this.dados.imprimindo()) return;
      untracked(() =>
        afterNextRender(
          () => {
            this.documento.documentElement.classList.add('imprimindo');
            this.documento.defaultView?.print();
          },
          { injector: this.injector },
        ),
      );
    });
    const aoImprimir = () => {
      this.documento.documentElement.classList.remove('imprimindo');
      this.dados.imprimindo.set(null);
    };
    this.documento.defaultView?.addEventListener('afterprint', aoImprimir);
    inject(DestroyRef).onDestroy(() => this.documento.defaultView?.removeEventListener('afterprint', aoImprimir));
  }

  protected extrasDe(e: EvolucaoDoLider) {
    return this.dados.todos().find((l) => l.e.lider.id === e.lider.id)?.x ?? null;
  }

  protected passar(passo: number): void {
    const alvo = this.dados.sequencia()[this.dados.indiceAberto() + passo];
    if (alvo) this.trocarLider.emit(alvo.e.lider.id);
  }

  /** Indicou: guarda (neste aparelho, por enquanto) e oferece avisar com a mensagem pronta. */
  protected indicou(lideres: EvolucaoDoLider[], titulo: Titulo): void {
    this.dados.indicacoes.indicar(
      lideres.map((e) => e.lider.id),
      titulo.id,
    );
    this.dados.indicando.set(null);
    this.dados.pedido.set({ tipo: 'indicar', lideres, titulo });
  }
}
