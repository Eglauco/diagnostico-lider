import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { enderecoDoEmail, ProgramaEmail } from '../mensagens-rh';
import { numeroWhatsapp } from '../rh-api';
import { AvisoDaAba } from './aviso-da-aba';
import { DadosDaAba } from './dados-da-aba';
import { EvolucaoDoLider } from './dados-exemplo';
import { mensagemDoPortal, PedidoDeMensagem, tituloDoPedido } from './mensagens-portal';

const PROGRAMAS: { programa: ProgramaEmail; rotulo: string }[] = [
  { programa: 'GMAIL', rotulo: 'Gmail' },
  { programa: 'OUTLOOK', rotulo: 'Outlook' },
  { programa: 'APP', rotulo: 'App de e-mail' },
];

/**
 * A mensagem pronta da aba Desenvolvimento (lembrar, parabenizar, convidar, avisar da indicação): sai do WhatsApp ou
 * do e-mail de quem está no painel, com o texto editável. Para vários líderes, o e-mail vai em cópia oculta (sem
 * nome) e o WhatsApp, um a um, com o nome e o conteúdo de cada um.
 */
@Component({
  selector: 'app-mensagem-portal-rh',
  imports: [AvisoDaAba],
  styleUrls: ['../acompanhar.css', './folha.css'],
  template: `
    <dialog
      #folha
      class="folha folha-centro"
      aria-labelledby="mensagem-titulo"
      (close)="fechar.emit()"
      (click)="cliqueFora($event)"
    >
      <div class="flex max-h-[inherit] flex-col">
        <div class="flex items-start justify-between gap-3 px-5 pt-4 lg:px-7 lg:pt-6">
          <div class="min-w-0 pt-2">
            <p class="secao-titulo">Mensagem pronta</p>
            <h2 id="mensagem-titulo" class="display mt-1 text-[26px] leading-tight font-bold">
              {{ titulo() }}
            </h2>
          </div>
          <button
            type="button"
            class="folha-fechar -mr-2 shrink-0"
            (click)="folha.close()"
            aria-label="Fechar"
          >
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
        </div>

        <div
          class="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] lg:px-7 lg:pb-7"
        >
          <p class="mt-1 text-[15px] leading-snug text-abeto-2">
            Sai do seu WhatsApp ou do seu e-mail. Dá para mudar o texto antes de mandar.
          </p>
          <label for="mensagem-texto" class="sr-only">Mensagem</label>
          <textarea
            id="mensagem-texto"
            class="mt-4 block w-full resize-y rounded-[18px] bg-white px-4 py-3 text-[16px] leading-relaxed ring-1 ring-linha outline-none focus:ring-2 focus:ring-abeto"
            rows="7"
            [value]="texto()"
            (input)="texto.set($any($event.target).value)"
          ></textarea>

          @if (um(); as e) {
            @if (whatsappDe(e, texto()); as w) {
              <a class="envio envio-whatsapp mt-4 w-full" [href]="w" target="_blank" rel="noopener">
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9z"
                  />
                </svg>
                Mandar pelo WhatsApp
              </a>
            }
          }

          <p class="secao-titulo mt-6">
            {{ varios() ? 'Por e-mail, em cópia oculta' : 'Por e-mail' }}
          </p>
          <div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            @for (p of programas; track p.programa) {
              <a
                class="envio"
                [href]="emailPor(p.programa)"
                [attr.target]="p.programa === 'APP' ? null : '_blank'"
                rel="noopener"
                >{{ p.rotulo }}</a
              >
            }
            <button type="button" class="envio" (click)="copiar()">
              @if (copiado()) {
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.6"
                  aria-hidden="true"
                >
                  <path d="M5 12.5l4.5 4.5L19 7.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                Copiado
              } @else {
                Copiar o texto
              }
            </button>
          </div>
          <p class="sr-only" aria-live="polite">{{ copiado() ? 'Mensagem copiada.' : '' }}</p>

          @if (varios()) {
            <p class="secao-titulo mt-7">Pelo WhatsApp, um a um</p>
            <p class="mt-1 text-[14px] text-abeto-2">
              Cada um recebe com o próprio nome{{
                pedido().tipo === 'lembrar' ? ' e o conteúdo em que parou' : ''
              }}.
            </p>
            <ul
              class="mt-2 divide-y divide-linha/70 rounded-[20px] bg-white px-4 ring-1 ring-linha/70"
            >
              @for (e of pedido().lideres; track e.lider.id) {
                <li class="flex min-h-15 items-center gap-3 py-2">
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-[15.5px] font-semibold">{{
                      e.lider.nome
                    }}</span>
                    @if (e.lider.cargo) {
                      <span class="block truncate text-[13px] text-abeto-2">{{
                        e.lider.cargo
                      }}</span>
                    }
                  </span>
                  @if (whatsappDe(e, null); as w) {
                    <a
                      class="acao-linha acao-whatsapp"
                      [href]="w"
                      target="_blank"
                      rel="noopener"
                      [attr.aria-label]="'Mandar para ' + e.lider.nome + ' pelo WhatsApp'"
                    >
                      <svg
                        width="21"
                        height="21"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9z"
                        />
                      </svg>
                    </a>
                  } @else {
                    <span class="text-[13px] text-abeto-2">sem WhatsApp</span>
                  }
                </li>
              }
            </ul>
          }
        </div>
      </div>
      <app-aviso-da-aba />
    </dialog>
  `,
})
export class MensagemPortalRh {
  readonly pedido = input.required<PedidoDeMensagem>();
  readonly fechar = output<void>();

  private readonly origem = inject(DOCUMENT).location.origin;
  /** Sem uma empresa escolhida no filtro, os líderes não são um time: a mensagem para vários fala com "vocês". */
  private readonly semTime = inject(DadosDaAba, { optional: true })?.semTime() ?? true;
  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');
  protected readonly programas = PROGRAMAS;

  protected readonly titulo = computed(() => tituloDoPedido(this.pedido()));
  protected readonly varios = computed(() => this.pedido().lideres.length > 1);
  protected readonly um = computed(() =>
    this.varios() ? null : (this.pedido().lideres[0] ?? null),
  );
  private readonly mensagem = computed(() =>
    mensagemDoPortal(this.pedido(), this.um(), this.origem, this.semTime),
  );
  /** O texto que sai (editável); volta ao pronto quando o pedido muda. */
  protected readonly texto = linkedSignal(() => this.mensagem().corpo);
  protected readonly copiado = signal(false);
  private relogio: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.relogio));
  }

  /** O WhatsApp de um líder: com o texto editado (um líder só) ou com a mensagem pronta dele (vários). */
  protected whatsappDe(e: EvolucaoDoLider, texto: string | null): string | null {
    const numero = numeroWhatsapp(e.lider.whatsapp);
    if (!numero) return null;
    const corpo = texto ?? mensagemDoPortal(this.pedido(), e, this.origem, this.semTime).corpo;
    return `https://wa.me/${numero}?text=${encodeURIComponent(corpo)}`;
  }

  protected emailPor(programa: ProgramaEmail): string {
    const emails = this.pedido().lideres.map((e) => e.lider.email);
    return enderecoDoEmail(programa, {
      para: this.varios() ? [] : emails,
      ocultos: this.varios() ? emails : [],
      assunto: this.mensagem().assunto,
      corpo: this.texto(),
    });
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.texto());
      this.copiado.set(true);
      clearTimeout(this.relogio);
      this.relogio = setTimeout(() => this.copiado.set(false), 2500);
    } catch {
      // Sem permissão para a área de transferência: o texto continua selecionável no campo.
    }
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }
}
