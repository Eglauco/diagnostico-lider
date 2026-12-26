import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { primeiroNome } from '../catalogo';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { ComunidadeDoPortal, type PessoaBloqueada } from '../comunidade/comunidade-do-portal';
import { mesEAno } from '../comunidade/dados-da-comunidade';
import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { Icone } from '../icone';
import { MensagensDoPortal } from './mensagens-do-portal';

/**
 * Quem você bloqueou: vocês não se falam nem se veem, aqui e na comunidade. Desbloquear não entrega o que a pessoa
 * tentou mandar nesse tempo.
 */
@Component({
  selector: 'app-bloqueadas-pagina',
  imports: [RouterLink, Icone, AvatarDaComunidade],
  template: `
    <header class="m-topo">
      <a
        class="m-icone"
        routerLink="/portal-lider/mensagens/ajustes"
        aria-label="Voltar para os ajustes"
      >
        <app-icone nome="voltar" [tamanho]="24" [espessura]="1.8" />
      </a>
      <h2 #titulo tabindex="-1">Pessoas bloqueadas</h2>
    </header>
    <div class="rolagem">
      <div class="miolo">
        <p class="abre">
          Vocês não trocam mensagens nem se veem na comunidade. A equipe da comunidade fica sabendo
          do bloqueio; a pessoa, não.
        </p>
        @if (erro(); as e) {
          <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ e }}</p>
          <button type="button" class="m-botao m-cinza de-novo" (click)="ler()">
            Tentar de novo
          </button>
        } @else if (lista(); as pessoas) {
          @if (pessoas.length) {
            <ul>
              @for (b of pessoas; track b.membro.codigo) {
                <li>
                  <app-avatar-da-comunidade
                    [nome]="b.membro.nome"
                    [cor]="b.membro.cor"
                    [foto]="b.membro.foto"
                    [foco]="b.membro.foco"
                    [tamanho]="48"
                  />
                  <div>
                    <b>{{ b.membro.nome }}</b>
                    <span>Desde {{ mesEAno(b.desde) }}</span>
                  </div>
                  <button
                    type="button"
                    class="m-botao m-cinza"
                    [attr.aria-label]="'Desbloquear ' + b.membro.nome"
                    [attr.aria-disabled]="mudando() === b.membro.codigo || null"
                    (click)="desbloquear(b)"
                  >
                    Desbloquear
                  </button>
                </li>
              }
            </ul>
          } @else {
            <p class="vazia">Você não bloqueou ninguém.</p>
          }
        } @else {
          <p class="vazia" role="status">
            <span class="m-girando" aria-hidden="true"></span> Abrindo a lista…
          </p>
        }
      </div>
    </div>
  `,
  styleUrls: ['./mensagens-base.css', './tela-de-dentro.css'],
  styles: `
    .m-topo {
      padding-left: 10px;
    }
    .abre {
      margin: 0;
      color: rgba(255, 255, 255, 0.7);
      font-size: 15.5px;
      line-height: 1.5;
      text-wrap: pretty;
    }
    ul {
      margin: 18px 0 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 72px;
    }
    li + li {
      border-top: 1px solid rgba(255, 255, 255, 0.09);
    }
    li > div {
      display: grid;
      flex: 1;
      min-width: 0;
    }
    b {
      overflow: hidden;
      font-size: 16px;
      font-weight: 600;
      text-overflow: ellipsis;
    }
    li span {
      color: rgba(255, 255, 255, 0.62);
      font-size: 14px;
    }
    .m-botao {
      padding: 0 18px;
      font-size: 15px;
    }
    .de-novo {
      margin-top: 14px;
    }
    .vazia {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 24px 0 0;
      color: rgba(255, 255, 255, 0.8);
      font-size: 16px;
    }
  `,
})
export class BloqueadasPagina {
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly comunidade = inject(ComunidadeDoPortal);
  protected readonly lista = signal<PessoaBloqueada[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly mudando = signal<string | null>(null);
  protected readonly mesEAno = mesEAno;
  private readonly titulo = viewChild.required<ElementRef<HTMLElement>>('titulo');

  constructor() {
    void this.ler();
  }

  protected async ler(): Promise<void> {
    this.erro.set(null);
    try {
      this.lista.set(await this.comunidade.lerBloqueios());
    } catch (e) {
      this.erro.set(
        falhaDe(e, 'Não deu para abrir a lista agora. Confira a internet e tente de novo.'),
      );
    }
  }

  protected async desbloquear(b: PessoaBloqueada): Promise<void> {
    if (this.mudando()) return;
    this.mudando.set(b.membro.codigo);
    const falha = await this.mensagens.bloquear(b.membro.codigo, false);
    this.mudando.set(null);
    if (falha) {
      this.mensagens.dizer(falha);
      return;
    }
    this.lista.update((l) => l?.filter((x) => x.membro.codigo !== b.membro.codigo) ?? null);
    this.mensagens.dizer(`Você desbloqueou ${primeiroNome(b.membro.nome)}.`);
    // A linha saiu com o botão que tinha o foco.
    this.titulo().nativeElement.focus({ preventScroll: true });
  }
}
