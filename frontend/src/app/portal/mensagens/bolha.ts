import { Component, computed, DOCUMENT, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { CartaoDoCombinado } from './cartao-do-combinado';
import { CartaoDoComoFoi } from './cartao-do-como-foi';
import { CartaoDoTrecho } from './cartao-do-trecho';
import { CartaoDosOlhares } from './cartao-dos-olhares';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import {
  asHoras,
  CORTE_DA_MENSAGEM,
  emFrases,
  horaDe,
  nomeDaReacao,
  pedacosDoTexto,
  soCarinhas,
} from './regras-das-mensagens';
import { type OndeSegurou, Segurar } from './segurar';
import type { NaTela } from './tipos-das-mensagens';

/** O que a hora da mensagem conta além dela mesma. */
export type EstadoDaMensagem = 'enviando' | 'falhou' | 'enviada' | 'lida' | null;

const NOMES_DOS_ESTADOS = {
  enviando: 'Enviando',
  falhou: 'Não enviada',
  enviada: 'Enviada',
  lida: 'Lida',
} as const;

/** O aviso embaixo do que chegou de quem você acabou de conhecer: fala da mensagem, nunca da pessoa. */
const ALERTAS = {
  link: 'Confira o endereço antes de abrir. Num link que chegou por mensagem, não digite a sua senha.',
  pix: 'Esta mensagem fala de pagamento. A plataforma nunca pede dinheiro por aqui.',
  fora: 'Esta mensagem chama você para conversar em outro lugar. Fora da plataforma, não conseguimos ajudar se algo der errado.',
} as const;

/**
 * Uma mensagem: a bolha de texto (com a citação, os links e o "Ler mais") ou o cartão da aula, do combinado ou dos dois
 * olhares. No computador, as ações aparecem ao lado quando o ponteiro ou o foco chega; o clique direito, segurar com o
 * dedo e o Enter abrem o menu. Arrastar para a direita com o dedo responde.
 */
@Component({
  selector: 'app-bolha',
  imports: [
    RouterLink,
    Icone,
    Segurar,
    CartaoDoTrecho,
    CartaoDoCombinado,
    CartaoDoComoFoi,
    CartaoDosOlhares,
  ],
  templateUrl: './bolha.html',
  styleUrl: './bolha.css',
  host: {
    role: 'article',
    '[class.minha]': 'm().minha',
    '[class.primeira]': 'primeira()',
    '[class.ultima]': 'ultima()',
    '[class.cartao]': "m().tipo !== 'texto' && !m().apagada",
    '[class.com-reacao]': 'm().reacoes.length > 0',
    '[class.saindo]': "estado() === 'enviando'",
    '[class.falhou]': "estado() === 'falhou'",
    '[class.destacada]': 'destacada()',
    '[attr.data-seq]': 'm().envio ? null : m().seq',
    '[attr.aria-label]': 'rotulo()',
    '(pointerdown)': 'puxar($event)',
    '(pointermove)': 'puxando($event)',
    '(pointerup)': 'largar()',
    '(pointercancel)': 'largar()',
  },
})
export class Bolha {
  readonly m = input.required<NaTela>();
  /** A primeira e a última de um grupo da mesma pessoa. */
  readonly primeira = input(false);
  readonly ultima = input(false);
  readonly estado = input<EstadoDaMensagem>(null);
  /** Quem chegou até aqui pela busca, pela citação ou pelo aviso. */
  readonly destacada = input(false);
  /** Chegou com a conversa aberta. */
  readonly nova = input(false);

  protected readonly mesa = inject(MesaDaConversa);
  protected readonly mensagens = inject(MensagensDoPortal);
  private readonly origem = inject(DOCUMENT).location.origin;
  private readonly router = inject(Router);

  protected readonly inteira = signal(false);
  /** Quanto o dedo já puxou a mensagem para responder (px). */
  protected readonly puxada = signal(0);
  private inicio: { x: number; y: number; id: number; valendo: boolean } | null = null;

  protected readonly hora = computed(() => horaDe(this.m().em));
  /** Dá para agir nela: já chegou ao servidor e não foi apagada. */
  protected readonly comMenu = computed(() => !this.m().envio && !this.m().apagada);
  protected readonly coberta = computed(
    () => !this.m().minha && !this.m().apagada && !this.mesa.vista(this.m()),
  );
  protected readonly soCarinhas = computed(() => {
    const m = this.m();
    return m.tipo === 'texto' && !!m.texto && !m.responde && !m.apagada && soCarinhas(m.texto);
  });
  protected readonly longa = computed(() => (this.m().texto?.length ?? 0) > CORTE_DA_MENSAGEM + 80);
  private readonly aMostrar = computed(() => {
    const texto = this.m().texto ?? '';
    if (!this.longa() || this.inteira()) return texto;
    // Corta no fim de uma palavra.
    return `${texto.slice(0, CORTE_DA_MENSAGEM).replace(/\s+\S*$/, '')}…`;
  });
  /** Um link do portal abre aqui mesmo, com o que vem depois do "?" e do "#". */
  protected readonly pedacos = computed(() =>
    pedacosDoTexto(this.aMostrar(), this.origem).map((p) => ({
      ...p,
      rota: p.link && p.interno ? this.router.parseUrl(p.link) : null,
    })),
  );
  protected readonly alerta = computed(() => {
    const a = this.m().alerta;
    return a && a !== 'ofensa' && !this.m().apagada ? ALERTAS[a] : null;
  });
  /** Sem dizer quem apagou: pode ter sido a equipe, numa denúncia. */
  protected readonly apagada = computed(() =>
    this.m().contaExcluida ? 'Mensagem apagada: conta excluída' : 'Mensagem apagada',
  );
  /** As reações: as iguais dos dois viram uma só, com o número. */
  protected readonly reacoes = computed(() => {
    const [a, b] = this.m().reacoes;
    if (!a) return [];
    if (b && a.reacao === b.reacao) return [{ reacao: a.reacao, minha: true, duas: true }];
    return this.m().reacoes.map((r) => ({ ...r, duas: false }));
  });

  protected readonly rotulo = computed(() => {
    const m = this.m();
    const quem = m.minha ? 'Você' : this.mesa.nome();
    const texto = this.coberta() ? 'Esta mensagem pode ofender' : this.mesa.descricaoDe(m);
    const estado = this.estado();
    const reacoes = m.reacoes
      .map((r) => `${nomeDaReacao(r.reacao)}, de ${r.minha ? 'você' : this.mesa.nomeNoMeio()}`)
      .join('; ');
    return emFrases(
      `${quem}, ${asHoras(m.em)}`,
      m.responde ? `respondendo a ${m.responde.minha ? 'você' : this.mesa.nomeNoMeio()}` : null,
      texto,
      m.editada && !m.apagada ? 'editada' : null,
      estado ? NOMES_DOS_ESTADOS[estado] : null,
      reacoes ? `Reação: ${reacoes}` : null,
    );
  });

  protected rotuloDaReacao(r: { reacao: string; minha: boolean; duas: boolean }): string {
    const nome = nomeDaReacao(r.reacao);
    if (r.duas) return `${nome}, de vocês dois. Tirar a sua`;
    return r.minha ? `${nome}, sua. Tirar` : `${nome}, de ${this.mesa.nomeNoMeio()}. Reagir igual`;
  }

  /** Abre o menu a partir do botão, do ponto do clique ou da própria mensagem (pelo teclado). */
  protected abrirMenu(ancora: HTMLElement | OndeSegurou, daqui: HTMLElement): void {
    if (!this.comMenu()) return;
    this.mesa.menu.set({ mensagem: this.m(), ancora: ancora ?? daqui });
  }

  // ——— Puxar para responder (só com o dedo) ———

  protected puxar(e: PointerEvent): void {
    this.inicio =
      e.pointerType === 'touch' && e.isPrimary && this.comMenu() && this.mesa.podeEscrever()
        ? { x: e.clientX, y: e.clientY, id: e.pointerId, valendo: false }
        : null;
  }

  protected puxando(e: PointerEvent): void {
    const i = this.inicio;
    if (!i || e.pointerId !== i.id) return;
    const x = e.clientX - i.x;
    const y = Math.abs(e.clientY - i.y);
    if (!i.valendo) {
      if (y > 12) this.inicio = null;
      else if (x > 14 && x > y * 2) i.valendo = true;
      if (!i.valendo) return;
    }
    const antes = this.puxada();
    const agora = Math.min(72, Math.max(0, (x - 14) * 0.7));
    this.puxada.set(agora);
    if (antes < 48 && agora >= 48 && 'vibrate' in navigator) navigator.vibrate(8);
  }

  protected largar(): void {
    const chegou = this.puxada() >= 48;
    this.inicio = null;
    this.puxada.set(0);
    if (chegou) this.mesa.responder(this.m());
  }
}
