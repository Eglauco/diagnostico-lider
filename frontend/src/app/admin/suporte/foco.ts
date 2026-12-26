import { afterNextRender, ElementRef, inject, Injector } from '@angular/core';

/** A pessoa está escrevendo em outro campo: levar o cursor embora faria o resto do texto sair no lugar errado. */
export function escrevendoEmOutroCampo(este: HTMLElement): boolean {
  const onde = document.activeElement;
  return onde !== este && !!onde?.matches('input, textarea, select, [contenteditable]');
}

/**
 * Para depois de uma ação que tira da tela o botão usado: quem usa o teclado continua por perto, e não no começo da página. A função
 * devolvida leva o foco ao elemento pedido (um seletor, dentro do componente), só se ele se perdeu.
 */
export function seOFocoSumir(): (onde: string) => void {
  const pagina = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  return (onde) =>
    afterNextRender(
      () => {
        if (document.activeElement && document.activeElement !== document.body) return;
        pagina.querySelector<HTMLElement>(onde)?.focus({ preventScroll: true });
      },
      { injector },
    );
}
