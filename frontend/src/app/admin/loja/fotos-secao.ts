import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { ImagemDoItem } from '../../portal/loja/imagem-do-item';
import {
  abrirFoto,
  CENTRALIZADO,
  Enquadramento,
  fecharFoto,
  FotoAberta,
  recortarFoto,
} from '../recorte/recortar-foto';
import {
  LARGURAS_DA_FOTO_DA_LOJA,
  LEGENDA_MAXIMA,
  MAXIMO_DE_FOTOS,
  MEDIDA_DA_FOTO,
} from './fotos-do-item';
import { FotosRecorte } from './fotos-recorte';
import { FotoNoPainel, ItemNoPainel, ItensApi } from './itens-api';

/** Depois do último toque em subir ou descer, espera um pouco antes de guardar a ordem. */
const ESPERA_DA_ORDEM = 600;

/**
 * As fotos de um item (até 5, em 4:3): enviar uma nova (enquadrar e escrever a legenda), editar a legenda
 * de cada uma, mudar a ordem com subir e descer (a primeira é a do cartão) e remover com confirmação. Cada
 * mudança é salva na hora e devolve o item atualizado.
 */
@Component({
  selector: 'app-fotos-secao',
  host: { class: 'block' },
  imports: [FotosRecorte, ImagemDoItem],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css'],
  template: `
    <section class="bloco" aria-labelledby="titulo-fotos">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="titulo-fotos" class="bloco-titulo" tabindex="-1">Fotos</h2>
        <span class="text-[13.5px] font-semibold text-abeto-2 tabular-nums"
          >{{ ordem().length }} de {{ maximo }}</span
        >
      </div>
      <p class="ajuda mt-1">
        Deitadas (4:3), de preferência com 1.600 × 1.200 px ou mais. A primeira aparece no cartão da
        Loja; todas, na galeria do item. A legenda diz o que a foto mostra e é lida para quem não
        enxerga.
      </p>

      @if (ordem().length) {
        <ol class="mt-4 grid gap-3">
          @for (f of ordem(); track f.id; let i = $index, primeiro = $first, ultimo = $last) {
            <li class="foto-linha">
              <div class="foto-imagem">
                <app-imagem-do-item [foto]="f" [recorte]="true" tamanhos="160px" />
                <span class="marca">{{ primeiro ? 'Capa' : 'Foto ' + (i + 1) }}</span>
              </div>
              <div class="foto-campos">
                <label [for]="'legenda-' + f.id" class="campo-rotulo"
                  >Legenda {{ primeiro ? 'da capa' : 'da foto ' + (i + 1) }}</label
                >
                <textarea
                  #campoLegenda
                  class="area min-h-0! py-2.5!"
                  rows="2"
                  [id]="'legenda-' + f.id"
                  [attr.maxlength]="legendaMaxima"
                  autocapitalize="sentences"
                  [value]="legendaDe(f)"
                  (input)="editarLegenda(f, campoLegenda.value)"
                  [attr.aria-invalid]="!!errosDaLegenda()[f.id]"
                  [attr.aria-describedby]="
                    'legenda-' +
                    f.id +
                    '-conta' +
                    (errosDaLegenda()[f.id] ? ' legenda-' + f.id + '-erro' : '')
                  "
                ></textarea>
                <p
                  [id]="'legenda-' + f.id + '-conta'"
                  class="mt-1 text-right text-[12.5px] text-abeto-2 tabular-nums"
                >
                  {{ legendaDe(f).length }}/{{ legendaMaxima }}
                </p>
                @if (errosDaLegenda()[f.id]; as m) {
                  <p [id]="'legenda-' + f.id + '-erro'" class="erro-campo mt-0!">{{ m }}</p>
                }
                @if (legendaMudou(f)) {
                  <div class="mt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      class="botao-pequeno"
                      [disabled]="salvandoLegenda() === f.id"
                      [attr.aria-busy]="salvandoLegenda() === f.id"
                      (click)="salvarLegenda(f)"
                    >
                      {{ salvandoLegenda() === f.id ? 'Salvando…' : 'Salvar a legenda' }}
                    </button>
                    <button type="button" class="botao-pequeno" (click)="desfazerLegenda(f)">
                      Desfazer
                    </button>
                  </div>
                }
              </div>
              <div class="foto-acoes">
                <button
                  type="button"
                  class="botao-icone"
                  [attr.data-foto]="f.id"
                  data-acao="subir"
                  [disabled]="primeiro"
                  (click)="mover(i, -1)"
                  [attr.aria-label]="'Subir ' + nomeDa(i, primeiro)"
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
                  [attr.data-foto]="f.id"
                  data-acao="descer"
                  [disabled]="ultimo"
                  (click)="mover(i, 1)"
                  [attr.aria-label]="'Descer ' + nomeDa(i, primeiro)"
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
                <button
                  type="button"
                  class="botao-icone perigo"
                  (click)="pedirRemocao(f)"
                  [attr.aria-label]="'Remover ' + nomeDa(i, primeiro)"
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
                      d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                  </svg>
                </button>
              </div>
            </li>
          }
        </ol>
      }

      @if (ordem().length < maximo) {
        <button
          type="button"
          class="zona-foto mt-4"
          [class.zona-ativa]="arrastando()"
          [disabled]="preparando()"
          [attr.aria-busy]="preparando()"
          (click)="seletor.click()"
          (dragover)="$event.preventDefault(); arrastando.set(true)"
          (dragleave)="arrastando.set(false)"
          (drop)="soltou($event)"
        >
          @if (preparando()) {
            <span
              class="size-6 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
              aria-hidden="true"
            ></span>
            <span class="text-[15px] font-semibold">Abrindo a foto…</span>
          } @else {
            <svg
              class="text-abeto-2"
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path
                d="M3.5 8.5A2 2 0 0 1 5.5 6.5h2l1.5-2h6l1.5 2h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"
                stroke-linejoin="round"
              />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            <span class="text-[15px] font-semibold">{{
              ordem().length ? 'Enviar mais uma foto' : 'Enviar a primeira foto'
            }}</span>
            <span class="text-[13px] text-abeto-2"
              ><span class="hidden sm:inline"
                >Arraste o arquivo para cá ou clique para escolher · </span
              >JPG, PNG ou WebP</span
            >
          }
        </button>
      } @else {
        <p class="mt-4 rounded-2xl bg-nevoa-2 px-4 py-3 text-[14px] text-abeto-2">
          O item já tem as {{ maximo }} fotos. Para enviar outra, remova uma.
        </p>
      }
      <input
        #seletor
        type="file"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        accept="image/jpeg,image/png,image/webp,image/avif"
        (change)="escolheu($event)"
      />
      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }
      <p class="sr-only" aria-live="polite">{{ aviso() }}</p>
    </section>

    <!-- A foto nova: o enquadramento e a legenda, e só então o envio. -->
    <dialog
      #dialogoFoto
      class="dialogo dialogo-largo dialogo-medio"
      aria-labelledby="titulo-foto-nova"
      (close)="fechouFoto()"
    >
      <form class="flex h-full flex-col" (submit)="$event.preventDefault(); enviar()" novalidate>
        <div class="relative min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-4 sm:px-7 sm:pt-7">
          <h2 id="titulo-foto-nova" class="display text-[26px] leading-tight font-bold">
            Enquadrar a foto
          </h2>
          @if (aberta(); as foto) {
            <app-fotos-recorte class="mt-4" [foto]="foto" [(enquadramento)]="enquadramento" />
          }
          <label for="legenda-nova" class="campo-rotulo mt-5">Legenda</label>
          <textarea
            #campoLegendaNova
            id="legenda-nova"
            class="area min-h-0! py-2.5!"
            rows="2"
            autocapitalize="sentences"
            [attr.maxlength]="legendaMaxima"
            placeholder="Ex.: A capa dura, com a curva da carreira em relevo"
            [value]="legendaNova()"
            (input)="legendaNova.set(campoLegendaNova.value); erroDaLegendaNova.set(null)"
            [attr.aria-invalid]="!!erroDaLegendaNova()"
            [attr.aria-describedby]="
              'legenda-nova-ajuda' + (erroDaLegendaNova() ? ' legenda-nova-erro' : '')
            "
          ></textarea>
          <p id="legenda-nova-ajuda" class="ajuda mt-1 flex justify-between gap-3">
            <span
              >O que a foto mostra. Aparece embaixo da foto e é lida para quem não enxerga.</span
            >
            <span class="shrink-0 tabular-nums"
              >{{ legendaNova().length }}/{{ legendaMaxima }}</span
            >
          </p>
          @if (erroDaLegendaNova(); as m) {
            <p id="legenda-nova-erro" class="erro-campo">{{ m }}</p>
          }
          @if (erroDoEnvio(); as e) {
            <p class="erro-campo" role="alert">{{ e }}</p>
          }
        </div>
        <div
          class="flex flex-col-reverse gap-2 border-t border-linha px-5 py-4 sm:flex-row sm:justify-end sm:px-7"
        >
          <button type="button" class="botao-secundario" (click)="dialogoFoto.close()">
            Cancelar
          </button>
          <button
            type="submit"
            class="botao-primario"
            [disabled]="enviando()"
            [attr.aria-busy]="enviando()"
          >
            {{ enviando() ? 'Enviando…' : 'Enviar a foto' }}
          </button>
        </div>
      </form>
    </dialog>

    <!-- Remover: sempre pergunta, mostrando qual foto. -->
    <dialog
      #dialogoRemover
      class="dialogo"
      aria-labelledby="titulo-remover-foto"
      aria-describedby="texto-remover-foto"
      (close)="aRemover.set(null)"
    >
      <div class="dialogo-corpo">
        <h2 id="titulo-remover-foto" class="display text-[24px] leading-tight font-bold">
          Remover esta foto?
        </h2>
        @if (aRemover(); as f) {
          <div class="mt-4 flex items-center gap-3">
            <div class="foto-imagem w-24 flex-none">
              <app-imagem-do-item [foto]="f" [recorte]="true" tamanhos="96px" />
            </div>
            <p class="text-[15px] leading-snug">{{ f.legenda }}</p>
          </div>
        }
        <p id="texto-remover-foto" class="ajuda mt-4">
          A foto sai da galeria do item na Loja. Não dá para desfazer: para ter de volta, envie de
          novo.
        </p>
        @if (erroDaRemocao(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogoRemover.close()">
            Cancelar
          </button>
          <button
            type="button"
            class="botao-retirar"
            [disabled]="removendo()"
            [attr.aria-busy]="removendo()"
            (click)="remover()"
          >
            {{ removendo() ? 'Removendo…' : 'Remover a foto' }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    .foto-linha {
      display: grid;
      grid-template-columns: 112px minmax(0, 1fr);
      grid-template-areas:
        'imagem campos'
        'acoes acoes';
      gap: 10px 14px;
      padding: 12px;
      border-radius: 18px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    @media (min-width: 640px) {
      .foto-linha {
        grid-template-columns: 160px minmax(0, 1fr) auto;
        grid-template-areas: 'imagem campos acoes';
      }
    }
    .foto-imagem {
      position: relative;
      grid-area: imagem;
      aspect-ratio: 4 / 3;
      overflow: hidden;
      border-radius: 12px;
      background: #17181b;
    }
    .foto-imagem app-imagem-do-item {
      position: absolute;
      inset: 0;
    }
    .marca {
      position: absolute;
      top: 6px;
      left: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgb(15 43 38 / 0.85);
      color: #fff;
      font-size: 11.5px;
      font-weight: 700;
    }
    .foto-campos {
      grid-area: campos;
      min-width: 0;
    }
    .foto-campos .campo-rotulo {
      margin-bottom: 6px;
      font-size: 14px;
    }
    .foto-acoes {
      display: flex;
      grid-area: acoes;
      justify-content: flex-end;
      gap: 4px;
    }
    @media (min-width: 640px) {
      .foto-acoes {
        flex-direction: column;
        justify-content: flex-start;
      }
    }
    .zona-foto {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 100%;
      min-height: 132px;
      padding: 18px;
      border: 1.5px dashed var(--color-abeto-3);
      border-radius: 20px;
      background: rgb(255 255 255 / 0.6);
      text-align: center;
      transition:
        background-color 160ms,
        border-color 160ms;
    }
    .zona-foto:hover,
    .zona-ativa {
      border-color: var(--color-abeto);
      background: var(--color-nevoa-2);
    }
    .zona-foto:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
  `,
})
export class FotosSecao {
  readonly item = input.required<ItemNoPainel>();
  readonly mudou = output<ItemNoPainel>();

