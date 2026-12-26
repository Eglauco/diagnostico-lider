import { Directive, ElementRef, inject, input } from '@angular/core';

/**
 * O botão que só aparece num ponto da cena (0 a 1 do trecho preso). Ele fica na página o tempo todo, para o leitor de tela e
 * para o teclado: quando o foco chega nele, a página vai até onde ele aparece.
 */
@Directive({ selector: '[appApareceEm]', host: { '(focusin)': 'mostrar($event.target)' } })
export class ApareceEm {
  readonly appApareceEm = input.required<number>();
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected mostrar(alvo: EventTarget | null): void {
    const preso = this.el.closest('.preso')!;
    // Com o mouse ou o dedo, quem clicou já estava vendo. E, na cena parada, tudo está à vista.
    if (!(alvo as Element).matches(':focus-visible')) return;
    if (getComputedStyle(preso).position !== 'sticky') return;
    // No quadro seguinte: o navegador ainda rola por conta dele quando o foco muda.
    requestAnimationFrame(() => {
      const { top, height } = preso.parentElement!.getBoundingClientRect();
      const ali = (height - innerHeight) * this.appApareceEm();
      scrollBy({ top: top + ali, behavior: 'instant' });
    });
  }
}
