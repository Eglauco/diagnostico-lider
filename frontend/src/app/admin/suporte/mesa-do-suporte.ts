import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { telaQueCombina } from '../../compartilhado/util';
import { acompanharOTeclado } from '../../portal/mensagens/teclado';
import { CentralDoSuporte } from './central-do-suporte';
import type { ConversaAberta } from './conversa-aberta';
import { ConversaDaMesa } from './conversa-da-mesa';
import { FichaDoLider } from './ficha-do-lider';
import { seOFocoSumir } from './foco';
import { ListaDaMesa } from './lista-da-mesa';

/**
 * A mesa de atendimento: as listas, a conversa e a ficha do líder lado a lado. Na tela média a ficha abre por cima da conversa; no
 * celular é uma coisa por vez, e a conversa ocupa a tela inteira. Sem lista, é um atendimento aberto a partir do histórico.
 */
@Component({
  selector: 'app-mesa-do-suporte',
  imports: [ConversaDaMesa, FichaDoLider, ListaDaMesa, NgTemplateOutlet, RouterLink],
  host: {
    '[class.com-conversa]': 'conversa() !== null',
    '[class.sem-lista]': '!comLista()',
    '[style.--altura]': 'aVista()?.altura',
    '[style.--topo]': 'aVista()?.topo',
    '(document:keydown)': 'atalho($event)',
    '(document:dragover)': 'naoAbrir($event)',
    '(document:drop)': 'naoAbrir($event)',
  },
  styleUrls: ['./suporte.css', './mesa-do-suporte.css'],
  template: `
    @if (comLista()) {
      <!-- No celular a conversa cobre as listas, que ficam onde estavam: voltar não perde o lugar. -->
      <div class="listas" [inert]="telaCheia()">
        <app-lista-da-mesa [aberto]="atendimento()" />
        @if (estreita()) {
          <ng-container [ngTemplateOutlet]="hoje" />
        }
      </div>
    }
    @if (conversa(); as c) {
      <div class="conversa">
        <app-conversa-da-mesa
          [conversa]="c"
          [coberta]="fichaPorCima()"
          [inert]="fichaPorCima()"
          [voltarPara]="
            comLista() ? (estreita() ? 'Voltar para as listas' : null) : 'Voltar ao histórico'
          "
          [comBotaoDaFicha]="!tresColunas()"
          (voltar)="fechar()"
          (abrirFicha)="abrirFicha()"
        />
        @if (fichaPorCima()) {
          <div class="fundo" (click)="fecharFicha()"></div>
          <div class="por-cima" role="dialog" aria-modal="true" aria-label="Ficha do líder">
            <app-ficha-do-lider [conversa]="c" [porCima]="true" (fechar)="fecharFicha()" />
          </div>
        }
      </div>
      @if (tresColunas()) {
        <div class="ficha"><app-ficha-do-lider [conversa]="c" /></div>
      }
    } @else if (!estreita()) {
      <div class="nenhuma"><ng-container [ngTemplateOutlet]="hoje" /></div>
    }

    <ng-template #hoje>
      @if (central.mesa(); as m) {
        <section class="hoje" aria-labelledby="mesa-hoje">
          @if (!m.ligado) {
            <div class="nota-do-horario">
              <h2>O Suporte está fora do ar</h2>
              <p>
                Os líderes não conseguem abrir atendimentos novos. Quem já está na fila continua
                nela.
              </p>
              <a class="botao-link" [routerLink]="[]" [queryParams]="{ aba: 'ajustes' }"
                >Abrir os ajustes</a
              >
            </div>
          } @else if (!m.funcionamento.aberto) {
            <div class="nota-do-horario">
              <h2>Fechado agora</h2>
              <p>Quem escrever deixa um recado na fila. {{ m.funcionamento.frase }}</p>
              <a class="botao-link" [routerLink]="[]" [queryParams]="{ aba: 'ajustes' }"
                >Ver os horários</a
              >
            </div>
          }
          <h2 id="mesa-hoje">Hoje</h2>
          <dl>
            <div>
              <dt>Pedidos de ajuda</dt>
              <dd>{{ numero(m.hoje.abertos) }}</dd>
            </div>
            <div>
              <dt>Encerrados</dt>
              <dd>{{ numero(m.hoje.encerrados) }}</dd>
            </div>
            <div>
              <dt>Espera na fila</dt>
              <dd>{{ m.hoje.espera ?? 'Sem dados' }}</dd>
            </div>
            <div>
              <dt>Primeira resposta</dt>
              <dd>{{ m.hoje.resposta ?? 'Sem dados' }}</dd>
            </div>
          </dl>
        </section>
      }
    </ng-template>
  `,
})
export class MesaDoSuporte {
  protected readonly central = inject(CentralDoSuporte);
  private readonly router = inject(Router);
  private readonly injetor = inject(Injector);
  private readonly pagina = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly seOFocoSumir = seOFocoSumir();

