import { inject, Injectable, signal } from '@angular/core';

import { falhaDe, falhaDoCampo, situacaoDe } from '../../portal/comunidade/falhas-da-comunidade';
import { CentralDoSuporte } from './central-do-suporte';
import type { Ajustes } from './dados-do-suporte';
import type { PeriodoNaTela } from './horas-e-minutos';
import { SuporteApi } from './suporte-api';

const NAO_SALVOU = 'Não deu para salvar. Confira a internet e tente de novo.';

/**
 * Os ajustes do Suporte abertos na tela. Cada mudança grava na hora e volta com tudo como ficou no servidor. "onde" diz qual parte da
 * tela está gravando, gravou ou falhou, para o aviso aparecer ao lado do que a pessoa mexeu. O que ela escreveu e ainda não salvou (os
 * dias da semana, o recado) fica aqui: salvar outra coisa, trocar de parte ou ir atender não o perde.
 */
@Injectable()
export class OsAjustes {
  private readonly api = inject(SuporteApi);
  private readonly central = inject(CentralDoSuporte);

  readonly ajustes = signal<Ajustes | null>(null);
  readonly naoAbriu = signal<string | null>(null);
  readonly gravando = signal<string | null>(null);
  readonly gravado = signal<string | null>(null);
  /** Os dias da semana que a pessoa mudou e ainda não salvou. */
  readonly semana = signal<ReadonlyMap<number, PeriodoNaTela[]>>(new Map());
  /** O recado para todos que ainda não foi ao ar (nulo: o campo mostra o que está no ar). */
  readonly recado = signal<string | null>(null);

  private readonly erro = signal<{ onde: string; erro: unknown } | null>(null);
  private emCurso: Promise<boolean> | null = null;
  private readonly pedidas = new Set<string>();
  private leitura = 0;
  private fimDoAviso: ReturnType<typeof setTimeout> | undefined;

  async ler(): Promise<void> {
    const minha = ++this.leitura;
    this.naoAbriu.set(null);
    try {
      const como = await this.api.ajustes();
      // Uma gravação que terminou nesse meio-tempo trouxe algo mais novo.
      if (minha === this.leitura) this.ajustes.set(como);
    } catch (e) {
      if (minha === this.leitura) {
        this.naoAbriu.set(falhaDe(e, 'Não deu para abrir os ajustes. Confira a internet.'));
      }
    }
  }

  /**
   * Falso: não gravou, e {@link falha} diz por quê. Uma gravação por vez: a de outra parte espera a vez dela, e a da mesma parte é um
   * clique repetido, que não conta. cadaEscolha: numa lista, a escolha nova conta, e também espera.
   */
  async gravar(
    onde: string,
    pedido: (api: SuporteApi) => Promise<Ajustes>,
    cadaEscolha = false,
  ): Promise<boolean> {
    if (this.pedidas.has(onde) && !cadaEscolha) return false;
    this.pedidas.add(onde);
    while (this.emCurso) await this.emCurso;
    this.emCurso = this.gravarDeVez(onde, pedido);
    try {
      return await this.emCurso;
    } finally {
      this.emCurso = null;
      this.pedidas.delete(onde);
    }
  }

  private async gravarDeVez(
    onde: string,
    pedido: (api: SuporteApi) => Promise<Ajustes>,
  ): Promise<boolean> {
    this.gravando.set(onde);
    this.gravado.set(null);
    this.erro.set(null);
    try {
      const como = await pedido(this.api);
      this.leitura++;
      this.ajustes.set(como);
      this.central.mudaramOsAjustes(como);
      this.gravado.set(onde);
      clearTimeout(this.fimDoAviso);
      this.fimDoAviso = setTimeout(() => this.gravado.set(null), 4000);
      return true;
    } catch (e) {
      this.erro.set({ onde, erro: e });
      return false;
    } finally {
      this.gravando.set(null);
    }
  }

  /** O que deu errado nesta parte. Com o campo, só o que o servidor disse dele. */
  falha(onde: string, campo?: string): string | null {
    const e = this.erro();
    if (!e || e.onde !== onde) return null;
    return campo ? falhaDoCampo(e.erro, campo) : falhaDe(e.erro, NAO_SALVOU);
  }

  /** O servidor não gravou porque a tela estava velha: outra pessoa mudou isto antes. */
  conflito(onde: string): boolean {
    const e = this.erro();
    return e?.onde === onde && situacaoDe(e.erro) === 409;
  }

  semFalha(): void {
    this.erro.set(null);
  }
}
