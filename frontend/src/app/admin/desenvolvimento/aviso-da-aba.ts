import { afterRenderEffect, Component, computed, DestroyRef, ElementRef, inject, input, OnInit, viewChild } from '@angular/core';

import { DadosDaAba } from './dados-da-aba';

/**
 * O aviso do que acabou de acontecer, com "Desfazer". A página tem um e cada folha (o painel do líder, a
 * pauta, a mensagem pronta...) tem o seu: a folha aberta deixa o resto da página por baixo e sem toque,
 * então o aviso aparece só no lugar de cima, dentro da folha. Ele sobe para a camada de cima da tela
 * (popover), por cima da própria folha.
 */
@Component({
  selector: 'app-aviso-da-aba',
  styleUrl: './aviso-da-aba.css',
  template: `
    <div aria-live="polite">
      @if (aqui() ? dados.aviso() : null; as a) {
        <div #caixa class="aviso-rh" [class]="'aviso-' + onde()" role="status" popover="manual">
          <span class="min-w-0 flex-1">{{ a.texto }}</span>
          @if (a.desfazer) {
            <button type="button" class="aviso-acao" (click)="a.desfazer()">Desfazer</button>
          }
        </div>
      }
    </div>
  `,
})
export class AvisoDaAba implements OnInit {
  /**
   * Onde está: na página (por baixo de todas as folhas), no painel do líder ou numa folha que sobe do
   * rodapé (lá, no celular e no tablet, o aviso fica no alto para não cobrir os botões dela).
   */
  readonly onde = input<'pagina' | 'painel' | 'folha'>('folha');

  protected readonly dados = inject(DadosDaAba);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lugar = {};
  protected readonly aqui = computed(() => this.dados.lugarDoAviso() === this.lugar);
  private readonly caixa = viewChild<ElementRef<HTMLElement>>('caixa');

  constructor() {
    // Sem popover no navegador, o aviso fica só fixo na tela (dentro da folha, ainda dá para tocar).
    afterRenderEffect(() => {
      const caixa = this.caixa()?.nativeElement;
      if (caixa && typeof caixa.showPopover === 'function' && !caixa.matches(':popover-open')) caixa.showPopover();
    });
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(this.dados.abrirLugarDoAviso(this.lugar, this.onde() === 'pagina'));
  }
}
