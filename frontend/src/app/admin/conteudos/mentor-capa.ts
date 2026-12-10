import { Component, computed, DestroyRef, inject, input, linkedSignal, output, signal } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { iniciais } from '../../portal/catalogo';
import { ConteudosApi, MentorResumo, urlDaImagem } from './conteudos-api';
import { prepararImagem } from './preparar-imagem';

/**
 * A capa da página do mentor no portal: uma imagem deitada, enviada em três tamanhos, com o ponto de
 * foco (um toque na imagem ou os controles deslizantes). As prévias mostram o topo da página no
 * computador (largo, com o nome à esquerda) e no celular (em pé, com o nome embaixo), com o véu que o
 * portal põe por cima. Sem capa, mostram a que o portal monta com a foto (ou, sem foto, com as
 * iniciais). A imagem é salva na hora em que é escolhida, sem esperar o "Salvar" do mentor.
 */
@Component({
  selector: 'app-mentor-capa',
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    /* As duas prévias lado a lado, com a mesma altura no computador (as larguras seguem as proporções). */
    .previas {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 0.42fr);
      align-items: end;
      gap: 12px;
    }
    @media (min-width: 640px) {
      .previas {
        grid-template-columns: minmax(0, 1050fr) minmax(0, 342fr);
      }
    }
    .previas figcaption {
      margin-top: 6px;
      color: var(--color-abeto-2);
      font-size: 12.5px;
    }

    /* O topo da página do mentor em miniatura, nas medidas do portal: 1320 × 804 num notebook de
       1440 × 900, e 343 × 640 num celular de 375 px. */
    .topo {
      position: relative;
      isolation: isolate;
      overflow: hidden;
      border-radius: 12px;
      background: #000;
      color: #fff;
      container-type: inline-size;
    }
    .larga {
      aspect-ratio: 1320 / 804;
      --u: calc(100cqw / 1320);
    }
    .em-pe {
      aspect-ratio: 343 / 640;
      --u: calc(100cqw / 343);
    }
    .capa,
    .ambiente,
    .brilho,
    .veu,
    .desenho {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    .capa {
      object-fit: cover;
    }
    .larga .veu {
      background:
        linear-gradient(77deg, rgb(0 0 0 / 0.78) 0%, rgb(0 0 0 / 0.4) 38%, rgb(0 0 0 / 0) 64%),
        linear-gradient(to top, rgb(0 0 0 / 0.66) 0%, rgb(0 0 0 / 0) 40%);
    }
    .em-pe .veu {
      background: linear-gradient(to top, rgb(0 0 0 / 0.9) 0%, rgb(0 0 0 / 0.55) 40%, rgb(0 0 0 / 0) 68%);
    }

    /* A capa montada com a foto: a foto desfocada enche o fundo e a nítida fica à direita (no
       celular, em cima), sumindo para o lado do texto. */
    .ambiente {
      object-fit: cover;
      filter: blur(calc(48 * var(--u))) saturate(1.3) brightness(0.55);
      transform: scale(1.25);
    }
    .brilho {
      background:
        radial-gradient(ellipse 50% 60% at 78% 72%, rgb(47 203 107 / 0.2), transparent 70%),
        linear-gradient(118deg, rgb(10 26 56 / 0.7) 0%, rgb(7 16 31 / 0.15) 70%);
    }
    .retrato {
      position: absolute;
      object-fit: cover;
    }
    .larga .retrato {
      top: 0;
      right: 0;
      width: min(54%, calc(760 * var(--u)));
      height: 100%;
      -webkit-mask-image: linear-gradient(to right, transparent 0%, #000 42%);
      mask-image: linear-gradient(to right, transparent 0%, #000 42%);
    }
    .em-pe .retrato {
      top: 0;
      left: 0;
      width: 100%;
      height: 74%;
      -webkit-mask-image: linear-gradient(to bottom, #000 52%, transparent 100%);
      mask-image: linear-gradient(to bottom, #000 52%, transparent 100%);
    }
    /* Sem foto: o fundo desenhado da marca e as iniciais grandes, apagadas. */
    .desenho {
      background:
        radial-gradient(ellipse 42% 60% at 74% 58%, rgb(47 203 107 / 0.34), transparent 70%),
        radial-gradient(ellipse 40% 60% at 10% 30%, rgb(110 92 222 / 0.3), transparent 72%),
        linear-gradient(118deg, #0a1a38 0%, #0b2a55 42%, #0c3a44 72%, #07101f 100%);
    }
    .iniciais {
      position: absolute;
      right: 6%;
      top: 8%;
      color: rgb(255 255 255 / 0.1);
      font-family: var(--font-display);
      font-size: calc(420 * var(--u));
      font-weight: 800;
      font-stretch: 75%;
      line-height: 0.8;
    }
    .em-pe .iniciais {
      right: auto;
      left: 50%;
      font-size: calc(220 * var(--u));
      transform: translateX(-50%);
    }

    /* O texto do portal: o selo, o nome grande, a especialidade e a frase (em traços) e os botões. */
    .texto {
      position: absolute;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }
    .larga .texto {
      left: calc(40 * var(--u));
      bottom: calc(46 * var(--u));
      width: calc(640 * var(--u));
    }
    .em-pe .texto {
      left: calc(18 * var(--u));
      right: calc(18 * var(--u));
      bottom: calc(24 * var(--u));
    }
    .selo {
      width: calc(150 * var(--u));
      height: calc(10 * var(--u));
      border-radius: 99px;
      background: #2fcb6b;
    }
    .nome {
      max-width: 10ch;
      margin-top: calc(12 * var(--u));
      font-family: var(--font-display);
      font-size: calc(106 * var(--u));
      font-weight: 800;
      font-stretch: 75%;
      line-height: 0.88;
      text-transform: uppercase;
      text-wrap: balance;
      text-shadow: 0 1px 6px rgb(0 0 0 / 0.35);
    }
    .em-pe .nome {
      font-size: calc(54 * var(--u));
    }
    .traco {
      height: calc(14 * var(--u));
      margin-top: calc(10 * var(--u));
      border-radius: 99px;
      background: rgb(255 255 255 / 0.55);
    }
    .traco.primeiro {
      width: 58%;
      margin-top: calc(18 * var(--u));
    }
    .traco.segundo {
      width: 82%;
    }
    .botoes {
      display: flex;
      gap: calc(12 * var(--u));
      margin-top: calc(24 * var(--u));
    }
    .botao-falso {
      width: calc(150 * var(--u));
      height: calc(46 * var(--u));
      border-radius: 99px;
      background: rgb(128 130 138 / 0.6);
    }
    .botao-falso.claro {
      background: #fff;
    }
    .em-pe .botao-falso {
      width: calc(130 * var(--u));
    }

    /* A imagem inteira, para marcar o ponto de foco. */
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
    .botao-pequeno:has(input:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
  `,
  template: `
    @let c = mentor().capa;
    <section class="mt-7 border-t border-linha pt-6" aria-labelledby="titulo-capa">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-[1_1_15rem]">
          <h3 id="titulo-capa" class="text-[16px] leading-snug font-semibold">Capa da página <span class="font-normal text-abeto-2">(opcional)</span></h3>
          <p class="ajuda mt-1">
            Fica no topo da página do mentor no portal, atrás do nome, e no carrossel do topo da tela Mentores. Use uma imagem deitada, de pelo menos
            1280 × 720 pixels (o ideal é 1920 × 1080). Sem ela, o portal monta a capa com a foto.
          </p>
        </div>
        <label class="botao-pequeno cursor-pointer" [class.opacity-50]="enviando()">
          <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" [disabled]="enviando()" (change)="escolher($event)" />
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 19.5h14" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          {{ enviando() ? 'Enviando…' : c ? 'Trocar a capa' : 'Escolher a capa' }}
        </label>
      </div>

      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }

      <div class="previas mt-4" aria-hidden="true">
        @for (formato of formatos; track formato.classe) {
          <figure>
            <div class="topo" [class]="formato.classe">
              @if (fonteDaCapa(); as src) {
                <img class="capa" [src]="src" alt="" [style.object-position]="posicao()" />
              } @else if (fonteDaFoto(); as foto) {
                <img class="ambiente" [src]="foto" alt="" />
                <span class="brilho"></span>
                <img class="retrato" [src]="foto" alt="" [style.object-position]="posicaoDaFoto()" />
              } @else {
                <span class="desenho"></span>
                <span class="iniciais">{{ iniciais() }}</span>
              }
              <span class="veu"></span>
              <span class="texto">
                <span class="selo"></span>
                <span class="nome">{{ nome() || mentor().nome }}</span>
                <span class="traco primeiro"></span>
                <span class="traco segundo"></span>
                <span class="botoes"><span class="botao-falso claro"></span><span class="botao-falso"></span></span>
              </span>
            </div>
            <figcaption>{{ formato.rotulo }}{{ c ? '' : mentor().foto ? ' · montada com a foto' : ' · com as iniciais' }}</figcaption>
          </figure>
        }
      </div>

      @if (c && fonteDaCapa(); as src) {
        <h4 class="mt-6 text-[15px] font-semibold">Ponto de foco</h4>
        <p class="ajuda mt-1">Clique ou toque na imagem para marcar o que não pode ser cortado, como o rosto. No celular, o topo fica em pé e mostra só uma parte dela.</p>
        <div class="foto-foco mt-3" (click)="focarPeloToque($event)">
          <img [src]="src" [alt]="'Capa da página de ' + mentor().nome" />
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
        <button type="button" class="botao-pequeno perigo mt-3" [disabled]="enviando()" (click)="remover()">Tirar a capa</button>
      }
    </section>
  `,
})
export class MentorCapa {
  readonly mentor = input.required<MentorResumo>();
  /** O nome como está sendo digitado, para as prévias. */
  readonly nome = input('');
  readonly mudou = output<MentorResumo>();

  private readonly api = inject(ConteudosApi);
  /** O ponto de foco ainda não enviado (vai meio segundo depois do último toque). */
  private pendente: { relogio: ReturnType<typeof setTimeout>; enviar: () => void } | null = null;

  protected readonly formatos = [
    { classe: 'larga', rotulo: 'No computador' },
    { classe: 'em-pe', rotulo: 'No celular' },
  ];
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly foco = linkedSignal(() => ({ x: this.mentor().capa?.focoX ?? 50, y: this.mentor().capa?.focoY ?? 50 }));
  protected readonly posicao = computed(() => `${this.foco().x}% ${this.foco().y}%`);
  protected readonly fonteDaCapa = computed(() => {
    const c = this.mentor().capa;
    return c ? urlDaImagem(c, 1280) : null;
  });
  protected readonly fonteDaFoto = computed(() => {
    const f = this.mentor().foto;
    return f ? urlDaImagem(f, 640) : null;
  });
  protected readonly posicaoDaFoto = computed(() => {
    const f = this.mentor().foto;
    return f ? `${f.focoX}% ${f.focoY}%` : null;
  });
  protected readonly iniciais = computed(() => iniciais(this.nome() || this.mentor().nome));

  constructor() {
    // Fechou a janela no meio de um ajuste: o último ponto de foco vai mesmo assim.
    inject(DestroyRef).onDestroy(() => this.enviarFocoAgora());
  }

  protected async escolher(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) return;
    const id = this.mentor().id;
    this.erro.set(null);
    this.enviando.set(true);
    try {
      const imagem = await prepararImagem(arquivo, [640, 1280, 1920], { largura: 1280, altura: 720 }, 'paisagem', 'de ponta a ponta no topo da página');
      URL.revokeObjectURL(imagem.url);
      this.descartarFoco();
      this.mudou.emit(await this.api.enviarCapaDoMentor(id, imagem.tamanhos, 50, 35));
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : (problemaDe(e).detail ?? 'Não deu para enviar a capa. Tente de novo.'));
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
    const id = this.mentor().id;
    const foco = this.foco();
    const enviar = async () => {
      this.pendente = null;
      try {
        const novo = await this.api.focarCapaDoMentor(id, foco.x, foco.y);
        const atual = this.foco();
        if (this.mentor().id !== id || (atual.x === foco.x && atual.y === foco.y)) this.mudou.emit(novo);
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
    const id = this.mentor().id;
    this.erro.set(null);
    this.enviando.set(true);
    try {
      this.descartarFoco();
      this.mudou.emit(await this.api.removerCapaDoMentor(id));
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para tirar a capa.');
    } finally {
      this.enviando.set(false);
    }
  }
}

const limitar = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
