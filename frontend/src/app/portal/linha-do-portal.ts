import { HttpClient } from '@angular/common/http';
import { DOCUMENT, effect, inject, Service, untracked } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { LinhaAoVivo } from '../compartilhado/linha-ao-vivo';
import { situacaoDe } from './comunidade/falhas-da-comunidade';
import { ContaPortal } from './conta/conta-portal';

const ENDERECO = '/api/portal/tempo-real';
/** Um pedido leve, só para saber se a sessão ainda vale. */
const CONFERE_A_SESSAO = '/api/portal/suporte/agora';
const DEMORA = 20_000;

/** Quem escuta a linha: cada aviso diz de quem é pelo "t", e o que não é seu, ignore. */
export interface OuvinteDaLinha {
  recebeu: (aviso: { t: string }) => void;
  /** A linha abriu (a primeira vez também): o que aconteceu até agora precisa ser buscado. */
  abriu: () => void;
}

/**
 * A linha do portal com o servidor: uma por aba, dividida pelas Mensagens e pelo Suporte. Abre com o primeiro que escuta, fecha
 * com o último e troca junto com a conta: a marca dela vai no endereço, e o servidor recusa a de outra pessoa
 * (EntradaNaLinha.java).
 */
@Service()
export class LinhaDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly linha = new LinhaAoVivo<{ t: string }>(inject(DOCUMENT));
  private readonly ouvintes = new Set<OuvinteDaLinha>();
  private marca: string | null = null;

  /** Aberta: ninguém precisa consultar de tempos em tempos. */
  readonly aberta = this.linha.aberta.asReadonly();

  constructor() {
    effect(() => {
      const marca = this.conta.pessoa()?.conta ?? null;
      untracked(() => {
        if (marca === this.marca) return;
        this.linha.desligar();
        this.marca = marca;
        this.abrir();
      });
    });
  }

  /** Escuta até chamar a função devolvida. */
  ouvir(quem: OuvinteDaLinha): () => void {
    this.ouvintes.add(quem);
    // Chegou com a linha já aberta por outro: o que aconteceu antes também precisa ser buscado.
    if (this.aberta()) queueMicrotask(() => this.ouvintes.has(quem) && quem.abriu());
    else this.abrir();
    return () => {
      this.ouvintes.delete(quem);
      if (!this.ouvintes.size) this.linha.desligar();
    };
  }

  /** Conta uma coisa que só passa ("digitando", "suporte-aqui"). */
  dizer(aviso: { t: string } & Record<string, unknown>): void {
    this.linha.dizer(aviso);
  }

  private abrir(): void {
    this.marca ??= untracked(this.conta.pessoa)?.conta ?? null;
    if (!this.marca || !this.ouvintes.size) return;
    this.linha.ligar({
      endereco: () => `${ENDERECO}?conta=${encodeURIComponent(this.marca ?? '')}`,
      recebeu: (aviso) => this.ouvintes.forEach((o) => o.recebeu(aviso)),
      abriu: () => this.ouvintes.forEach((o) => o.abriu()),
      sessaoVale: () => this.sessaoVale(),
    });
  }

  /**
   * A linha foi recusada: a sessão ainda vale? Se ela acabou, ou se outra conta entrou neste navegador, quem leva a pessoa para
   * o lugar certo é o contaEncerradaInterceptor, com a resposta deste pedido.
   */
  private async sessaoVale(): Promise<boolean> {
    try {
      await firstValueFrom(this.http.get(CONFERE_A_SESSAO).pipe(timeout(DEMORA)));
      return true;
    } catch (e) {
      return situacaoDe(e) !== 401;
    }
  }
}
