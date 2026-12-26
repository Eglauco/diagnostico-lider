import { inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';

/**
 * A descrição de uma página que sai pronta do build, para o Google e para a prévia do link no WhatsApp. Chame no construtor. O
 * título vem da rota, e o que leva o endereço do site (canonical, og:url e og:image) entra no servidor.
 */
export function descreverPagina(titulo: string, descricao: string): void {
  const meta = inject(Meta);
  meta.updateTag({ name: 'description', content: descricao });
  meta.updateTag({ property: 'og:title', content: titulo });
  meta.updateTag({ property: 'og:description', content: descricao });
}
