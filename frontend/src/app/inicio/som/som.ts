import { DestroyRef, inject, Injectable, signal } from '@angular/core';

import { lerAparelho } from '../motor/aparelho';
import { Rolagem } from '../motor/rolagem';
import type { NomeDoSom, Trilha } from './trilha';

/** O som cabe onde as cenas andam e não se gastam os dados de ninguém. Só no navegador. */
export function podeTocar(): boolean {
  const { semMovimento, economia } = lerAparelho();
  return !semMovimento && !economia && 'AudioContext' in window;
}

/**
 * O som da página inicial. Começa sempre desligado: nada é baixado antes de a pessoa ligar, no cabeçalho, e a escolha não fica
 * guardada. Quem toca é a Trilha. Vale enquanto a página inicial estiver aberta.
 */
@Injectable()
export class Som {
  readonly ligado = signal(false);
  /** A pessoa já ligou o som nesta visita: o botão não sai mais do cabeçalho. */
  readonly usado = signal(false);

  private readonly rolagem = inject(Rolagem);
  private audio?: AudioContext;
  private trilha?: Trilha;
  private saiu = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.saiu = true;
      this.trilha?.fechar();
    });
  }

  alternar(): void {
    this.usado.set(true);
    this.ligado.update((antes) => !antes);
    if (this.trilha) this.trilha.ligar(this.ligado());
    // O navegador só deixa tocar o que nasce dentro do toque da pessoa.
    else this.audio ??= this.abrir(new AudioContext());
  }

  tocar(nome: NomeDoSom): void {
    this.trilha?.tocar(nome);
  }

  private abrir(audio: AudioContext): AudioContext {
    import('./trilha')
      .then(({ Trilha }) => {
        if (this.saiu) return audio.close();
        this.trilha = new Trilha(audio, this.rolagem);
        this.trilha.ligar(this.ligado());
        return this.trilha.pronta;
      })
      .catch(() => {
        // A rede caiu no meio: o som desliga, e o próximo toque tenta de novo.
        this.trilha?.fechar();
        this.trilha = this.audio = undefined;
        this.ligado.set(false);
      });
    return audio;
  }
}
