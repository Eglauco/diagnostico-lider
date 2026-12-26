import { Directive, ElementRef, inject, input, output, signal } from '@angular/core';

/** As teclas que trocam o que está no campo: as setas, as letras e os números, e as de apagar. */
const TROCAM = /^(Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down)|Backspace|Delete|.)$/u;

/**
 * Uma lista ou uma data que já vale ao escolher. Com o mouse ou o dedo, na hora. Pelo teclado, cada seta (e cada número do ano) já
 * troca o que está no campo: vale com Enter ou ao sair dele, e Esc volta ao que era. Sem isso, descer três opções valeria as três.
 */
@Directive({
  selector: 'select[appValeAoEscolher], input[appValeAoEscolher]',
  exportAs: 'valeAoEscolher',
  host: {
    '(keydown)': 'teclou($any($event))',
    '(pointerdown)': 'peloTeclado = false',
    '(change)': 'trocou()',
    '(blur)': 'esperando() && confirmar()',
  },
})
export class ValeAoEscolher {
  private readonly campo =
    inject<ElementRef<HTMLSelectElement | HTMLInputElement>>(ElementRef).nativeElement;

  /** O que vale hoje: é para onde o campo volta com Esc. */
  readonly vale = input.required<string | number>({ alias: 'appValeAoEscolher' });
  readonly escolheu = output<string>();
  /** Escolhido pelo teclado, e ainda sem valer. */
  readonly esperando = signal(false);
  protected peloTeclado = false;

  protected teclou(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      this.peloTeclado = false;
      if (!this.esperando()) return;
      e.preventDefault();
      this.confirmar();
    } else if (e.key === 'Escape' && this.esperando()) {
      // O Esc é deste campo: a janela em volta não fecha.
      e.preventDefault();
      e.stopPropagation();
      this.voltar();
    } else if (TROCAM.test(e.key)) {
      this.peloTeclado = true;
    }
  }

  protected trocou(): void {
    if (this.peloTeclado) this.esperando.set(this.campo.value !== String(this.vale()));
    else this.confirmar();
  }

  protected confirmar(): void {
    this.esperando.set(false);
    if (this.campo.value !== String(this.vale())) this.escolheu.emit(this.campo.value);
  }

  /** Mostra de novo o que vale. */
  voltar(): void {
    this.esperando.set(false);
    this.campo.value = String(this.vale());
  }
}
