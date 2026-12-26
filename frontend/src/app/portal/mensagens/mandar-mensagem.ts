import {
  Component,
  computed,
  effect,
  inject,
  input,
  type Signal,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { MensagensDoPortal } from './mensagens-do-portal';
import type { SituacaoComAlguem } from './tipos-das-mensagens';

/**
 * O que dá para fazer com alguém agora, lido quando o perfil abre e quando a conversa com a pessoa muda. Nulo: ainda não
 * se sabe, não deu para ler ou quem está vendo não tem mensagens. Chame num contexto de injeção.
 */
export function situacaoDaPessoa(
  codigo: () => string | null | undefined,
): Signal<SituacaoComAlguem | null> {
  const mensagens = inject(MensagensDoPortal);
  const lida = signal<{ codigo: string; situacao: SituacaoComAlguem } | null>(null);
  effect(() => {
    const c = codigo();
    mensagens.item(c)?.situacao;
    if (!c || !mensagens.disponivel()) return;
    untracked(() =>
      mensagens.situacaoCom(c).then(
        (situacao) => {
          if (codigo() === c) lida.set({ codigo: c, situacao });
        },
        () => undefined,
      ),
    );
  });
  return computed(() => {
    const l = lida();
    return l && l.codigo === codigo() ? l.situacao : null;
  });
}

/** Dá para afirmar que a pessoa recebe mensagens (na página do mentor, que começa com elas desligadas). */
export function recebeMensagens(s: SituacaoComAlguem | null): boolean {
  return !!s?.recebe;
}

/**
 * "Mandar mensagem" no perfil: leva à conversa (ou a começar uma). De quem não está recebendo, a frase fica no lugar do
 * botão, a mesma para todos os motivos.
 */
@Component({
  selector: 'app-mandar-mensagem',
  imports: [RouterLink, Icone],
  template: `
    @if (frase(); as f) {
      <p class="m-nota">{{ f }}</p>
    } @else {
      <a class="m-botao m-claro" [routerLink]="['/portal-lider/mensagens', codigo()]">
        <app-icone nome="mensagem" [tamanho]="21" [espessura]="1.9" /> {{ rotulo() }}
      </a>
    }
  `,
  styleUrl: './mensagens-base.css',
  styles: `
    :host {
      display: block;
    }
    @media (max-width: 599px) {
      .m-botao {
        width: 100%;
      }
    }
  `,
})
export class MandarMensagem {
  readonly codigo = input.required<string>();
  /** O que o servidor disse (nulo: ainda não respondeu). */
  readonly situacao = input<SituacaoComAlguem | null>(null);

  protected readonly frase = computed(() => {
    const s = this.situacao();
    return s?.impedimento === 'indisponivel' ? s.frase : null;
  });
  protected readonly rotulo = computed(() => {
    switch (this.situacao()?.situacao) {
      case 'pedido-recebido':
        return 'Ver o pedido de conversa';
      case 'pedido-enviado':
        return 'Ver o seu pedido';
      default:
        return 'Mandar mensagem';
    }
  });
}
