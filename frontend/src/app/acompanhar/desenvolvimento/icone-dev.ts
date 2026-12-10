import { Component, computed, input } from '@angular/core';

/** Os ícones da aba Desenvolvimento: traços de 24 × 24, na cor do texto. */
const CAMINHOS: Record<string, string> = {
  risco: 'M12 4.5l8.5 15h-17zM12 10v4.2M12 16.9v.1',
  parou: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM10 9v6M14 9v6',
  desafio: 'M9 4.5h6v3H9zM7.5 6H6v14h12V6h-1.5M9 13.2l2 2 4-4.2',
  prazo: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  conquista: 'M8 4h8v4a4 4 0 0 1-8 0V4zM12 12v4M8.5 20h7M10 16h4M8 6H5a3 3 0 0 0 3 3M16 6h3a3 3 0 0 1-3 3',
  pdi: 'M6 20.5V4M6 4.5h11l-2.5 4 2.5 4H6',
  convite: 'M3.5 6h17v12h-17zM4.5 7l7.5 6 7.5-6',
  indicar: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12.4v-.8',
  mentoria: 'M3.5 7h11v10h-11zM14.5 10.5l6-3.5v10l-6-3.5',
  play: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM10.3 8.9v6.2l5-3.1z',
  brilho: 'M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8zM18.5 3.5v3M17 5h3',
  seta: 'M5 12h14m-6-6 6 6-6 6',
  baixo: 'M6 9l6 6 6-6',
  fechar: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  mais: 'M12 5v14M5 12h14',
  calendario: 'M4.5 6h15v14h-15zM4.5 10h15M9 4v4M15 4v4',
  estrela: 'M12 4.8l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 10l5-.7z',
  polegar: 'M7.5 10.5v9.5H4v-9.5zM7.5 10.5l3.7-6.8a1.9 1.9 0 0 1 3.5 1.3l-.9 4h4.9a1.8 1.8 0 0 1 1.8 2.2l-1.6 6.9a2.3 2.3 0 0 1-2.2 1.9H7.5',
  sino: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5h-14zM10 20.5h4',
  cadeado: 'M5.5 11h13v9h-13zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  copiar: 'M8.5 8.5h11v11h-11zM5 15.5V4.5h11',
  pauta: 'M6 4.5h12v15H6zM9 9h6M9 12.5h6M9 16h3.5',
  celular: 'M8 3.5h8v17H8zM11 17.5h2',
  computador: 'M3.5 5.5h17v11h-17zM9 20h6M12 16.5V20',
  subiu: 'M12 18V6M6.5 11.5 12 6l5.5 5.5',
  desceu: 'M12 6v12M6.5 12.5 12 18l5.5-5.5',
  lixo: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  aviao: 'M20.5 3.5 3.5 10.5l6.5 2.5 2.5 6.5z',
  olho: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  documento: 'M6.5 3.5h7.5l4 4v13H6.5zM14 3.5v4h4M9.5 12.5h5.5M9.5 16h5.5',
  impressora: 'M7 9V3.5h10V9M7 17.5H4.5V9h15v8.5H17M7 14h10v6.5H7z',
  abrir: 'M13.5 4.5h6v6M19.5 4.5 11 13M17.5 13.5v6h-13v-13h6',
  baixar: 'M12 4v11M7 10.5l5 5 5-5M5 19.5h14',
  planilha: 'M4.5 4.5h15v15h-15zM4.5 9.5h15M4.5 14.5h15M10 9.5v10',
};

@Component({
  selector: 'app-icone-dev',
  host: { class: 'inline-flex shrink-0', 'aria-hidden': 'true' },
  template: `
    <svg [attr.width]="tamanho()" [attr.height]="tamanho()" viewBox="0 0 24 24" fill="none" stroke="currentColor" [attr.stroke-width]="traco()" stroke-linecap="round" stroke-linejoin="round">
      <path [attr.d]="caminho()" />
    </svg>
  `,
})
export class IconeDev {
  readonly nome = input.required<string>();
  readonly tamanho = input(20);
  readonly traco = input(2);
  protected readonly caminho = computed(() => CAMINHOS[this.nome()] ?? this.nome());
}
