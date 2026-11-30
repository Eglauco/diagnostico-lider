import { Location } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { NotasApresentacao } from '../apresentacao/notas-apresentacao';
import { Roteiro } from '../apresentacao/roteiro';
import { dadosDaApresentacao } from './dados-apresentacao';

/**
 * A janela das notas do apresentador (aberta pela apresentação, no notebook): a página inteira,
 * sem o cabeçalho e as abas do painel. ?apresentar=3: começa na tela 3; depois, as duas janelas
 * andam juntas pelo BroadcastChannel.
 */
@Component({
  selector: 'app-notas-pagina',
  imports: [NotasApresentacao],
  host: { class: 'block' },
  template: `
    @if (congelado(); as rt) {
      <app-notas-apresentacao [roteiro]="rt" [inicio]="inicio()" [empresaId]="empresaId()" (mudou)="mudouTela($event)" />
    } @else if (carregando()) {
      <div class="grid min-h-dvh place-items-center bg-[#0B1513]" aria-busy="true">
        <span class="size-8 animate-spin rounded-full border-[3px] border-white/20 border-t-white" aria-hidden="true"></span>
        <span class="sr-only">Carregando as notas…</span>
      </div>
    } @else {
      <div class="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 text-center">
        <p class="display text-[28px] leading-tight font-bold">{{ erro() ? 'Não foi possível abrir as notas' : 'O resultado do grupo ainda não abriu' }}</p>
        <p class="mt-3 text-[17px] text-abeto-2">
          {{ erro() ? 'Feche esta janela e clique em “Notas” de novo na apresentação.' : 'A apresentação começa quando o resultado abre, com 3 respostas.' }}
        </p>
      </div>
    }
  `,
})
export class NotasPagina {
  private readonly location = inject(Location);

  /** A empresa do endereço (/administrador/empresas/12/notas). */
  readonly id = input.required<string>();
  /** ?apresentar=3: a tela em que a apresentação estava ao abrir as notas. */
  readonly apresentar = input<string>();

  protected readonly empresaId = computed(() => Number(this.id()) || 0);
  protected readonly inicio = computed(() => {
    const n = Number(this.apresentar());
    return Number.isInteger(n) && n > 0 ? n : 1;
  });
  private readonly dados = dadosDaApresentacao(() => this.id());
  protected readonly carregando = computed(
    () => this.dados.resultado.isLoading() || this.dados.painel.isLoading() || this.dados.apresentador.isLoading(),
  );
  protected readonly erro = computed(() => !!(this.dados.resultado.error() || this.dados.painel.error()));
  /** O roteiro congela ao carregar: as notas não mudam no meio da reunião. */
  protected readonly congelado = signal<Roteiro | null>(null);

  constructor() {
    effect(() => {
      const roteiro = this.dados.roteiro();
      untracked(() => {
        if (roteiro && !this.congelado()) this.congelado.set(roteiro);
      });
    });

    const titulo = inject(Title);
    effect(() => {
      const nome = this.congelado()?.empresa.nome;
      titulo.setTitle(nome ? `Notas do apresentador · ${nome}` : 'Notas do apresentador · Administrador');
    });
  }

  /**
   * O endereço acompanha a tela (recarregar a janela volta para ela). Sem passar pelo roteador: a
   * navegação devolveria o título genérico da rota à janela.
   */
  protected mudouTela(n: number) {
    this.location.replaceState(this.location.path().split('?')[0], `apresentar=${n}`);
  }
}
