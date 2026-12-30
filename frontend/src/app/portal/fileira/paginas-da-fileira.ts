import { computed, type Signal, signal } from '@angular/core';

/**
 * As páginas de uma fileira que anda pelas setas: qual é o primeiro cartão à mostra e para onde cada seta leva. Uma página é o que cabe na
 * tela. A última encosta no fim, em vez de sobrar espaço, e dali o avanço volta ao começo.
 */
export class PaginasDaFileira {
  /** O cartão que as setas puseram em primeiro (nulo: ninguém mexeu, e a fileira abre em `comeco`). */
  private readonly escolhido = signal<number | null>(null);

  constructor(
    private readonly quantos: Signal<number>,
    private readonly porPagina: Signal<number>,
    private readonly comeco: Signal<number> = signal(0),
  ) {}

  private readonly ultimo = computed(() => Math.max(0, this.quantos() - this.porPagina()));

  /** O primeiro cartão à mostra. Mudou a largura da janela, ele continua o mesmo. */
  readonly inicio = computed(() => Math.min(this.escolhido() ?? this.comeco(), this.ultimo()));
  readonly temMais = computed(() => this.ultimo() > 0);
  /** A seta de voltar só aparece depois do primeiro avanço, ou quando a fileira já abre no meio. */
  readonly temAntes = computed(
    () => this.temMais() && (this.escolhido() !== null || this.inicio() > 0),
  );

  visivel(indice: number): boolean {
    return indice >= this.inicio() && indice < this.inicio() + this.porPagina();
  }

  proxima(): void {
    const [inicio, ultimo] = [this.inicio(), this.ultimo()];
    this.escolhido.set(inicio >= ultimo ? 0 : Math.min(ultimo, inicio + this.porPagina()));
  }

  anterior(): void {
    const inicio = this.inicio();
    this.escolhido.set(inicio <= 0 ? this.ultimo() : Math.max(0, inicio - this.porPagina()));
  }
}
