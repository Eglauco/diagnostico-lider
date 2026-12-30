import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { Encontro, Pedido } from './dados-da-loja';
import { maiuscula, noSeuRelogio, quantoFalta } from './encontros';
import { FolhaDaData } from './folha-da-data';
import { ImagemDoItem } from './imagem-do-item';
import { LojaDoPortal } from './loja-do-portal';

/**
 * Seu próximo encontro, no alto da Loja: a data, quanto falta e, a partir da véspera, o botão da sala. Ao voltar para a
 * aba, a Loja é lida de novo: é assim que o link da sala aparece para quem deixou a página aberta.
 */
@Component({
  selector: 'app-proximo-encontro',
  imports: [RouterLink, Icone, FolhaDaData, ImagemDoItem],
  template: `
    @let e = encontro();
    <section class="cartao" aria-labelledby="proximo-titulo">
      @if (foto(); as f) {
        <app-imagem-do-item class="foto" [foto]="f" [recorte]="true" tamanhos="260px" />
      }
      <div class="dados">
        <app-folha-da-data [data]="e.inicio" />
        <div class="texto">
          <h2 id="proximo-titulo">Seu próximo encontro</h2>
          <p class="nome">{{ pedido().nome }}</p>
          <p class="quando">{{ maiuscula(e.quando) }}{{ daqui() ? ' (' + daqui() + ')' : '' }}</p>
        </div>
      </div>
      <div class="acoes">
        <p class="falta" [class.perto]="perto()">{{ falta() }}</p>
        <div class="botoes">
          @if (e.sala; as sala) {
            <a class="j-botao j-botao-verde" [href]="sala" target="_blank" rel="noopener">
              <app-icone nome="externo" [tamanho]="18" />Entrar na sala
            </a>
          }
          <a
            class="j-botao j-botao-cinza"
            routerLink="/portal-lider/loja/pedidos"
            [fragment]="'pedido-' + pedido().numero"
          >
            Ver o pedido
          </a>
        </div>
      </div>
    </section>
  `,
  host: { '(document:visibilitychange)': 'aoVoltar()' },
  styleUrls: ['../jornada/jornada-base.css'],
  styles: `
    .cartao {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      overflow: hidden;
      padding: 18px;
      border-radius: 20px;
      background:
        radial-gradient(90% 140% at 0% 0%, rgba(47, 203, 107, 0.2), transparent 62%),
        var(--pl-superficie);
    }
    .foto {
      display: none;
    }
    .dados {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      min-width: 0;
    }
    .texto {
      min-width: 0;
    }
    h2 {
      margin: 0;
      color: var(--pl-texto-2);
      font-size: 13.5px;
      font-weight: 600;
    }
    .nome {
      margin: 3px 0 0;
      font-family: var(--pl-fonte-titulo);
      font-size: 21px;
      font-weight: 600;
      line-height: 1.18;
      letter-spacing: -0.01em;
      text-wrap: balance;
    }
    .quando {
      margin: 6px 0 0;
      color: var(--pl-texto-2);
      font-size: 15px;
      line-height: 1.4;
      text-wrap: pretty;
    }
    .falta {
      margin: 0;
      font-size: 15px;
      font-weight: 700;
    }
    .falta.perto {
      color: #5ee08f;
    }
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
    }
    .botoes .j-botao {
      flex: 1 1 auto;
    }
    @media (min-width: 48rem) {
      .cartao {
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: 20px 28px;
        padding: 22px 24px;
      }
      .dados {
        align-items: center;
        gap: 18px;
      }
      .nome {
        font-size: 24px;
      }
      .acoes {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
      }
      .botoes .j-botao {
        flex: none;
      }
    }
    /* A foto só entra onde sobra largura: no tablet em pé, ela espremia o nome do encontro. */
    @media (min-width: 64rem) {
      .cartao:has(.foto) {
        grid-template-columns: 176px minmax(0, 1fr) auto;
        padding-left: 14px;
        padding-block: 14px;
      }
      .foto {
        display: block;
        aspect-ratio: 4 / 3;
        overflow: hidden;
        border-radius: 14px;
      }
    }
  `,
})
export class ProximoEncontro {
  readonly pedido = input.required<Pedido>();
  private readonly loja = inject(LojaDoPortal);
  protected readonly maiuscula = maiuscula;
  private readonly agora = signal(Date.now());

  protected readonly encontro = computed<Encontro>(() => this.pedido().encontro!);
  protected readonly foto = computed(() => this.loja.item(this.pedido().item)?.fotos[0] ?? null);
  protected readonly daqui = computed(() => noSeuRelogio(this.encontro().inicio));
  /** Quanto falta; enquanto a equipe não confirma o pedido, é isso que importa. */
  protected readonly falta = computed(() =>
    this.pedido().reservado
      ? 'Esperando a equipe confirmar'
      : quantoFalta(this.encontro(), this.agora()),
  );
  protected readonly perto = computed(
    () => !this.pedido().reservado && this.encontro().inicio.getTime() - this.agora() < 86_400_000,
  );

  constructor() {
    const relogio = setInterval(() => this.agora.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
  }

  protected aoVoltar(): void {
    if (document.hidden) return;
    this.agora.set(Date.now());
    if (this.perto()) void this.loja.carregar();
  }
}
