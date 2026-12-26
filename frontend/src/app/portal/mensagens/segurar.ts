import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/** Quanto tempo o dedo fica parado para valer como "segurar" (ms), e quanto ele pode escorregar (px). */
const TEMPO = 450;
const FOLGA = 10;

/** Onde o menu abre: o ponto do clique direito ou do dedo (nulo: a tecla do menu do teclado). */
export type OndeSegurou = { x: number; y: number; toque: boolean } | null;

/**
 * Segurar no celular e o clique direito no computador, com o mesmo aviso. O iPhone não conta para a página que a pessoa
 * segurou, então o tempo é contado aqui; no Android os dois chegam, e o segundo é ignorado. O toque que vem depois de
 * segurar não abre o link.
 */
@Directive({
  selector: '[appSegurar]',
  host: {
    '(pointerdown)': 'desceu($event)',
    '(pointermove)': 'andou($event)',
    '(pointerup)': 'soltou()',
    '(pointercancel)': 'soltou()',
    '(contextmenu)': 'cliqueDireito($event)',
  },
})
export class Segurar {
  readonly appSegurar = output<OndeSegurou>();

  private relogio: ReturnType<typeof setTimeout> | undefined;
  private inicio = { x: 0, y: 0 };
  private segurouEm = 0;

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // Na captura: chega antes do routerLink do mesmo elemento.
    const depois = (e: Event) => {
      if (Date.now() - this.segurouEm > 700) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    elemento.addEventListener('click', depois, { capture: true });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.relogio);
      elemento.removeEventListener('click', depois, { capture: true });
    });
  }

  protected desceu(e: PointerEvent): void {
    clearTimeout(this.relogio);
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    this.inicio = { x: e.clientX, y: e.clientY };
    this.relogio = setTimeout(() => {
      this.segurouEm = Date.now();
      if ('vibrate' in navigator) navigator.vibrate(10);
      this.appSegurar.emit({ ...this.inicio, toque: true });
    }, TEMPO);
  }

  protected andou(e: PointerEvent): void {
    if (Math.hypot(e.clientX - this.inicio.x, e.clientY - this.inicio.y) > FOLGA)
      clearTimeout(this.relogio);
  }

  protected soltou(): void {
    clearTimeout(this.relogio);
    // O clique que vem logo depois de soltar também não vale.
    if (Date.now() - this.segurouEm < 4_000 && this.segurouEm) this.segurouEm = Date.now();
  }

  protected cliqueDireito(e: MouseEvent): void {
    e.preventDefault();
    clearTimeout(this.relogio);
    if (Date.now() - this.segurouEm < 1_500) return;
    const toque = (e as PointerEvent).pointerType === 'touch';
    if (toque) this.segurouEm = Date.now();
    this.appSegurar.emit(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY, toque } : null);
  }
}
