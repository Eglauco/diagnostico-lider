import { computed, effect, inject, Service, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** "(3) Início · Portal do Líder": quem está em outra aba vê que chegou algo. As Mensagens e o Suporte contam cada um o seu. */
@Service()
export class NumeroNoTitulo {
  private readonly titulo = inject(Title);
  private readonly partes = signal<Readonly<Record<string, number>>>({});
  private readonly total = computed(() =>
    Object.values(this.partes()).reduce((soma, n) => soma + n, 0),
  );
  /** O número que está no título foi posto daqui (o painel escreve o dele). */
  private meu = false;

  constructor() {
    effect(() => {
      this.total();
      untracked(() => this.escrever());
    });
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      // O roteador troca o título logo depois deste aviso.
      .subscribe(() => setTimeout(() => this.escrever()));
  }

  contar(parte: 'mensagens' | 'suporte', quantas: number): void {
    if ((this.partes()[parte] ?? 0) !== quantas)
      this.partes.update((p) => ({ ...p, [parte]: quantas }));
  }

  private escrever(): void {
    const n = this.total();
    if (!n && !this.meu) return;
    this.meu = n > 0;
    const atual = this.titulo.getTitle();
    const limpo = atual.replace(/^\(\d+\+?\) /, '');
    const novo = n ? `(${n > 99 ? '99+' : n}) ${limpo}` : limpo;
    if (novo !== atual) this.titulo.setTitle(novo);
  }
}
