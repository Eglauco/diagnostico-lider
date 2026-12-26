import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { Icone } from '../icone';
import { TelaDoPortal } from '../tela';
import { MenuFlutuante } from './menu-flutuante';
import { type MenuAberto, MesaDaConversa } from './mesa-da-conversa';
import {
  COMBINADOS_ABERTOS,
  LIMITE_DO_COMBINADO,
  MAIS_REACOES,
  nomeDaReacao,
  REACOES_RAPIDAS,
} from './regras-das-mensagens';

/**
 * As ações de uma mensagem: reagir em cima e, embaixo, virar combinado, responder, copiar, editar, apagar e denunciar. No
 * computador, junto do botão ou do ponteiro; no celular, a tela escurece e a mensagem fica em destaque.
 */
@Component({
  selector: 'app-menu-da-mensagem',
  imports: [NgTemplateOutlet, Icone, MenuFlutuante],
  template: `
    @if (estreito) {
      <dialog #folha aria-label="Ações da mensagem" (click)="fundo($event)" (close)="fechar()">
        <div class="folha" [class.minha]="m.minha">
          <ng-container [ngTemplateOutlet]="reacoes" />
          <p class="mensagem">
            <span>{{ resumo }}</span>
          </p>
          <div class="lista"><ng-container [ngTemplateOutlet]="opcoes" /></div>
        </div>
      </dialog>
    } @else {
      <app-menu-flutuante
        rotulo="Ações da mensagem"
        [ancora]="aberto.ancora"
        [alinhar]="m.minha ? 'fim' : 'inicio'"
        (fechou)="fechar()"
      >
        <ng-container [ngTemplateOutlet]="reacoes" />
        <ng-container [ngTemplateOutlet]="opcoes" />
      </app-menu-flutuante>
    }

    <ng-template #reacoes>
      @if (mesa.podeEscrever()) {
        <div class="reacoes" [class.todas]="todas()" role="group" aria-label="Reagir" data-linha>
          @for (r of todas() ? completas : rapidas; track r) {
            <button
              type="button"
              [class.minha]="r === minha"
              [attr.aria-label]="nomeDaReacao(r)"
              [attr.aria-pressed]="r === minha"
              [title]="nomeDaReacao(r)"
              (click)="escolher(r)"
            >
              {{ r }}
            </button>
          }
          @if (!todas()) {
            <button
              type="button"
              class="mais"
              data-fica
              aria-label="Mais reações"
              title="Mais reações"
              (click)="todas.set(true)"
            >
              <app-icone nome="mais" [tamanho]="20" [espessura]="1.9" />
            </button>
          }
        </div>
      }
    </ng-template>

    <ng-template #opcoes>
      @if (mesa.podeEscrever()) {
        @if (podeCombinar()) {
          <button type="button" class="mi mi-verde" (click)="agir(combinar)">
            <app-icone nome="combinado" [tamanho]="21" [espessura]="1.8" /> Virar combinado
          </button>
        }
        <button type="button" class="mi" (click)="agir(responder)">
          <app-icone nome="responder" [tamanho]="21" [espessura]="1.8" /> Responder
        </button>
      }
      @if (mesa.textoDe(m) && mesa.vista(m)) {
        <button type="button" class="mi" (click)="agir(copiar)">
          <app-icone nome="copiar" [tamanho]="21" [espessura]="1.8" /> Copiar
        </button>
      }
      @if (mesa.podeEditar(m)) {
        <button type="button" class="mi" (click)="agir(editar)">
          <app-icone nome="lapis" [tamanho]="21" [espessura]="1.8" /> Editar
        </button>
      }
      @if (m.minha) {
        <button type="button" class="mi mi-perigo" (click)="agir(apagar)">
          <app-icone nome="lixeira" [tamanho]="21" [espessura]="1.8" /> Apagar
        </button>
      } @else {
        <button type="button" class="mi mi-perigo" (click)="agir(denunciar)">
          <app-icone nome="bandeira" [tamanho]="21" [espessura]="1.8" /> Denunciar
        </button>
      }
    </ng-template>
  `,
  styleUrls: ['./menu-flutuante-itens.css', './menu-da-mensagem.css'],
})
export class MenuDaMensagem {
  protected readonly mesa = inject(MesaDaConversa);
  private readonly folha = viewChild<ElementRef<HTMLDialogElement>>('folha');
  /** O menu não muda de mensagem enquanto está aberto (a conversa pode mudar por trás). */
  protected readonly aberto: MenuAberto = this.mesa.menu()!;
  protected readonly m = this.aberto.mensagem;
  protected readonly estreito = inject(TelaDoPortal).largura() < 600;
  private readonly foco = inject(DOCUMENT).activeElement;

  protected readonly rapidas = REACOES_RAPIDAS;
  protected readonly completas = [...REACOES_RAPIDAS, ...MAIS_REACOES];
  protected readonly nomeDaReacao = nomeDaReacao;
  protected readonly minha = this.m.reacoes.find((r) => r.minha)?.reacao ?? null;
  protected readonly todas = signal(
    !!this.minha && !(REACOES_RAPIDAS as readonly string[]).includes(this.minha),
  );
  protected readonly resumo = this.mesa.vista(this.m)
    ? this.mesa.descricaoDe(this.m)
    : 'Esta mensagem pode ofender.';
  protected readonly podeCombinar = computed(
    () =>
      (this.m.tipo === 'texto' || this.m.tipo === 'trecho') &&
      this.mesa.vista(this.m) &&
      this.mesa.meusAbertos() < COMBINADOS_ABERTOS,
  );
  /** O que fazer depois que o menu fechar: a janela que abre em seguida guarda o foco certo. */
  private depois: (() => void) | null = null;

  constructor() {
    if (this.estreito) afterNextRender(() => this.folha()?.nativeElement.showModal());
  }

  protected escolher(r: string): void {
    this.agir(() => void this.mesa.reagir(this.m, r));
  }

  protected agir(f: () => void): void {
    this.depois = f;
    // No computador, o próprio menu fecha com o clique; a folha do celular fecha aqui.
    this.folha()?.nativeElement.close();
  }

  protected readonly responder = () => this.mesa.responder(this.m);
  protected readonly copiar = () => void this.mesa.copiar(this.m);
  protected readonly editar = () => this.mesa.editar(this.m);
  protected readonly apagar = () => this.mesa.janela.set({ qual: 'apagar', mensagem: this.m });
  protected readonly denunciar = () =>
    this.mesa.janela.set({ qual: 'denunciar', marcada: this.m.seq });
  /** Uma mensagem curta já vira o texto do combinado; uma longa fica para a pessoa resumir. */
  protected readonly combinar = () => {
    const texto = this.m.texto?.trim() ?? '';
    this.mesa.janela.set({
      qual: 'combinado',
      texto: this.m.minha && texto.length <= LIMITE_DO_COMBINADO ? texto : '',
      trecho: this.m.trecho,
    });
  };

  protected fundo(e: MouseEvent): void {
    const alvo = e.target as HTMLElement;
    if (!alvo.closest('button, .mensagem')) this.folha()?.nativeElement.close();
  }

  protected fechar(): void {
    this.mesa.menu.set(null);
    if (this.foco instanceof HTMLElement && this.foco.isConnected)
      this.foco.focus({ preventScroll: true });
    this.depois?.();
    this.depois = null;
  }
}
