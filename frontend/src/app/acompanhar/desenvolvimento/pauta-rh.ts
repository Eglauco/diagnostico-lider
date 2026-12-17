import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { primeiroNome } from '../rh-api';
import { AvisoDaAba } from './aviso-da-aba';
import { DadosDaAba } from './dados-da-aba';
import { LiderCompleto, pautaDoUmAUm, textoDaPauta } from './dados-time';
import { IconeDev } from './icone-dev';

/**
 * A pauta do 1:1 com um líder, montada do que ele fez no portal: o que estudou, onde travou, o PDI e
 * perguntas para a conversa. Dá para copiar ou mandar ao líder antes da conversa.
 */
@Component({
  selector: 'app-pauta-rh',
  imports: [AvisoDaAba, IconeDev],
  styleUrls: ['./folha.css', './secoes.css'],
  template: `
    <dialog
      #folha
      class="folha folha-centro"
      aria-labelledby="pauta-titulo"
      (close)="fechar.emit()"
      (click)="cliqueFora($event)"
    >
      <div class="flex max-h-[inherit] flex-col">
        <div class="flex items-start justify-between gap-3 px-5 pt-4 lg:px-7 lg:pt-6">
          <div class="min-w-0 pt-2">
            <p class="sobretitulo">Pauta do 1:1</p>
            <h2 id="pauta-titulo" class="display mt-1 text-[26px] leading-tight font-bold">
              Conversa com {{ primeiro() }}
            </h2>
          </div>
          <button
            type="button"
            class="folha-fechar -mr-2 shrink-0"
            (click)="folha.close()"
            aria-label="Fechar"
          >
            <app-icone-dev nome="fechar" [tamanho]="20" [traco]="2.4" />
          </button>
        </div>
        <div
          class="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] lg:px-7 lg:pb-7"
        >
          <p class="texto-apoio mt-1">
            Montada do que {{ primeiro() }} fez no portal e do PDI. Copie ou mande antes da
            conversa.
          </p>
          @for (b of blocos(); track b.titulo) {
            <section class="mt-5" [attr.aria-label]="b.titulo">
              <h3 class="sobretitulo">{{ b.titulo }}</h3>
              <ul class="mt-2 space-y-2 rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
                @for (item of b.itens; track $index) {
                  <li class="flex gap-2.5 text-[15px] leading-snug">
                    <span
                      class="mt-2 block size-1.5 shrink-0 rounded-full bg-abeto-3"
                      aria-hidden="true"
                    ></span>
                    <span>{{ item }}</span>
                  </li>
                }
              </ul>
            </section>
          }
          <div class="mt-6 grid gap-2 sm:grid-cols-2">
            <button type="button" class="botao-primario min-h-12 w-full" (click)="mandar()">
              <app-icone-dev nome="aviao" [tamanho]="18" /> Mandar para {{ primeiro() }}
            </button>
            <button type="button" class="botao-leve min-h-12 w-full" (click)="copiar()">
              <app-icone-dev [nome]="copiada() ? 'check' : 'copiar'" [tamanho]="18" />
              {{ copiada() ? 'Pauta copiada' : 'Copiar a pauta' }}
            </button>
          </div>
          @if (lider().x.pdi) {
            <button type="button" class="botao-texto mt-3" (click)="registrarDepois()">
              Depois da conversa, registrar o check-in do PDI
            </button>
          }
          <p class="sr-only" aria-live="polite">{{ copiada() ? 'Pauta copiada' : '' }}</p>
        </div>
      </div>
      <app-aviso-da-aba />
    </dialog>
  `,
})
export class PautaRh {
  readonly lider = input.required<LiderCompleto>();
  readonly fechar = output<void>();

  private readonly dados = inject(DadosDaAba);
  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');

  protected readonly primeiro = computed(() => primeiroNome(this.lider().e.lider.nome));
  protected readonly blocos = computed(() => pautaDoUmAUm(this.lider()));
  protected readonly copiada = signal(false);
  private relogio: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.relogio));
  }

  private texto(): string {
    return textoDaPauta(this.primeiro(), this.blocos());
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.texto());
      this.copiada.set(true);
      clearTimeout(this.relogio);
      this.relogio = setTimeout(() => this.copiada.set(false), 2500);
    } catch {
      this.dados.avisar('Não deu para copiar aqui. Use "Mandar" e copie de lá.');
    }
  }

  /** Fecha a pauta e abre a mensagem pronta (WhatsApp ou e-mail), com a pauta no texto. */
  protected mandar(): void {
    const l = this.lider();
    const texto = this.texto();
    this.folha().nativeElement.close();
    this.dados.escrever('pauta', [l.e], { texto });
  }

  protected registrarDepois(): void {
    const id = this.lider().e.lider.id;
    this.folha().nativeElement.close();
    this.dados.abrirLider(id, 'pdi');
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }
}
