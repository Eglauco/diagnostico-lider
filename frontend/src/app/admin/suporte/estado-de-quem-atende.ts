import { Component, computed, effect, inject, signal } from '@angular/core';

import { Icone } from '../../portal/icone';
import { CentralDoSuporte } from './central-do-suporte';
import { NOME_DA_SITUACAO } from './contas-do-suporte';
import type { SituacaoDeQuemAtende } from './dados-do-suporte';
import { MenuSuspenso } from './menu-suspenso';

const SITUACOES: { id: SituacaoDeQuemAtende; explica: string }[] = [
  { id: 'disponivel', explica: 'A fila toca para você.' },
  { id: 'pausa', explica: 'Suas conversas continuam, e a fila não toca.' },
  { id: 'fora', explica: 'Quem espera a sua resposta volta para a fila.' },
];
/** Quanto tempo o que não deu certo fica embaixo do botão (ms). */
const A_FALHA_FICA = 10_000;

/**
 * O alto da central: se o Suporte está aberto agora e o botão de quem atende, que muda entre disponível, em pausa e fora e cuida do
 * som e dos avisos do navegador.
 */
@Component({
  selector: 'app-estado-de-quem-atende',
  imports: [Icone, MenuSuspenso],
  styleUrls: ['./suporte.css', './menu-suspenso.css'],
  styles: `
    :host {
      position: relative;
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 14px;
    }
    .horario {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 8px;
      color: var(--color-abeto-2);
      font-size: 14px;
      line-height: 1.3;
    }
    .horario strong {
      color: var(--color-abeto);
      font-weight: 600;
    }
    .luz {
      width: 9px;
      height: 9px;
      flex: none;
      border-radius: 50%;
      background: var(--color-abeto-3);
    }
    .luz.aberto {
      background: var(--color-ascensao);
    }
    :host ::ng-deep .gatilho.estado {
      min-height: 44px;
      gap: 9px;
      padding: 0 14px 0 16px;
      border-radius: 999px;
      background: #fff;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      font-size: 15px;
      font-weight: 650;
      white-space: nowrap;
      transition: box-shadow 160ms;
    }
    :host ::ng-deep .gatilho.estado:hover {
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
    }
    .ponto {
      width: 11px;
      height: 11px;
      flex: none;
      border-radius: 50%;
      background: var(--color-ascensao);
    }
    .ponto.pausa {
      background: linear-gradient(90deg, var(--color-plato) 50%, #f3d9a8 50%);
    }
    .ponto.fora {
      background: transparent;
      box-shadow: inset 0 0 0 2px var(--color-abeto-3);
    }
    .marca {
      margin-left: auto;
      color: var(--color-abeto) !important;
    }
    .nao-deu {
      position: absolute;
      z-index: 29;
      top: calc(100% + 8px);
      right: 0;
      width: max-content;
      max-width: min(20rem, calc(100vw - 32px));
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--color-travada-suave);
      box-shadow: 0 18px 40px -22px rgb(15 43 38 / 0.6);
      color: var(--tom-urgente);
      font-size: 14.5px;
      font-weight: 600;
      line-height: 1.4;
    }
    .quadro {
      padding: 6px 12px 8px;
      color: var(--color-abeto-2);
      font-size: 13.5px;
      line-height: 1.45;
    }
    .chave {
      position: relative;
      width: 44px;
      height: 26px;
      flex: none;
      margin-left: auto;
      border-radius: 999px;
      background: var(--color-linha);
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
    }
    .chave::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgb(15 43 38 / 0.3);
      transition: transform 200ms var(--ease-mola);
    }
    .chave.ligada {
      background: var(--color-ascensao);
      box-shadow: none;
    }
    .chave.ligada::after {
      transform: translateX(18px);
    }
    kbd {
      display: inline-block;
      min-width: 22px;
      padding: 1px 6px;
      border-radius: 6px;
      background: var(--color-nevoa);
      color: var(--color-abeto);
      font: 600 12px/1.5 var(--font-sans);
      text-align: center;
    }
    dl {
      display: grid;
      grid-template-columns: auto 1fr;
      align-items: baseline;
      gap: 6px 10px;
    }
  `,
  template: `
    @if (mesa(); as m) {
      <p class="horario">
        <span class="luz" [class.aberto]="m.funcionamento.aberto" aria-hidden="true"></span>
        <span class="min-w-0">
          <strong>{{ m.funcionamento.titulo }}</strong>
          <span class="max-sm:sr-only"> · {{ m.funcionamento.frase }}</span>
        </span>
      </p>
    }
    <app-menu-suspenso classe="estado" class="shrink-0">
      <span botao class="ponto" [class]="situacao()" aria-hidden="true"></span>
      <span botao>{{ mudando() ? 'Mudando…' : nomes[situacao()] }}</span>
      <app-icone botao nome="seta-baixo" [tamanho]="16" />

      <div role="group" aria-label="Seu estado no atendimento">
        @for (s of situacoes; track s.id) {
          <button
            type="button"
            class="opcao-do-menu"
            [attr.aria-pressed]="situacao() === s.id"
            (click)="situar(s.id)"
          >
            <span class="ponto" [class]="s.id" aria-hidden="true"></span>
            <span>
              {{ nomes[s.id] }}
              <small>{{ s.explica }}</small>
            </span>
            @if (situacao() === s.id) {
              <app-icone class="marca" nome="ok" [tamanho]="18" />
            }
          </button>
        }
      </div>
      <div class="divisa"></div>
      <button
        type="button"
        class="opcao-do-menu"
        data-fica
        role="switch"
        [attr.aria-checked]="toques.som()"
        (click)="toques.ligarSom(!toques.som())"
      >
        <app-icone [nome]="toques.som() ? 'som' : 'mudo'" [tamanho]="20" />
        <span>
          Som
          <small>Na fila e nas suas conversas, neste navegador.</small>
        </span>
        <span class="chave" [class.ligada]="toques.som()" aria-hidden="true"></span>
      </button>
      @switch (toques.avisos()) {
        @case ('default') {
          <button type="button" class="opcao-do-menu" data-fica (click)="toques.pedirAvisos()">
            <app-icone nome="sino" [tamanho]="20" />
            <span>
              Ligar os avisos do navegador
              <small>Aparecem mesmo com outra janela na frente.</small>
            </span>
          </button>
        }
        @case ('denied') {
          <p class="quadro">
            Os avisos estão bloqueados neste navegador. Para liberar, clique no ícone ao lado do
            endereço do site e permita as notificações.
          </p>
        }
      }
      <div class="divisa"></div>
      <div class="quadro" data-fica>
        <p>Deixe esta aba aberta enquanto atende. Fixada, o navegador não a coloca para dormir.</p>
        <dl class="mt-3">
          <dt><kbd>/</kbd></dt>
          <dd>Respostas prontas</dd>
          <dt><kbd>Shift</kbd> <kbd>Enter</kbd></dt>
          <dd>Pular uma linha</dd>
          <dt><kbd>Alt</kbd> <kbd>↑</kbd> <kbd>↓</kbd></dt>
          <dd>Trocar de conversa</dd>
        </dl>
      </div>
    </app-menu-suspenso>
    @if (falha(); as f) {
      <p class="nao-deu" role="alert">{{ f }}</p>
    }
  `,
})
export class EstadoDeQuemAtende {
  private readonly central = inject(CentralDoSuporte);

  protected readonly toques = this.central.toques;
  protected readonly mesa = this.central.mesa;
  protected readonly situacao = this.central.situacao;
  protected readonly mudando = computed(() => this.central.mudando() !== null);
  protected readonly falha = signal<string | null>(null);
  protected readonly situacoes = SITUACOES;
  protected readonly nomes = NOME_DA_SITUACAO;

  constructor() {
    effect((onCleanup) => {
      if (!this.falha()) return;
      const espera = setTimeout(() => this.falha.set(null), A_FALHA_FICA);
      onCleanup(() => clearTimeout(espera));
    });
  }

  protected async situar(situacao: SituacaoDeQuemAtende): Promise<void> {
    this.falha.set(null);
    if (situacao === this.situacao()) {
      this.central.deixarAssim();
      return;
    }
    this.falha.set(await this.central.situar(situacao));
  }
}
