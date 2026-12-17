import {
  afterNextRender,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';

/**
 * Avisa quando o elemento chega perto da tela: a rolagem infinita, em que o fim de uma lista carrega a próxima leva
 * sozinho. `margem` (px abaixo da tela) antecipa o aviso, para a leva entrar antes de a pessoa chegar ao fim; vale também
 * acima da tela, porque quem pula direto para o fim (a tecla End, a barra de rolagem arrastada) passa pelo elemento sem
 * que ele chegue a aparecer, e a lista pararia ali. `vigiar`
 * muda a cada leva: o elemento é observado de novo e, se ainda estiver perto da tela (tela alta, leva curta), avisa
 * outra vez, até encher a tela.
 */
@Directive({ selector: '[appAoAparecer]' })
export class AoAparecer {
  readonly margem = input(800);
  readonly vigiar = input<unknown>();
  readonly apareceu = output<void>();

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let observador: IntersectionObserver | null = null;
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      observador = new IntersectionObserver(
        (entradas) => {
          if (entradas.some((e) => e.isIntersecting)) this.apareceu.emit();
        },
        { rootMargin: `${this.margem()}px 0px ${this.margem()}px 0px` },
      );
      observador.observe(elemento);
    });
    effect(() => {
      this.vigiar();
      if (!observador) return;
      observador.unobserve(elemento);
      observador.observe(elemento);
    });
    inject(DestroyRef).onDestroy(() => observador?.disconnect());
  }
}
