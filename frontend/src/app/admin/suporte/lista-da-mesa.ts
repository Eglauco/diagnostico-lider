import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { Icone } from '../../portal/icone';
import { CentralDoSuporte } from './central-do-suporte';
import {
  desde,
  emAndamento,
  NOME_DA_SITUACAO,
  primeiroNome,
  quantoTempo,
} from './contas-do-suporte';
import type { SituacaoDeQuemAtende } from './dados-do-suporte';
import { ItemDaMesa } from './item-da-mesa';
import { Rosto } from './rosto';

/** A coluna da esquerda: começar a atender, chamar o próximo, a fila, as minhas conversas, as do time e quem está atendendo. */
@Component({
  selector: 'app-lista-da-mesa',
  imports: [Icone, ItemDaMesa, Rosto, RouterLink],
  styleUrls: ['./suporte.css', './lista-da-mesa.css'],
  templateUrl: './lista-da-mesa.html',
})
export class ListaDaMesa {
  protected readonly central = inject(CentralDoSuporte);
  private readonly router = inject(Router);

  /** O atendimento que está na tela (nulo: nenhum). */
  readonly aberto = input<number | null>(null);

  protected readonly numero = numero;
  protected readonly nomes = NOME_DA_SITUACAO;
  protected readonly mesa = this.central.mesa;
  protected readonly chamando = signal(false);

  protected readonly primeiro = computed(() => this.mesa()?.fila[0] ?? null);
  /** Some quando outra pessoa chega à frente da fila: "Não há mais ninguém" não fica embaixo do nome dela. */
  protected readonly falha = linkedSignal<number | null, string | null>({
    source: () => this.primeiro()?.id ?? null,
    computation: (id, antes) =>
      id === null || id === antes?.source ? (antes?.value ?? null) : null,
  });
  protected readonly esperaDoPrimeiro = computed(() => {
    const p = this.primeiro();
    if (!p) return '';
    return `${primeiroNome(p.nome)} espera há ${quantoTempo(desde(p.naFilaDesde, this.central.relogio()))}`;
  });
  /** Quantas conversas minhas estão andando: a de quem parou de responder não ocupa lugar. */
  protected readonly andando = computed(() => {
    const m = this.mesa();
    return m ? emAndamento(m.minhas, m.prazos.podeEncerrarEm, this.central.relogio()) : 0;
  });
  /** Já está com o combinado por pessoa: pode pegar mais, mas a tela avisa. */
  protected readonly cheia = computed(() => {
    const m = this.mesa();
    return !!m && this.andando() >= m.prazos.porPessoa;
  });
  /** Quem está atendendo agora vem primeiro; quem está fora, por último. */
  protected readonly equipe = computed(() => {
    const ordem: Record<SituacaoDeQuemAtende, number> = { disponivel: 0, pausa: 1, fora: 2 };
    return [...(this.mesa()?.equipe ?? [])].sort((a, b) => ordem[a.situacao] - ordem[b.situacao]);
  });

  protected async situar(situacao: SituacaoDeQuemAtende): Promise<void> {
    this.falha.set(await this.central.situar(situacao));
  }

  protected async proximo(): Promise<void> {
    if (this.chamando()) return;
    this.chamando.set(true);
    this.falha.set(null);
    const r = await this.central.proximo();
    this.chamando.set(false);
    if (r.falha) this.falha.set(r.falha);
    else if (r.id === null)
      this.falha.set('Outra pessoa acabou de assumir. Não há mais ninguém na fila.');
    else {
      await this.router.navigate([], {
        queryParams: { atendimento: r.id },
        replaceUrl: this.aberto() !== null,
        state: MANTER_ROLAGEM,
      });
    }
  }
}
