import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { TextoMarcado } from '../comunidade/texto-marcado';
import { Icone } from '../icone';
import { marcar, pertoDaPalavra } from '../texto-achado';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { ACHADAS, quandoNaLista } from './regras-das-mensagens';
import type { Achada } from './tipos-das-mensagens';

const ESPERA_DA_BUSCA = 300;

/**
 * A busca dentro de uma conversa: o topo vira o campo, e as mensagens achadas cobrem a conversa, a mais nova primeiro.
 * Escolher uma leva até ela, em destaque.
 */
@Component({
  selector: 'app-busca-na-conversa',
  imports: [Icone, TextoMarcado],
  host: { '(keydown.escape)': 'esc($event)' },
  template: `
    <div class="alto" role="search">
      <button type="button" class="m-icone" aria-label="Fechar a busca" (click)="fechou.emit()">
        <app-icone nome="voltar" [tamanho]="22" [espessura]="1.8" />
      </button>
      <div class="campo">
        <app-icone nome="busca" [tamanho]="19" [espessura]="1.8" />
        <input
          #campo
          type="search"
          placeholder="Buscar nesta conversa"
          aria-label="Buscar nesta conversa"
          enterkeyhint="search"
          autocomplete="off"
          spellcheck="false"
          maxlength="80"
          (input)="digitou(campo.value)"
          (keydown.enter)="enter()"
        />
        @if (termo()) {
          <button type="button" class="limpar" aria-label="Limpar a busca" (click)="limpar()">
            <app-icone nome="fechar" [tamanho]="18" [espessura]="1.8" />
          </button>
        }
      </div>
    </div>
    @if (termo().trim().length >= 2) {
      <div class="achadas">
        <p class="sr-only" role="status">{{ resumo() }}</p>
        @if (erro(); as e) {
          <div class="nada falhou" role="alert">
            <p>{{ e }}</p>
            <button type="button" class="m-texto" (click)="deNovo()">Tentar de novo</button>
          </div>
        } @else if (achadas(); as lista) {
          <ul>
            @for (a of naTela(); track a.seq) {
              <li>
                <button type="button" (click)="escolher(a.seq)">
                  <span class="cima"
                    ><b>{{ a.minha ? 'Você' : mesa.nome() }}</b
                    ><span>{{ a.quando }}</span></span
                  >
                  <span class="texto"><app-texto-marcado [pedacos]="a.pedacos" /></span>
                </button>
              </li>
            } @empty {
              <li class="nada">Nada com “{{ buscado() }}” nesta conversa.</li>
            }
            @if (temMais()) {
              <li class="nada">
                Estas são as {{ maximo }} mais novas. Escreva mais uma palavra para achar as
                antigas.
              </li>
            }
          </ul>
        } @else {
          <p class="nada"><span class="m-girando" aria-hidden="true"></span> Buscando…</p>
        }
      </div>
    }
  `,
  styleUrls: ['./mensagens-base.css'],
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 4;
      display: flex;
      flex-direction: column;
      pointer-events: none;
    }
    .alto {
      display: flex;
      flex: none;
      align-items: center;
      gap: 6px;
      min-height: 73px;
      padding: 0 18px 0 12px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.09);
      background: #111214;
      pointer-events: auto;
    }
    .campo {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 10px;
      min-width: 0;
      height: 48px;
      padding: 0 4px 0 16px;
      border-radius: 999px;
      background: #26282c;
    }
    .campo:focus-within {
      box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.4);
    }
    .campo > app-icone {
      color: rgba(255, 255, 255, 0.6);
    }
    input {
      flex: 1;
      min-width: 0;
      height: 100%;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: 400 16px/1.4 var(--pl-fonte);
      outline: none;
      appearance: none;
    }
    input:focus-visible {
      outline: none;
    }
    input::-webkit-search-cancel-button {
      display: none;
    }
    input::placeholder {
      color: rgba(255, 255, 255, 0.56);
    }
    .limpar {
      display: grid;
      flex: none;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: rgba(255, 255, 255, 0.7);
      cursor: pointer;
    }
    .achadas {
      flex: 1;
      min-height: 0;
      padding: 10px 12px 24px;
      overflow-y: auto;
      background: #111214;
      overscroll-behavior: contain;
      pointer-events: auto;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li button {
      display: grid;
      gap: 2px;
      width: 100%;
      min-height: 64px;
      padding: 11px 14px;
      border: 0;
      border-radius: 14px;
      background: none;
      color: #fff;
      font: 400 15.5px/1.45 var(--pl-fonte);
      text-align: left;
      cursor: pointer;
    }
    li button:hover {
      background: rgba(255, 255, 255, 0.06);
    }
    .cima {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      color: rgba(255, 255, 255, 0.6);
      font-size: 13px;
    }
    .cima b {
      color: rgba(255, 255, 255, 0.86);
      font-size: 14.5px;
      font-weight: 600;
    }
    .texto {
      display: -webkit-box;
      overflow: hidden;
      color: rgba(255, 255, 255, 0.78);
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    .nada {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0;
      padding: 18px 14px;
      color: rgba(255, 255, 255, 0.7);
      font-size: 15px;
    }
    .falhou {
      flex-direction: column;
      align-items: flex-start;
      gap: 0;
    }
    .falhou .m-texto {
      margin-left: -10px;
    }
    @media (max-width: 839px) {
      .alto {
        min-height: calc(65px + env(safe-area-inset-top));
        padding: env(safe-area-inset-top) 12px 0 4px;
      }
    }
  `,
})
export class BuscaNaConversa {
  readonly fechou = output<void>();
  /** A mensagem achada em que a pessoa tocou. */
  readonly escolheu = output<number>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  protected readonly maximo = ACHADAS;
  protected readonly termo = signal('');
  protected readonly buscado = signal('');
  protected readonly achadas = signal<Achada[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  private espera: ReturnType<typeof setTimeout> | undefined;
  private vez = 0;

  protected readonly naTela = computed(() =>
    (this.achadas() ?? []).map((a) => ({
      ...a,
      quando: quandoNaLista(a.em, this.mensagens.agora()),
      pedacos: pertoDaPalavra(marcar(a.texto, this.buscado())),
    })),
  );
  protected readonly temMais = computed(() => (this.achadas()?.length ?? 0) >= ACHADAS);
  protected readonly resumo = computed(() => {
    const n = this.achadas()?.length;
    if (n === undefined) return '';
    return n
      ? `${n} ${n === 1 ? 'mensagem encontrada' : 'mensagens encontradas'}.`
      : 'Nenhuma mensagem.';
  });

  constructor() {
    afterNextRender(() => this.campo().nativeElement.focus());
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.espera);
      this.mesa.buscando.set(false);
    });
  }

  protected digitou(texto: string): void {
    this.termo.set(texto);
    clearTimeout(this.espera);
    const q = texto.trim();
    this.erro.set(null);
    this.mesa.buscando.set(q.length >= 2);
    if (q.length < 2) {
      this.vez++;
      this.achadas.set(null);
      return;
    }
    this.espera = setTimeout(() => void this.buscar(q), ESPERA_DA_BUSCA);
  }

  protected limpar(): void {
    this.campo().nativeElement.value = '';
    this.digitou('');
    this.campo().nativeElement.focus();
  }

  /** O primeiro Esc limpa o que foi digitado; o segundo fecha a busca. */
  protected esc(e: Event): void {
    e.stopPropagation();
    e.preventDefault();
    if (this.termo()) this.limpar();
    else this.fechou.emit();
  }

  /** Enter: no computador, vai até a mais nova; no celular, recolhe o teclado para as achadas aparecerem. */
  protected enter(): void {
    const primeira = this.naTela()[0];
    if (matchMedia('(pointer: coarse)').matches) this.campo().nativeElement.blur();
    else if (primeira && this.buscado() === this.termo().trim()) this.escolher(primeira.seq);
  }

  protected escolher(seq: number): void {
    this.escolheu.emit(seq);
  }

  protected deNovo(): void {
    this.erro.set(null);
    void this.buscar(this.termo().trim());
    this.campo().nativeElement.focus();
  }

  private async buscar(q: string): Promise<void> {
    const vez = ++this.vez;
    try {
      const r = await this.mensagens.buscar(q, this.mesa.codigo());
      if (vez !== this.vez) return;
      this.erro.set(null);
      this.buscado.set(q);
      this.achadas.set(r.mensagens);
    } catch (e) {
      if (vez === this.vez)
        this.erro.set(falhaDe(e, 'Não deu para buscar agora. Confira a internet e tente de novo.'));
    }
  }
}