  readonly atendimento = input<number | null>(null);
  readonly comLista = input(true);
  /** Sem lista: voltar para o histórico. */
  readonly voltou = output();

  protected readonly numero = numero;
  protected readonly estreita = telaQueCombina('(width < 51.25rem)');
  protected readonly tresColunas = telaQueCombina('(width >= 80rem)');
  protected readonly conversa = signal<ConversaAberta | null>(null);
  /** A ficha por cima da conversa; trocar de conversa a fecha. */
  private readonly ficha = linkedSignal({ source: this.atendimento, computation: () => false });
  protected readonly fichaPorCima = computed(
    () => this.ficha() && !this.tresColunas() && this.conversa() !== null,
  );
  private abriuAFicha: HTMLElement | null = null;

  /** O que sobrou da tela com o teclado do iPhone aberto, que cobre a página em vez de diminuí-la. */
  protected readonly aVista = signal<{ altura: string; topo: string } | null>(null);
  protected readonly telaCheia = computed(() => this.estreita() && this.conversa() !== null);

  constructor() {
    effect(() => {
      const id = this.atendimento();
      untracked(() => {
        this.conversa.set(id === null ? null : this.central.abrir(id));
        this.central.mostrar(id);
      });
    });
    const saiu = this.central.comMesaNaTela();
    inject(DestroyRef).onDestroy(() => {
      this.central.mostrar(null);
      saiu();
    });

    // Com a conversa na tela inteira, o que está atrás não rola.
    const documento = inject(DOCUMENT);
    effect((onCleanup) => {
      if (!this.telaCheia()) return;
      const raiz = documento.documentElement;
      const antes = raiz.style.overflow;
      raiz.style.overflow = 'hidden';
      const parar = acompanharOTeclado(documento.defaultView!, (v) =>
        this.aVista.set(v ? { altura: `${v.height}px`, topo: `${v.offsetTop}px` } : null),
      );
      onCleanup(() => {
        raiz.style.overflow = antes;
        parar();
        this.aVista.set(null);
      });
    });
  }

  protected async fechar(): Promise<void> {
    if (!this.comLista()) {
      this.voltou.emit();
      return;
    }
    const daqui = this.atendimento();
    await this.router.navigate([], {
      queryParams: { atendimento: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
    this.seOFocoSumir(`[data-atendimento="${daqui}"]`);
  }

  protected abrirFicha(): void {
    this.abriuAFicha = document.activeElement as HTMLElement | null;
    this.ficha.set(true);
    afterNextRender(
      () => this.pagina.querySelector<HTMLElement>('.por-cima [data-fechar]')?.focus(),
      { injector: this.injetor },
    );
  }

  /** O foco volta para o botão que abriu a ficha. */
  protected fecharFicha(): void {
    this.ficha.set(false);
    afterNextRender(() => this.abriuAFicha?.focus(), { injector: this.injetor });
  }

  /** Um arquivo solto fora da conversa não abre no lugar do painel, com tudo o que estava escrito. */
  protected naoAbrir(e: DragEvent): void {
    if (e.defaultPrevented || !e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'none';
  }

  /** Esc fecha a ficha. Alt e as setas trocam entre as minhas conversas (ou entre as da fila, se não tenho nenhuma). */
  protected atalho(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.fichaPorCima()) {
      this.fecharFicha();
      return;
    }
    if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp'))
      return;
    const m = this.central.mesa();
    const lista = m?.minhas.length ? m.minhas : (m?.fila ?? []);
    if (!this.comLista() || !lista.length) return;
    e.preventDefault();
    const onde = lista.findIndex((i) => i.id === this.atendimento());
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    const vai = onde < 0 ? 0 : (onde + passo + lista.length) % lista.length;
    void this.router.navigate([], {
      queryParams: { atendimento: lista[vai].id },
      replaceUrl: this.atendimento() !== null,
      state: MANTER_ROLAGEM,
    });
  }
}
