import { Component, computed, DestroyRef, inject, input, linkedSignal, output, signal } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { Colecao, ConteudosApi, Imagem, urlDaImagem } from './conteudos-api';
import { prepararImagem } from './preparar-imagem';

/**
 * A imagem de fundo da faixa da coleção na home do portal: uma foto deitada, enviada em três
 * tamanhos, com o ponto de foco (um toque na foto ou os controles deslizantes). As prévias mostram a
 * faixa no computador (larga, com o nome à esquerda) e no celular (em pé, com o nome em cima), com o
 * véu escuro que o portal põe por cima para o texto ficar legível. Sem imagem, vale o fundo desenhado
 * da marca. A imagem é salva na hora em que é escolhida, sem esperar o "Salvar" da coleção.
 */
@Component({
  selector: 'app-colecao-fundo',
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    /* As duas prévias lado a lado; no computador, com a mesma altura (as larguras seguem as proporções). */
    .previas {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 0.38fr);
      align-items: end;
      gap: 12px;
    }
    @media (min-width: 640px) {
      .previas {
        grid-template-columns: minmax(0, 2835fr) minmax(0, 656fr);
      }
    }
    .previas figcaption {
      margin-top: 6px;
      color: var(--color-abeto-2);
      font-size: 12.5px;
    }

    /* A faixa em miniatura, nas medidas reais (1440 × 508 no computador, 375 × 572 no celular), com o
       fundo da página do portal em volta e o sumiço em cima e embaixo. */
    .faixa {
      position: relative;
      overflow: hidden;
      border-radius: 12px;
      background: #111214;
      color: #fff;
      container-type: inline-size;
    }
    .larga {
      aspect-ratio: 1440 / 508;
    }
    .em-pe {
      aspect-ratio: 375 / 572;
    }
    .camada {
      position: absolute;
      inset: 0;
      -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 24%, #000 76%, transparent 100%);
      mask-image: linear-gradient(to bottom, transparent 0, #000 24%, #000 76%, transparent 100%);
    }
    .em-pe .camada {
      -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 21%, #000 79%, transparent 100%);
      mask-image: linear-gradient(to bottom, transparent 0, #000 21%, #000 79%, transparent 100%);
    }
    .camada img,
    .desenho,
    .veu,
    .curva {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .camada img {
      object-fit: cover;
    }
    /* O fundo desenhado da marca (o mesmo do portal, sem as ondas desfocadas). */
    .desenho {
      background:
        radial-gradient(ellipse 42% 60% at 74% 58%, rgba(47, 203, 107, 0.34), transparent 70%),
        radial-gradient(ellipse 36% 46% at 44% 16%, rgba(242, 181, 68, 0.22), transparent 70%),
        radial-gradient(ellipse 40% 60% at 10% 30%, rgba(110, 92, 222, 0.3), transparent 72%),
        linear-gradient(118deg, #0a1a38 0%, #0b2a55 42%, #0c3a44 72%, #07101f 100%);
    }
    .curva path {
      fill: none;
      stroke: #2fcb6b;
      stroke-width: 7;
      stroke-linecap: round;
    }
    .curva circle {
      fill: #2fcb6b;
    }
    /* O véu do portal sobre a imagem: escuro atrás do texto e leve atrás dos cartões. */
    .larga .veu {
      background: linear-gradient(90deg, rgb(17 18 20 / 0.86) 0%, rgb(17 18 20 / 0.72) 34.4%, rgb(17 18 20 / 0.18) 54.4%, rgb(17 18 20 / 0.18) 100%);
    }
    .em-pe .veu {
      background: linear-gradient(180deg, rgb(17 18 20 / 0.55) 0%, rgb(17 18 20 / 0.76) 14%, rgb(17 18 20 / 0.76) 62%, rgb(17 18 20 / 0.32) 74%, rgb(17 18 20 / 0.45) 100%);
    }

    /* O painel da coleção: o nome desenhado, o selo, a descrição (em traços) e o botão. */
    .painel {
      position: absolute;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
    }
    .larga .painel {
      top: 0;
      bottom: 0;
      left: 4.17%;
      width: 30.2%;
      --u: calc(100cqw / 1440);
    }
    .em-pe .painel {
      top: 15%;
      left: 4.3%;
      right: 4.3%;
      height: 49%;
      --u: calc(100cqw / 375);
    }
    .nome {
      display: flex;
      flex-direction: column;
      align-items: center;
      font-family: var(--font-display);
      line-height: 0.88;
      text-transform: uppercase;
      text-shadow: 0 1px 6px rgb(0 0 0 / 0.35);
      white-space: nowrap;
    }
    .cima {
      font-size: calc(30 * var(--u));
      font-weight: 300;
      font-stretch: 76%;
      letter-spacing: 0.06em;
    }
    .baixo {
      font-size: calc(68 * var(--u));
      font-weight: 800;
      font-stretch: 75%;
    }
    .em-pe .baixo {
      font-size: calc(58 * var(--u));
    }
    .selo {
      width: calc(190 * var(--u));
      height: calc(30 * var(--u));
      margin-top: calc(14 * var(--u));
      border-block: 1px solid rgb(255 255 255 / 0.45);
    }
    .traco {
      height: calc(14 * var(--u));
      margin-top: calc(9 * var(--u));
      border-radius: 99px;
      background: rgb(255 255 255 / 0.55);
    }
    .traco.primeiro {
      width: 86%;
      margin-top: calc(18 * var(--u));
    }
    .traco.segundo {
      width: 62%;
    }
    .botao-falso {
      width: calc(104 * var(--u));
      height: calc(48 * var(--u));
      margin-top: calc(22 * var(--u));
      border-radius: 99px;
      background: #fff;
    }

    /* Os cartões dos conteúdos: quatro à direita no computador; dois e a ponta do terceiro no celular. */
    .cartao {
      position: absolute;
      border-radius: 4px;
      background: rgb(255 255 255 / 0.2);
      box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.22);
    }
    .larga .cartao {
      top: 38.2%;
      width: 14.8%;
      height: 23.6%;
    }
    .em-pe .cartao {
      top: 68.5%;
      width: 44.7%;
      height: 16.5%;
    }

    /* A foto inteira, para marcar o ponto de foco. */
    .foto-foco {
      position: relative;
      overflow: hidden;
      border-radius: 14px;
      background: var(--color-nevoa);
      cursor: crosshair;
      touch-action: manipulation;
    }
    .foto-foco img {
      display: block;
      width: 100%;
      height: auto;
    }
    .ponto-foco {
      position: absolute;
      width: 34px;
      height: 34px;
      border: 3px solid #fff;
      border-radius: 50%;
      box-shadow: 0 0 0 2px rgb(15 43 38 / 0.6), 0 6px 16px rgb(0 0 0 / 0.35);
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .ponto-foco::after {
      content: '';
      position: absolute;
      inset: 11px;
      border-radius: 50%;
      background: #fff;
    }
    .deslizar {
      width: 100%;
      height: 48px;
      accent-color: var(--color-abeto);
    }
    /* O campo do arquivo fica escondido no botão: o foco do teclado aparece no botão. */
    .botao-pequeno:has(input:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
  `,
  template: `
    @let f = fundo();
    <section class="mt-7 border-t border-linha pt-6" aria-labelledby="titulo-fundo">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-[1_1_15rem]">
          <h3 id="titulo-fundo" class="text-[16px] leading-snug font-semibold">Imagem de fundo <span class="font-normal text-abeto-2">(opcional)</span></h3>
          <p class="ajuda mt-1">
            Fica atrás do nome e dos conteúdos na home do portal. Use uma imagem deitada, de pelo menos 1280 × 720 pixels (o ideal é 1920 × 1080). Sem
            ela, a faixa usa o fundo desenhado da marca.
          </p>
        </div>
        @if (colecaoId()) {
          <label class="botao-pequeno cursor-pointer" [class.opacity-50]="enviando()">
            <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" [disabled]="enviando()" (change)="escolher($event)" />
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
              <path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 19.5h14" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            {{ enviando() ? 'Enviando…' : f ? 'Trocar a imagem' : 'Escolher a imagem' }}
          </label>
        }
      </div>

      @if (!colecaoId()) {
        <p class="aviso-falta mt-3">Salve a coleção para escolher a imagem de fundo.</p>
      }
      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }

      <div class="previas mt-4" aria-hidden="true">
        @for (formato of formatos; track formato.classe) {
          <figure>
            <div class="faixa" [class]="formato.classe">
              <div class="camada">
                @if (fonte(); as src) {
                  <img [src]="src" alt="" [style.object-position]="posicao()" />
                  <span class="veu"></span>
                } @else {
                  <span class="desenho"></span>
                  <svg class="curva" viewBox="0 0 1920 640" preserveAspectRatio="xMidYMid slice">
                    <path d="M990 575C1190 575 1270 440 1430 392S1712 300 1806 168" />
                    <circle cx="1806" cy="168" r="17" />
                  </svg>
                }
              </div>
              <span class="painel">
                <span class="nome">
                  @if (nomeDeCima()) {
                    <span class="cima">{{ nomeDeCima() }}</span>
                  }
                  <span class="baixo">{{ nomeDeBaixo() || 'Coleção' }}</span>
                </span>
                <span class="selo"></span>
                <span class="traco primeiro"></span>
                <span class="traco segundo"></span>
                <span class="botao-falso"></span>
              </span>
              @for (esquerda of formato.cartoes; track esquerda) {
                <span class="cartao" [style.left.%]="esquerda"></span>
              }
            </div>
            <figcaption>{{ formato.rotulo }}</figcaption>
          </figure>
        }
      </div>

      @if (f && fonte(); as src) {
        <h4 class="mt-6 text-[15px] font-semibold">Ponto de foco</h4>
        <p class="ajuda mt-1">Clique ou toque na imagem para marcar o que não pode ser cortado. No celular, a faixa fica em pé e mostra só uma parte dela.</p>
        <div class="foto-foco mt-3" (click)="focarPeloToque($event)">
          <img [src]="src" alt="Imagem de fundo da coleção" />
          <span class="ponto-foco" [style.left.%]="foco().x" [style.top.%]="foco().y" aria-hidden="true"></span>
        </div>
        <div class="mt-3 grid gap-2 sm:grid-cols-2">
          <label class="text-[13.5px] font-semibold">
            Na horizontal
            <input type="range" min="0" max="100" class="deslizar" [value]="foco().x" (input)="mover('x', $any($event.target).value)" />
          </label>
          <label class="text-[13.5px] font-semibold">
            Na vertical
            <input type="range" min="0" max="100" class="deslizar" [value]="foco().y" (input)="mover('y', $any($event.target).value)" />
          </label>
        </div>
        <button type="button" class="botao-pequeno perigo mt-3" [disabled]="enviando()" (click)="remover()">Tirar a imagem</button>
      }
    </section>
  `,
})
export class ColecaoFundo {
  /** Nula enquanto a coleção não foi salva: a imagem vai para uma coleção que já existe. */
  readonly colecaoId = input.required<number | null>();
  readonly fundo = input.required<Imagem | null>();
  /** O nome como está sendo digitado, para as prévias. */
  readonly nomeDeCima = input('');
  readonly nomeDeBaixo = input('');
  readonly mudou = output<Colecao>();

  private readonly api = inject(ConteudosApi);
  /** O ponto de foco ainda não enviado (vai meio segundo depois do último toque). */
  private pendente: { relogio: ReturnType<typeof setTimeout>; enviar: () => void } | null = null;

  protected readonly formatos = [
    { classe: 'larga', rotulo: 'No computador', cartoes: [34.9, 50.3, 65.6, 81] },
    { classe: 'em-pe', rotulo: 'No celular', cartoes: [4.3, 51.1, 97.9] },
  ];
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly foco = linkedSignal(() => ({ x: this.fundo()?.focoX ?? 50, y: this.fundo()?.focoY ?? 50 }));
  protected readonly posicao = computed(() => `${this.foco().x}% ${this.foco().y}%`);
  protected readonly fonte = computed(() => {
    const f = this.fundo();
    return f ? urlDaImagem(f, 1280) : null;
  });

  constructor() {
    // Fechou a página no meio de um ajuste: o último ponto de foco vai mesmo assim.
    inject(DestroyRef).onDestroy(() => this.enviarFocoAgora());
  }

  protected async escolher(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    const id = this.colecaoId();
    if (!arquivo || !id) return;
    this.erro.set(null);
    this.enviando.set(true);
    try {
      const imagem = await prepararImagem(arquivo, [640, 1280, 1920], { largura: 1280, altura: 720 }, 'paisagem', 'de ponta a ponta da faixa');
      URL.revokeObjectURL(imagem.url);
      this.descartarFoco();
      this.mudou.emit(await this.api.enviarFundoDaColecao(id, imagem.tamanhos, 50, 50));
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : (problemaDe(e).detail ?? 'Não deu para enviar a imagem. Tente de novo.'));
    } finally {
      this.enviando.set(false);
    }
  }

  protected focarPeloToque(evento: MouseEvent): void {
    const caixa = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.round(((evento.clientX - caixa.left) / caixa.width) * 100);
    const y = Math.round(((evento.clientY - caixa.top) / caixa.height) * 100);
    this.foco.set({ x: limitar(x), y: limitar(y) });
    this.salvarFoco();
  }

  protected mover(eixo: 'x' | 'y', valor: string): void {
    this.foco.update((f) => ({ ...f, [eixo]: limitar(Number(valor)) }));
    this.salvarFoco();
  }

  /**
   * O foco vai para o servidor meio segundo depois do último toque. A resposta só volta para a tela
   * se ninguém mexeu de novo enquanto ia (senão o controle pularia para trás).
   */
  private salvarFoco(): void {
    const id = this.colecaoId();
    if (!id) return;
    const foco = this.foco();
    const enviar = async () => {
      this.pendente = null;
      try {
        const nova = await this.api.focarFundoDaColecao(id, foco.x, foco.y);
        const atual = this.foco();
        if (this.colecaoId() !== id || (atual.x === foco.x && atual.y === foco.y)) this.mudou.emit(nova);
      } catch (e) {
        this.erro.set(problemaDe(e).detail ?? 'Não deu para guardar o ponto de foco.');
      }
    };
    this.descartarFoco();
    this.pendente = { relogio: setTimeout(enviar, 500), enviar };
  }

  private enviarFocoAgora(): void {
    const pendente = this.pendente;
    if (!pendente) return;
    clearTimeout(pendente.relogio);
    pendente.enviar();
  }

  private descartarFoco(): void {
    if (this.pendente) clearTimeout(this.pendente.relogio);
    this.pendente = null;
  }

  protected async remover(): Promise<void> {
    const id = this.colecaoId();
    if (!id) return;
    this.erro.set(null);
    this.enviando.set(true);
    try {
      this.descartarFoco();
      this.mudou.emit(await this.api.removerFundoDaColecao(id));
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para tirar a imagem.');
    } finally {
      this.enviando.set(false);
    }
  }
}

const limitar = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