  private readonly api = inject(ItensApi);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogoFoto = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoFoto');
  private readonly dialogoRemover =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRemover');

  protected readonly maximo = MAXIMO_DE_FOTOS;
  protected readonly legendaMaxima = LEGENDA_MAXIMA;

  /** A ordem na tela: a do servidor, até a pessoa mexer (e de novo quando o servidor confirma). */
  protected readonly ordem = linkedSignal(() => this.item().fotos);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal('');

  // ---------------------------------------------------------------- as legendas
  private readonly rascunhos = signal<Record<number, string>>({});
  protected readonly errosDaLegenda = signal<Record<number, string>>({});
  protected readonly salvandoLegenda = signal<number | null>(null);

  // ---------------------------------------------------------------- a foto nova
  protected readonly preparando = signal(false);
  protected readonly arrastando = signal(false);
  protected readonly aberta = signal<FotoAberta | null>(null);
  protected readonly enquadramento = signal<Enquadramento>(CENTRALIZADO);
  protected readonly legendaNova = signal('');
  protected readonly erroDaLegendaNova = signal<string | null>(null);
  protected readonly erroDoEnvio = signal<string | null>(null);
  protected readonly enviando = signal(false);

  // ---------------------------------------------------------------- remover
  protected readonly aRemover = signal<FotoNoPainel | null>(null);
  protected readonly removendo = signal(false);
  protected readonly erroDaRemocao = signal<string | null>(null);

