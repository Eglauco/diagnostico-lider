import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { ContaAchada, FichaDoPlano, LIMITES_DOS_PLANOS, PlanosApi } from './planos-api';

const PRAZOS = [
  { nome: '30 dias', dias: 30 },
  { nome: '3 meses', dias: 91 },
  { nome: '1 ano', dias: 365 },
  { nome: 'Sem prazo', dias: null },
];

/** "2027-03-31": daqui a tantos dias, no dia de Brasília. */
function daquiA(dias: number): string {
  return new Date(Date.now() + dias * 86_400_000).toLocaleDateString('sv-SE', {
    timeZone: 'America/Sao_Paulo',
  });
}

/**
 * Abrir todos os exclusivos para uma pessoa, sem cobrança: quem (pela busca, ou já escolhida), por quê e até quando. A pessoa recebe
 * um aviso, sem o motivo.
 */
@Component({
  selector: 'app-cortesia-dialogo',
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', '../loja/loja.css'],
  template: `
    <dialog #dialogo class="dialogo" aria-labelledby="cortesia-titulo" (close)="fechou.emit()">
      <form class="dialogo-corpo" (submit)="$event.preventDefault(); dar()" novalidate>
        <h2 id="cortesia-titulo" class="display text-[26px] leading-tight font-bold">
          {{ pessoa() ? 'Dar o acesso a ' + pessoa()!.nome : 'Dar uma cortesia' }}
        </h2>
        <p class="mt-2 text-[15px] leading-snug text-abeto-2">
          A pessoa assiste a todos os exclusivos sem pagar e recebe um aviso de que ganhou o acesso.
        </p>

        @if (!pessoa()) {
          <label for="cortesia-busca" class="campo-rotulo mt-5">Para quem</label>
          @if (escolhida(); as e) {
            <div
              class="flex items-center gap-3 rounded-2xl bg-nevoa-2 py-2 pr-2 pl-4 ring-1 ring-linha"
            >
              <p class="min-w-0 flex-1">
                <span class="block truncate text-[15.5px] font-semibold">{{ e.nome }}</span>
                <span class="block truncate text-[13.5px] text-abeto-2">{{ e.email }}</span>
              </p>
              <button type="button" class="botao-pequeno" (click)="trocar()">Trocar</button>
            </div>
          } @else {
            <input
              #campo
              id="cortesia-busca"
              class="campo"
              type="search"
              autocomplete="off"
              enterkeyhint="search"
              placeholder="Nome ou e-mail"
              [value]="busca()"
              (input)="buscar(campo.value)"
              [attr.aria-invalid]="!!erros()['conta']"
              [attr.aria-describedby]="erros()['conta'] ? 'cortesia-conta-erro' : null"
            />
            @if (achadas(); as l) {
              <ul class="mt-2 grid gap-1" aria-label="Pessoas encontradas">
                @for (c of l; track c.conta) {
                  <li>
                    <button
                      type="button"
                      class="flex min-h-14 w-full flex-col justify-center rounded-2xl px-4 py-2 text-left hover:bg-nevoa-2 focus-visible:outline-2 focus-visible:outline-abeto"
                      (click)="escolher(c)"
                    >
                      <span class="block max-w-full truncate text-[15.5px] font-semibold">{{
                        c.nome
                      }}</span>
                      <span class="block max-w-full truncate text-[13.5px] text-abeto-2">{{
                        c.email
                      }}</span>
                    </button>
                  </li>
                } @empty {
                  <li class="ajuda px-1 py-2">Ninguém com esta busca.</li>
                }
              </ul>
            }
          }
          @if (erros()['conta']; as e) {
            <p id="cortesia-conta-erro" class="erro-campo">{{ e }}</p>
          }
        }

        <label for="cortesia-motivo" class="campo-rotulo mt-5">Motivo</label>
        <input
          #campoMotivo
          id="cortesia-motivo"
          class="campo"
          autocomplete="off"
          [attr.maxlength]="limites.motivoDaCortesia"
          [value]="motivo()"
          (input)="motivo.set(campoMotivo.value)"
          [attr.aria-invalid]="!!erros()['motivo']"
          [attr.aria-describedby]="
            erros()['motivo'] ? 'cortesia-motivo-erro' : 'cortesia-motivo-ajuda'
          "
        />
        @if (erros()['motivo']; as e) {
          <p id="cortesia-motivo-erro" class="erro-campo">{{ e }}</p>
        } @else {
          <p id="cortesia-motivo-ajuda" class="ajuda mt-1.5">Só a equipe vê.</p>
        }

        <fieldset class="mt-5">
          <legend class="campo-rotulo">Até quando</legend>
          <div class="flex flex-wrap gap-2">
            @for (p of prazos; track p.nome) {
              <button
                type="button"
                class="chip"
                [attr.aria-pressed]="p.dias === null ? !ate() : ate() === daquiA(p.dias)"
                (click)="ate.set(p.dias === null ? '' : daquiA(p.dias))"
              >
                {{ p.nome }}
              </button>
            }
          </div>
          <label for="cortesia-ate" class="sr-only">O último dia</label>
          <input
            #campoAte
            id="cortesia-ate"
            type="date"
            class="campo mt-3"
            [min]="daquiA(1)"
            [value]="ate()"
            (input)="ate.set(campoAte.value)"
            [attr.aria-invalid]="!!erros()['ate']"
            [attr.aria-describedby]="erros()['ate'] ? 'cortesia-ate-erro' : 'cortesia-ate-ajuda'"
          />
          @if (erros()['ate']; as e) {
            <p id="cortesia-ate-erro" class="erro-campo">{{ e }}</p>
          } @else {
            <p id="cortesia-ate-ajuda" class="ajuda mt-1.5">
              {{
                ate()
                  ? 'O último dia vale inteiro. Uma semana antes, a pessoa recebe um aviso.'
                  : 'Sem data, vale até você encerrar.'
              }}
            </p>
          }
        </fieldset>

        @if (erro(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogo.close()">Cancelar</button>
          <button
            type="submit"
            class="botao-primario"
            [attr.aria-busy]="dando()"
            [disabled]="dando()"
          >
            {{ dando() ? 'Dando o acesso…' : 'Dar o acesso' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class CortesiaDialogo {
  private readonly api = inject(PlanosApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  /** Já escolhida (na ficha de uma pessoa): a busca não aparece. */
  readonly pessoa = input<{ conta: number; nome: string } | null>(null);
  readonly fechou = output<void>();
  readonly deu = output<FichaDoPlano>();

  protected readonly prazos = PRAZOS;
  protected readonly limites = LIMITES_DOS_PLANOS;
  protected readonly daquiA = daquiA;

  protected readonly busca = signal('');
  protected readonly achadas = signal<ContaAchada[] | null>(null);
  protected readonly escolhida = signal<ContaAchada | null>(null);
  protected readonly motivo = signal('');
  protected readonly ate = signal('');
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly erro = signal<string | null>(null);
  protected readonly dando = signal(false);
  private espera: ReturnType<typeof setTimeout> | undefined;
  private leitura = 0;

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.espera);
    const minha = ++this.leitura;
    if (!texto.trim()) {
      this.achadas.set(null);
      return;
    }
    this.espera = setTimeout(async () => {
      try {
        const lista = await this.api.contas(texto);
        if (minha === this.leitura) this.achadas.set(lista);
      } catch (e) {
        if (minha === this.leitura)
          this.erros.set({ conta: problemaDe(e).detail ?? 'Não deu para buscar. Tente de novo.' });
      }
    }, 300);
  }

  protected escolher(c: ContaAchada): void {
    this.escolhida.set(c);
    this.achadas.set(null);
    this.erros.set({});
    this.focar('cortesia-motivo');
  }

  protected trocar(): void {
    this.escolhida.set(null);
    this.busca.set('');
    this.focar('cortesia-busca');
  }

  protected async dar(): Promise<void> {
    const conta = this.pessoa()?.conta ?? this.escolhida()?.conta;
    const motivo = this.motivo().trim();
    const erros: Record<string, string> = {};
    if (!conta) erros['conta'] = 'Escolha a pessoa.';
    if (!motivo) erros['motivo'] = 'Conte o motivo.';
    this.erros.set(erros);
    this.erro.set(null);
    if (!conta || !motivo) {
      this.focar(conta ? 'cortesia-motivo' : 'cortesia-busca');
      return;
    }
    this.dando.set(true);
    try {
      const ficha = await this.api.darCortesia(conta, motivo, this.ate() || null);
      this.dialogo().nativeElement.close();
      this.deu.emit(ficha);
    } catch (e) {
      const p = problemaDe(e);
      if (p.campos) this.erros.set(p.campos);
      else this.erro.set(p.detail ?? 'Não deu para dar o acesso. Tente de novo.');
    } finally {
      this.dando.set(false);
    }
  }

  private focar(id: string): void {
    setTimeout(() => this.dialogo().nativeElement.querySelector<HTMLElement>(`#${id}`)?.focus());
  }
}
