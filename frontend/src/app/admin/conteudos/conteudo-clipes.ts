import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

import { problemaDe } from '../../api/diagnostico-api';
import {
  Clipe,
  ConteudoDetalhe,
  ConteudosApi,
  duracaoDoVideo,
  LIMITE_DA_FRASE_DO_CLIPE,
  MAXIMO_DE_CLIPES,
} from './conteudos-api';

/**
 * Os clipes do conteúdo: os vídeos curtos em pé que passam na tela Clipes do app, um atrás do outro. O clipe entra pelo
 * link do Vimeo (o servidor confere se está em pé e se é curto) e cada mudança vale na hora, como os materiais das
 * aulas. "Ver como fica" mostra o clipe com o nome e a frase por cima, como no app.
 */
@Component({
  selector: 'app-conteudo-clipes',
  host: { '(window:message)': 'aoAvisoDoPlayer($event)' },
  styleUrls: ['../admin.css', './conteudos.css', './estrutura.css'],
  styles: `
    .clipe {
      display: grid;
      grid-template-columns: 90px minmax(0, 1fr);
      gap: 14px;
      border-radius: 18px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.8);
      padding: 12px;
    }
    .cartaz {
      position: relative;
      display: grid;
      width: 90px;
      height: 160px;
      overflow: hidden;
      place-items: center;
      border-radius: 12px;
      background: linear-gradient(160deg, #17403a, #0f2b26);
      color: #fff;
    }
    .cartaz img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .cartaz:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 3px;
    }
    .tocar {
      position: relative;
      display: grid;
      width: 40px;
      height: 40px;
      place-items: center;
      border-radius: 50%;
      background: rgb(5 14 11 / 0.62);
      transition: transform 160ms var(--ease-mola);
    }
    .cartaz:hover .tocar {
      transform: scale(1.08);
    }
    .tempo {
      position: absolute;
      right: 6px;
      bottom: 6px;
      padding: 1px 6px;
      border-radius: 6px;
      background: rgb(5 14 11 / 0.72);
      font-size: 11.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .dicas > summary {
      display: inline-flex;
      min-height: 48px;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-size: 14.5px;
      font-weight: 600;
      list-style: none;
    }
    .dicas > summary::-webkit-details-marker {
      display: none;
    }
    .dicas > summary:focus-visible {
      border-radius: 10px;
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .dicas[open] .seta {
      transform: rotate(180deg);
    }
    .previa-do-clipe {
      width: min(100vw - 32px, (100dvh - 32px) * 9 / 16, 420px);
      max-width: none;
      aspect-ratio: 9 / 16;
      margin: auto;
      padding: 0;
      overflow: hidden;
      border: 0;
      border-radius: 26px;
      background: #000;
      color: #fff;
    }
    .previa-do-clipe::backdrop {
      background: rgb(5 14 11 / 0.72);
    }
    .previa-do-clipe img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .previa-do-clipe iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
      pointer-events: none;
    }
    .sobre-o-video {
      position: absolute;
      inset: auto 0 0;
      padding: 90px 74px 22px 18px;
      pointer-events: none;
      background: linear-gradient(to top, rgb(5 14 11 / 0.86), transparent);
      text-shadow: 0 1px 6px rgb(0 0 0 / 0.5);
    }
    .fechar-previa {
      position: absolute;
      top: 10px;
      right: 10px;
      display: grid;
      width: 48px;
      height: 48px;
      place-items: center;
      border-radius: 50%;
      background: rgb(5 14 11 / 0.6);
    }
    .fechar-previa:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
  template: `
    @let c = conteudo();
    <section class="bloco" aria-labelledby="titulo-clipes">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 id="titulo-clipes" class="bloco-titulo">Clipes</h2>
        @if (c.clipes.length) {
          <span class="text-[14px] font-semibold text-abeto-2"
            >{{ c.clipes.length }} de {{ maximo }}</span
          >
        }
      </div>
      <p class="ajuda mt-1">
        Vídeos curtos em pé que passam na tela Clipes do app Liderança Adulta, um atrás do outro.
        Quem gosta de um toca nele e abre este conteúdo.
      </p>

      @if (c.estado === 'RASCUNHO' && c.clipes.length) {
        <p class="mt-3">
          <span class="duracao sem-video">Aparecem no app quando você publicar o conteúdo</span>
        </p>
      }

      @if (c.clipes.length < maximo) {
        <form class="mt-4" (submit)="adicionar($event, campoLink.value)">
          <label for="clipe-link" class="campo-rotulo">Link do clipe no Vimeo</label>
          <div class="flex flex-col gap-2 sm:flex-row">
            <input
              #campoLink
              id="clipe-link"
              type="url"
              inputmode="url"
              class="campo min-w-0 flex-1"
              placeholder="https://vimeo.com/…"
              autocomplete="off"
              spellcheck="false"
              [disabled]="adicionando()"
              [value]="link()"
              (input)="link.set(campoLink.value); erroDoLink.set(null)"
              [attr.aria-invalid]="!!erroDoLink()"
              aria-describedby="clipe-ajuda clipe-erro"
            />
            <button
              type="submit"
              class="botao-primario min-h-12 px-6"
              [disabled]="!link().trim() || adicionando()"
              [attr.aria-busy]="adicionando()"
            >
              {{ adicionando() ? 'Conferindo no Vimeo…' : 'Adicionar clipe' }}
            </button>
          </div>
          <p id="clipe-ajuda" class="ajuda mt-1.5">
            Em pé, no formato 9:16 (1080 × 1920), com até 3 minutos. Os melhores têm de 15 a 60
            segundos.
          </p>
          <p id="clipe-erro" role="alert">
            @if (erroDoLink(); as e) {
              <span class="erro-campo">{{ e }}</span>
            }
          </p>
        </form>
      }

      <details class="dicas mt-1">
        <summary>
          Como gravar um bom clipe
          <svg
            class="seta"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </summary>
        <ul class="ajuda mb-2 list-disc space-y-1.5 pl-5">
          <li>Comece pela frase mais forte: a pessoa decide em 2 ou 3 segundos se continua.</li>
          <li>O clipe começa sem som. Grave a legenda no próprio vídeo.</li>
          <li>
            Deixe rosto e legenda no meio: embaixo ficam o nome e a frase, à direita os botões, e
            nos celulares compridos as laterais são cortadas.
          </li>
          <li>O clipe recomeça quando acaba. Termine com um convite para ver o conteúdo.</li>
        </ul>
      </details>

      @if (c.clipes.length) {
        <ol class="mt-3 grid gap-3 lg:grid-cols-2">
          @for (
            k of c.clipes;
            track k.id;
            let i = $index;
            let primeiro = $first;
            let ultimo = $last
          ) {
            <li class="clipe">
              <button
                type="button"
                class="cartaz"
                (click)="ver(k)"
                [attr.aria-label]="'Ver como o clipe ' + (i + 1) + ' fica no app'"
              >
                @if (k.miniaturaUrl; as foto) {
                  <img [src]="foto" alt="" loading="lazy" />
                }
                <span class="tocar" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path
                      d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7z"
                    />
                  </svg>
                </span>
                <span class="tempo">{{ duracaoDoVideo(k.segundos) }}</span>
              </button>

              <div class="flex min-w-0 flex-col">
                <label class="text-[13.5px] font-semibold" [for]="'frase-' + k.id"
                  >Frase do clipe {{ i + 1 }}
                  <span class="font-normal text-abeto-2">(opcional)</span></label
                >
                <textarea
                  #campoFrase
                  [id]="'frase-' + k.id"
                  class="area mt-1 field-sizing-content min-h-[74px]! flex-1 resize-none! rounded-[14px]! px-3! py-2.5! text-[16px]"
                  rows="2"
                  [attr.maxlength]="limite"
                  placeholder="Vazia: o app mostra o resumo"
                  [value]="k.frase"
                  (change)="escrever(k, campoFrase.value)"
                ></textarea>
                <div class="-mb-1 -ml-2 mt-1 flex items-center">
                  <button
                    type="button"
                    class="botao-icone"
                    [disabled]="primeiro || ocupado()"
                    (click)="mover(i, -1)"
                    [attr.aria-label]="'Subir o clipe ' + (i + 1)"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.4"
                      aria-hidden="true"
                    >
                      <path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    class="botao-icone"
                    [disabled]="ultimo || ocupado()"
                    (click)="mover(i, 1)"
                    [attr.aria-label]="'Descer o clipe ' + (i + 1)"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.4"
                      aria-hidden="true"
                    >
                      <path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                  @if (salva() === k.id) {
                    <span class="ml-1 text-[13px] font-semibold text-[#17714a]">Frase salva</span>
                  }
                  @if (tirando() === k.id) {
                    <button
                      type="button"
                      class="ml-auto min-h-12 px-2 text-[14px] font-bold text-[#a52b40]"
                      [disabled]="ocupado()"
                      (click)="tirar(k)"
                    >
                      Tirar
                    </button>
                    <button
                      type="button"
                      class="min-h-12 px-2 text-[14px] font-semibold"
                      (click)="tirando.set(null)"
                    >
                      Cancelar
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="botao-icone perigo ml-auto"
                      (click)="tirando.set(k.id)"
                      [attr.aria-label]="'Tirar o clipe ' + (i + 1)"
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        aria-hidden="true"
                      >
                        <path
                          d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                    </button>
                  }
                </div>
              </div>
            </li>
          }
        </ol>
      }
      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }
      <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>
    </section>

    <dialog
      #previa
      class="previa-do-clipe"
      aria-label="Como o clipe fica no app"
      (close)="aoFechar()"
      (click)="fecharPorFora($event)"
    >
      @if (vendo(); as k) {
        <iframe
          #quadro
          [src]="enderecoDaPrevia()"
          title="Clipe"
          allow="autoplay; encrypted-media"
          tabindex="-1"
        ></iframe>
        @if (previaDoVideo() !== 'tocando') {
          @if (k.miniaturaUrl; as foto) {
            <img [src]="foto" alt="" />
          }
        }
        @if (previaDoVideo() === 'falhou') {
          <p
            class="absolute inset-x-0 top-1/3 mx-6 rounded-2xl bg-[rgb(5_14_11/0.8)] px-5 py-4 text-center text-[15px] leading-snug"
            role="alert"
          >
            O Vimeo não tocou o clipe neste navegador. Confira no Vimeo se ele pode ser incorporado
            em outros sites.
          </p>
        }
        <div class="sobre-o-video">
          <p class="font-display text-[22px] leading-tight font-bold">{{ c.nome }}</p>
          <p class="mt-1.5 text-[14px] leading-snug">{{ k.frase || c.resumo }}</p>
        </div>
        <button type="button" class="fechar-previa" (click)="fechar()" aria-label="Fechar">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
          </svg>
        </button>
      }
    </dialog>
  `,
})
export class ConteudoClipes {
  readonly conteudo = input.required<ConteudoDetalhe>();
  readonly mudou = output<ConteudoDetalhe>();

  private readonly api = inject(ConteudosApi);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('previa');
  private readonly quadro = viewChild<ElementRef<HTMLIFrameElement>>('quadro');

  protected readonly maximo = MAXIMO_DE_CLIPES;
  protected readonly limite = LIMITE_DA_FRASE_DO_CLIPE;
  protected readonly duracaoDoVideo = duracaoDoVideo;

  protected readonly link = signal('');
  protected readonly erroDoLink = signal<string | null>(null);
  protected readonly adicionando = signal(false);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** O clipe com a pergunta "Tirar?" aberta. */
  protected readonly tirando = signal<number | null>(null);
  /** O clipe cuja frase acabou de ser guardada. */
  protected readonly salva = signal<number | null>(null);
  protected readonly anuncio = signal('');
  protected readonly vendo = signal<Clipe | null>(null);
  /** A imagem do clipe fica por cima até o vídeo tocar de verdade. */
  protected readonly previaDoVideo = signal<'carregando' | 'tocando' | 'falhou'>('carregando');

  /** A página do player do app, no modo dos clipes (em laço e sem som). O link vem do servidor: vimeo.com/id(/hash). */
  protected readonly enderecoDaPrevia = computed<SafeResourceUrl | null>(() => {
    const partes = /vimeo\.com\/(\d+)(?:\/([0-9a-f]+))?$/.exec(this.vendo()?.vimeo ?? '');
    if (!partes) return null;
    const busca = new URLSearchParams({ v: partes[1], clipe: '1', mudo: '1' });
    if (partes[2]) busca.set('h', partes[2]);
    return this.sanitizer.bypassSecurityTrustResourceUrl(`/player-do-app.html#${busca}`);
  });

  protected async adicionar(evento: Event, link: string): Promise<void> {
    evento.preventDefault();
    if (!link.trim() || this.adicionando()) return;
    this.erroDoLink.set(null);
    this.adicionando.set(true);
    try {
      this.mudou.emit(await this.api.adicionarClipe(this.conteudo().id, link.trim()));
      this.link.set('');
      this.anuncio.set('Clipe adicionado.');
    } catch (e) {
      const p = problemaDe(e);
      this.erroDoLink.set(
        p.campos?.['vimeo'] ?? p.detail ?? 'Não deu para adicionar o clipe. Tente de novo.',
      );
    } finally {
      this.adicionando.set(false);
    }
  }

  protected async escrever(clipe: Clipe, frase: string): Promise<void> {
    if (frase.trim() === clipe.frase) return;
    if (
      await this.mudar(
        () => this.api.escreverClipe(this.conteudo().id, clipe.id, frase),
        'Não deu para guardar a frase.',
      )
    ) {
      this.salva.set(clipe.id);
      this.anuncio.set('Frase salva.');
    }
  }

  protected async mover(i: number, passo: number): Promise<void> {
    const ids = this.conteudo().clipes.map((k) => k.id);
    [ids[i], ids[i + passo]] = [ids[i + passo], ids[i]];
    if (
      await this.mudar(
        () => this.api.ordenarClipes(this.conteudo().id, ids),
        'Não deu para mudar a ordem.',
      )
    )
      this.anuncio.set(`Clipe na posição ${i + passo + 1}.`);
  }

  protected async tirar(clipe: Clipe): Promise<void> {
    if (
      await this.mudar(
        () => this.api.tirarClipe(this.conteudo().id, clipe.id),
        'Não deu para tirar o clipe.',
      )
    )
      this.anuncio.set('Clipe tirado.');
    this.tirando.set(null);
  }

  protected ver(clipe: Clipe): void {
    this.previaDoVideo.set('carregando');
    this.vendo.set(clipe);
    this.dialogo().nativeElement.showModal();
  }

  /** Os avisos da página do player (só os da prévia aberta). */
  protected aoAvisoDoPlayer(evento: MessageEvent): void {
    if (!this.vendo() || evento.source !== this.quadro()?.nativeElement.contentWindow) return;
    const aviso = (evento.data as { playerDoApp?: { tipo?: string; segundos?: number } } | null)
      ?.playerDoApp;
    // O primeiro aviso chega antes de o quadro aparecer: a imagem só sai com o vídeo andando.
    if (aviso?.tipo === 'tempo' && (aviso.segundos ?? 0) > 0.2) this.previaDoVideo.set('tocando');
    else if (aviso?.tipo === 'erro') this.previaDoVideo.set('falhou');
  }

  /** Clicar fora do clipe (no fundo escuro) fecha. */
  protected fecharPorFora(evento: MouseEvent): void {
    if (evento.target === evento.currentTarget) this.fechar();
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
    this.vendo.set(null);
  }

  /** O Esc também fecha. O aviso chega no quadro seguinte: se outro clipe já abriu, não é para apagar. */
  protected aoFechar(): void {
    if (!this.dialogo().nativeElement.open) this.vendo.set(null);
  }

  private async mudar(acao: () => Promise<ConteudoDetalhe>, falha: string): Promise<boolean> {
    this.erro.set(null);
    this.salva.set(null);
    this.ocupado.set(true);
    try {
      this.mudou.emit(await acao());
      return true;
    } catch (e) {
      const p = problemaDe(e);
      this.erro.set(p.detail ?? falha);
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }
}
