import { Component, computed, inject, input, signal } from '@angular/core';

import { Icone, NomeDoIcone } from '../icone';
import { Avaliacao, PortalEstado } from '../portal-estado';

const OPCOES: { valor: Avaliacao; rotulo: string; icone: NomeDoIcone }[] = [
  { valor: 'nao', rotulo: 'Não é para mim', icone: 'polegar-baixo' },
  { valor: 'gostei', rotulo: 'Gostei', icone: 'polegar' },
  { valor: 'amei', rotulo: 'Amei!', icone: 'coracao' },
];

/**
 * O botão de avaliação: parado mostra a avaliação atual; com o mouse (ou o foco) em cima, abre as
 * três opções. Escolher a mesma de novo tira a avaliação.
 */
@Component({
  selector: 'app-portal-avaliacao',
  imports: [Icone],
  template: `
    <div class="pl-aval" (mouseenter)="aberta.set(true)" (mouseleave)="aberta.set(false)" (focusout)="saiu($event)">
      <button
        type="button"
        class="pl-circulo pl-aval-botao"
        [attr.aria-label]="rotuloAtual()"
        [attr.aria-expanded]="aberta()"
        (click)="aberta.set(true)"
        (focus)="aberta.set(true)"
      >
        <app-icone [nome]="iconeAtual()" [tamanho]="20" [cheio]="!!atual()" />
      </button>
      @if (aberta()) {
        <div class="pl-aval-opcoes" role="group" aria-label="Avalie este título" animate.enter="pl-aval-entra">
          @for (opcao of opcoes; track opcao.valor) {
            <button
              type="button"
              class="pl-aval-opcao"
              [class.escolhida]="atual() === opcao.valor"
              [attr.aria-pressed]="atual() === opcao.valor"
              [attr.aria-label]="atual() === opcao.valor ? opcao.rotulo + ' (escolha de novo para tirar)' : 'Avaliar: ' + opcao.rotulo"
              (click)="estado.avaliar(tituloId(), opcao.valor)"
            >
              <app-icone [nome]="opcao.icone" [tamanho]="22" [cheio]="atual() === opcao.valor" />
              <span class="pl-aval-dica" aria-hidden="true">{{ opcao.rotulo }}</span>
            </button>
          }
        </div>
      }
    </div>
  `,
  styleUrls: ['../portal-base.css', './portal-avaliacao.css'],
})
export class PortalAvaliacao {
  readonly tituloId = input.required<string>();

  protected readonly estado = inject(PortalEstado);
  protected readonly opcoes = OPCOES;
  protected readonly aberta = signal(false);

  protected readonly atual = computed(() => this.estado.avaliacao(this.tituloId()));
  protected readonly iconeAtual = computed<NomeDoIcone>(
    () => OPCOES.find((o) => o.valor === this.atual())?.icone ?? 'polegar',
  );
  protected readonly rotuloAtual = computed(() => {
    const opcao = OPCOES.find((o) => o.valor === this.atual());
    return opcao ? `Sua avaliação: ${opcao.rotulo}` : 'Avaliar';
  });

  protected saiu(evento: FocusEvent): void {
    const destino = evento.relatedTarget as Node | null;
    if (!destino || !(evento.currentTarget as HTMLElement).contains(destino)) this.aberta.set(false);
  }
}
