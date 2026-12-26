import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';

/** Copia um texto e diz que copiou. Se o navegador não deixar, diz isso: o texto está na tela para selecionar. */
@Component({
  selector: 'app-botao-de-copiar',
  host: { class: 'contents' },
  template: `
    <button type="button" class="botao-secundario" [class]="classe()" (click)="copiar($event)">
      {{ resposta() || rotulo() }}
    </button>
    <span class="sr-only" role="status">{{ resposta() }}</span>
  `,
})
export class BotaoDeCopiar {
  /** O texto, ou como montá-lo na hora (o endereço do site só existe no navegador). */
  readonly texto = input.required<string | (() => string)>();
  readonly rotulo = input.required<string>();
  readonly feito = input('Copiado');
  readonly classe = input('');

  private readonly situacao = signal<'parado' | 'copiou' | 'falhou'>('parado');
  protected readonly resposta = computed(() => {
    const s = this.situacao();
    return s === 'copiou' ? this.feito() : s === 'falhou' ? 'Não deu para copiar' : '';
  });
  private espera?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.espera));
  }

  protected async copiar(e: Event): Promise<void> {
    const botao = e.currentTarget as HTMLElement;
    const pedido = this.texto();
    const texto = typeof pedido === 'string' ? pedido : pedido();
    let copiou = true;
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      copiou = copiarDoJeitoAntigo(texto);
      botao.focus({ preventScroll: true });
    }
    this.situacao.set(copiou ? 'copiou' : 'falhou');
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.situacao.set('parado'), 2500);
  }
}

/** O navegador de dentro de outros aplicativos costuma recusar o jeito novo de copiar, e aceitar este. */
function copiarDoJeitoAntigo(texto: string): boolean {
  const campo = document.createElement('textarea');
  campo.value = texto;
  campo.readOnly = true;
  campo.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.append(campo);
  campo.select();
  campo.setSelectionRange(0, texto.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    campo.remove();
  }
}
