import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { ComunidadeDoPortal } from '../comunidade/comunidade-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { TelaDoPortal } from '../tela';
import { ListaDeMensagens } from './lista-de-mensagens';
import { MensagensDoPortal } from './mensagens-do-portal';
import { cuidarDoTeclado } from './teclado';

/** Abaixo disto cabe uma coluna: a lista ou a conversa. */
export const DUAS_COLUNAS = 840;

/**
 * /portal-lider/mensagens: a moldura das Mensagens, com a altura da tela. No computador, a lista fica à esquerda e a
 * conversa (ou outra tela de dentro) ao lado, com a terceira coluna quando cabe; no celular, uma de cada vez, e a lista
 * guarda a rolagem enquanto a conversa está aberta.
 */
@Component({
  selector: 'app-mensagens-pagina',
  imports: [RouterOutlet, RouterLink, Icone, ListaDeMensagens],
  host: { '[class.uma]': 'uma()' },
  template: `
    @if (mensagens.conferido() && !mensagens.disponivel()) {
      <div class="fora">
        <app-icone nome="mensagem" [tamanho]="40" [espessura]="1.6" />
        <h1>
          {{
            daEquipe()
              ? 'As mensagens são entre líderes e mentores'
              : 'As mensagens não estão no ar agora'
          }}
        </h1>
        <p>
          {{
            daEquipe()
              ? 'A equipe fala com os líderes pelo Suporte e pela comunidade.'
              : 'O que você já conversou está guardado e volta junto com elas.'
          }}
        </p>
        <a class="m-botao m-claro" routerLink="/portal-lider">Ir para o início</a>
      </div>
    } @else {
      @if (soCentro()) {
        <h1 class="sr-only">Mensagens</h1>
      }
      <div class="quadro" [class.uma]="uma()">
        <app-lista-de-mensagens
          class="lista"
          [class.atras]="soCentro()"
          [uma]="uma()"
          [atras]="soCentro()"
        />
        <section class="centro" [class.atras]="uma() && !soCentro()" aria-label="Conversa">
          <router-outlet />
        </section>
      </div>
    }
  `,
  styleUrls: ['./mensagens-base.css', './mensagens-pagina.css'],
})
export class MensagensPagina {
  protected readonly mensagens = inject(MensagensDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly tela = inject(TelaDoPortal);
  private readonly router = inject(Router);

  protected readonly uma = computed(() => this.tela.largura() < DUAS_COLUNAS);
  /** Há uma tela de dentro aberta (uma conversa, os ajustes, um pedido). */
  private readonly dentro = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => temTelaDeDentro(this.router.url)),
    ),
    { initialValue: temTelaDeDentro(this.router.url) },
  );
  /** Numa coluna só, a tela de dentro toma o lugar da lista; a primeira vez também. */
  protected readonly soCentro = computed(
    () => this.uma() && (this.dentro() || this.mensagens.ajustes()?.ligadas === null),
  );
  protected readonly daEquipe = computed(
    () => this.conta.equipe() && !this.conta.lider() && !this.conta.mentor(),
  );

  constructor() {
    const destruir = inject(DestroyRef);
    destruir.onDestroy(this.mensagens.comListaNaTela());
    destruir.onDestroy(cuidarDoTeclado(inject(DOCUMENT)));

    const comunidade = inject(ComunidadeDoPortal);
    effect(() => {
      const b = this.mensagens.bloqueio();
      if (b) untracked(() => comunidade.mudouOBloqueio(b.codigo));
    });
  }
}

function temTelaDeDentro(url: string): boolean {
  return /\/mensagens\/[^?#]/.test(url);
}