  // ---------------------------------------------------------------- a ordem
  private relogioDaOrdem: ReturnType<typeof setTimeout> | null = null;
  private versaoDaOrdem = 0;
  private fila: Promise<unknown> = Promise.resolve();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      fecharFoto(this.aberta());
      if (this.relogioDaOrdem) {
        clearTimeout(this.relogioDaOrdem);
        this.guardarOrdem();
      }
    });
  }

  protected nomeDa(i: number, primeiro: boolean): string {
    return primeiro ? 'a capa' : `a foto ${i + 1}`;
  }

  protected legendaDe(f: FotoNoPainel): string {
    return this.rascunhos()[f.id] ?? f.legenda;
  }

  protected legendaMudou(f: FotoNoPainel): boolean {
    const r = this.rascunhos()[f.id];
    return r !== undefined && r !== f.legenda;
  }

  protected editarLegenda(f: FotoNoPainel, texto: string): void {
    this.rascunhos.update((r) => ({ ...r, [f.id]: texto }));
    if (this.errosDaLegenda()[f.id]) this.errosDaLegenda.update(({ [f.id]: _, ...resto }) => resto);
  }

  protected desfazerLegenda(f: FotoNoPainel): void {
    this.rascunhos.update(({ [f.id]: _, ...resto }) => resto);
    this.errosDaLegenda.update(({ [f.id]: _, ...resto }) => resto);
  }

  protected async salvarLegenda(f: FotoNoPainel): Promise<void> {
    const legenda = this.legendaDe(f).trim();
    if (!legenda) {
      this.errosDaLegenda.update((e) => ({ ...e, [f.id]: 'Escreva o que a foto mostra.' }));
      this.host.nativeElement.querySelector<HTMLTextAreaElement>(`#legenda-${f.id}`)?.focus();
      return;
    }
    this.salvandoLegenda.set(f.id);
    try {
      const novo = await this.api.mudarLegenda(this.item().id, f.id, legenda);
      this.rascunhos.update(({ [f.id]: _, ...resto }) => resto);
      this.aviso.set('Legenda salva.');
      this.mudou.emit(novo);
    } catch (e) {
      const p = problemaDe(e);
      this.errosDaLegenda.update((r) => ({
        ...r,
        [f.id]:
          p.campos?.['legenda'] ?? p.detail ?? 'Não deu para salvar a legenda. Tente de novo.',
      }));
    } finally {
      this.salvandoLegenda.set(null);
    }
  }

  // ---------------------------------------------------------------- a ordem

  /** Sobe ou desce uma foto na hora; a ordem vai ao servidor logo depois do último toque. O foco segue a foto. */
  protected mover(i: number, passo: number): void {
    const lista = this.ordem();
    const j = i + passo;
    if (j < 0 || j >= lista.length) return;
    const f = lista[i];
    const nova = [...lista];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    this.ordem.set(nova);
    this.erro.set(null);
    this.aviso.set(j === 0 ? 'A foto virou a capa.' : `A foto foi para a posição ${j + 1}.`);
    afterNextRender(
      {
        write: () => {
          const mesmo = this.botao(f.id, passo < 0 ? 'subir' : 'descer');
          (mesmo && !mesmo.disabled
            ? mesmo
            : this.botao(f.id, passo < 0 ? 'descer' : 'subir')
          )?.focus();
        },
      },
      { injector: this.injector },
    );
    this.versaoDaOrdem++;
    if (this.relogioDaOrdem) clearTimeout(this.relogioDaOrdem);
    this.relogioDaOrdem = setTimeout(() => this.guardarOrdem(), ESPERA_DA_ORDEM);
  }

  private guardarOrdem(): void {
    this.relogioDaOrdem = null;
    const versao = this.versaoDaOrdem;
    const id = this.item().id;
    const ids = this.ordem().map((f) => f.id);
    this.fila = this.fila.then(async () => {
      try {
        const novo = await this.api.ordenarFotos(id, ids);
        // Mexeu de novo enquanto salvava: a ordem da tela é mais nova que a resposta.
        if (versao === this.versaoDaOrdem) this.mudou.emit(novo);
      } catch (e) {
        this.erro.set(
          problemaDe(e).detail ??
            'Não deu para guardar a nova ordem. As fotos voltaram para a última ordem salva.',
        );
        this.ordem.set(this.item().fotos);
      }
    });
  }

  private botao(id: number, acao: string): HTMLButtonElement | null {
    return this.host.nativeElement.querySelector<HTMLButtonElement>(
      `[data-foto="${id}"][data-acao="${acao}"]`,
    );
  }

  // ---------------------------------------------------------------- a foto nova

  protected escolheu(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.abrir(arquivo);
  }

  protected soltou(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(false);
    const arquivo = evento.dataTransfer?.files?.[0];
    if (arquivo) void this.abrir(arquivo);
  }

  private async abrir(arquivo: File): Promise<void> {
    this.preparando.set(true);
    this.erro.set(null);
    try {
      const foto = await abrirFoto(arquivo, MEDIDA_DA_FOTO);
      fecharFoto(this.aberta());
      this.aberta.set(foto);
      this.enquadramento.set(CENTRALIZADO);
      this.legendaNova.set('');
      this.erroDaLegendaNova.set(null);
      this.erroDoEnvio.set(null);
      this.dialogoFoto().nativeElement.showModal();
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não foi possível usar essa foto.');
    } finally {
      this.preparando.set(false);
    }
  }

  protected fechouFoto(): void {
    fecharFoto(this.aberta());
    this.aberta.set(null);
  }

  protected async enviar(): Promise<void> {
    const foto = this.aberta();
    if (!foto || this.enviando()) return;
    const legenda = this.legendaNova().trim();
    if (!legenda) {
      this.erroDaLegendaNova.set(
        'Escreva o que a foto mostra: vira o texto para quem não enxerga.',
      );
      document.getElementById('legenda-nova')?.focus();
      return;
    }
    this.enviando.set(true);
    this.erroDoEnvio.set(null);
    try {
      const tamanhos = await recortarFoto(foto, this.enquadramento(), LARGURAS_DA_FOTO_DA_LOJA);
      const novo = await this.api.enviarFoto(this.item().id, tamanhos, legenda);
      this.dialogoFoto().nativeElement.close();
      this.aviso.set('Foto enviada.');
      this.mudou.emit(novo);
    } catch (e) {
      // As falhas do preparo no navegador vêm como Error; as do servidor, como resposta HTTP.
      if (e instanceof Error) {
        this.erroDoEnvio.set(e.message);
      } else {
        const p = problemaDe(e);
        if (p.campos?.['legenda']) {
          this.erroDaLegendaNova.set(p.campos['legenda']);
          document.getElementById('legenda-nova')?.focus();
        } else {
          this.erroDoEnvio.set(p.detail ?? 'Não deu para enviar a foto. Tente de novo.');
        }
      }
    } finally {
      this.enviando.set(false);
    }
  }

  // ---------------------------------------------------------------- remover

  protected pedirRemocao(f: FotoNoPainel): void {
    this.aRemover.set(f);
    this.erroDaRemocao.set(null);
    this.dialogoRemover().nativeElement.showModal();
  }

  protected async remover(): Promise<void> {
    const f = this.aRemover();
    if (!f || this.removendo()) return;
    this.removendo.set(true);
    this.erroDaRemocao.set(null);
    try {
      const novo = await this.api.removerFoto(this.item().id, f.id);
      this.rascunhos.update(({ [f.id]: _, ...resto }) => resto);
      this.dialogoRemover().nativeElement.close();
      this.aviso.set('Foto removida.');
      this.mudou.emit(novo);
      // O foco volta para o título da seção (o botão que abriu a janela saiu com a foto).
      afterNextRender(
        {
          write: () => this.host.nativeElement.querySelector<HTMLElement>('#titulo-fotos')?.focus(),
        },
        { injector: this.injector },
      );
    } catch (e) {
      this.erroDaRemocao.set(problemaDe(e).detail ?? 'Não deu para remover a foto. Tente de novo.');
    } finally {
      this.removendo.set(false);
    }
  }
}
