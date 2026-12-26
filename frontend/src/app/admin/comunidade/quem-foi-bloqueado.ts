import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  Injector,
  signal,
  untracked,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { haQuanto } from '../../portal/avisos/quando';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { SeloTeste } from '../selos';
import { PessoaBloqueada } from './dados-do-painel-da-comunidade';
import { JanelaDeSuspender } from './janela-de-suspender';
import { PainelDaComunidade } from './painel-da-comunidade';

/** Quantas pessoas já vistas aparecem antes de "Mostrar as outras". As que têm bloqueio novo aparecem sempre. */
const A_VISTA = 5;

/** "Bloqueado por 3 pessoas, a última há 3 h" ou, quando foi uma só, "Bloqueado por 1 pessoa, há 3 h". */
export function bloqueadoPor(p: PessoaBloqueada, agora: number): string {
  const ha = haQuanto(p.ultimoEm, agora);
  return p.pessoas === 1
    ? `Bloqueado por 1 pessoa, ${ha}`
    : `Bloqueado por ${numero(p.pessoas)} pessoas, a última ${ha}`;
}

/**
 * Quem foi bloqueado por outras pessoas nos últimos 90 dias (GET /api/admin/comunidade/bloqueios). O bloqueio de alguém não é
 * uma denúncia, mas vários da mesma pessoa pedem atenção: daqui a equipe marca que viu ou suspende a conta. Quem bloqueou não
 * aparece, nem o servidor conta.
 */
@Component({
  selector: 'app-quem-foi-bloqueado',
  imports: [Icone, JanelaDeSuspender, SeloTeste],
  styleUrls: ['../conteudos/conteudos.css', './comunidade.css', './denuncias.css'],
  host: { class: 'block' },
  template: `
    <section aria-labelledby="bloqueados-titulo">
      <h2
        id="bloqueados-titulo"
        tabindex="-1"
        class="bloco-titulo focavel inline-block scroll-mt-24 rounded-md"
      >
        Quem foi bloqueado
      </h2>
      <p class="ajuda mt-1">
        Vários bloqueios da mesma pessoa pedem atenção. A tela não diz quem bloqueou.
      </p>

      @if (pessoas(); as lista) {
        @if (!lista.length) {
          <p class="caixa mt-4 text-center text-[15.5px] text-abeto-2">
            Ninguém foi bloqueado nos últimos 90 dias.
          </p>
        } @else {
          <ul class="mt-4 grid gap-3">
            @for (p of aVista(); track p.codigo) {
              <li class="caixa ficha" [class.nova]="p.novos">
                <div class="ficha-quem">
                  <h3
                    class="ficha-nome focavel rounded-md"
                    tabindex="-1"
                    [id]="'bloqueado-' + p.codigo"
                  >
                    {{ p.nome }}
                  </h3>
                  <p class="mt-1 text-[15px] leading-snug">{{ bloqueadoPor(p, agora) }}</p>
                  @if (p.novos || p.teste || suspensa(p)) {
                    <p class="detalhes mt-2">
                      @if (p.novos) {
                        <span class="estado" data-tom="visivel">
                          <app-icone nome="alerta" [tamanho]="15" />
                          {{
                            p.novos === 1 ? '1 bloqueio novo' : numero(p.novos) + ' bloqueios novos'
                          }}
                        </span>
                      }
                      @if (suspensa(p)) {
                        <span class="estado" data-tom="oculto">
                          <app-icone nome="bloquear" [tamanho]="15" /> Conta suspensa
                        </span>
                      }
                      @if (p.teste) {
                        <app-selo-teste />
                      }
                    </p>
                  }
                </div>
                @if (p.novos || !suspensa(p)) {
                  <div class="ficha-acoes">
                    @if (p.novos) {
                      <button
                        type="button"
                        class="botao-pequeno"
                        [attr.aria-label]="'Marcar como visto: ' + p.nome"
                        [attr.aria-busy]="vendo() === p.codigo || null"
                        (click)="ver(p)"
                      >
                        {{ vendo() === p.codigo ? 'Marcando…' : 'Marcar como visto' }}
                      </button>
                    }
                    @if (!suspensa(p)) {
                      <button
                        type="button"
                        class="botao-pequeno"
                        [id]="'suspender-bloqueado-' + p.codigo"
                        [attr.aria-label]="'Suspender a conta de ' + p.nome"
                        (click)="suspendendo.set(p)"
                      >
                        Suspender a conta
                      </button>
                    }
                  </div>
                }
                @if (falhaAoVer()?.codigo === p.codigo) {
                  <p class="erro-campo basis-full" role="alert">
                    <app-icone nome="alerta" [tamanho]="16" /> {{ falhaAoVer()?.texto }}
                  </p>
                }
              </li>
            }
          </ul>
          @if (lista.length > aVista().length) {
            <button type="button" class="botao-pequeno mt-3" (click)="mostrarTodas()">
              {{
                lista.length - aVista().length === 1
                  ? 'Mostrar mais 1 pessoa'
                  : 'Mostrar mais ' + numero(lista.length - aVista().length) + ' pessoas'
              }}
            </button>
          }
        }
      } @else if (erro(); as e) {
        <div class="caixa mt-4" role="alert">
          <p class="text-[16px] font-semibold">{{ e }}</p>
          <button type="button" class="botao-pequeno mt-3" (click)="ler()">Tentar de novo</button>
        </div>
      } @else {
        <p class="ajuda mt-4" role="status">Carregando…</p>
      }
      <p class="sr-only" role="status">{{ dito() }}</p>
    </section>

    @if (suspendendo(); as p) {
      <app-janela-de-suspender
        [codigo]="p.codigo"
        [nome]="p.nome"
        [teste]="!!p.teste"
        (fechou)="fechouASuspensao(p)"
      />
    }
  `,
})
export class QuemFoiBloqueado {
  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly numero = numero;
  protected readonly bloqueadoPor = bloqueadoPor;
  /** A hora de quando a lista foi lida: é dela que se conta o "há 3 h". */
  protected agora = Date.now();

  protected readonly pessoas = signal<PessoaBloqueada[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  /** De quem o "Marcar como visto" está a caminho (o código). */
  protected readonly vendo = signal<string | null>(null);
  protected readonly falhaAoVer = signal<{ codigo: string; texto: string } | null>(null);
  protected readonly suspendendo = signal<PessoaBloqueada | null>(null);
  /** Só para o leitor de tela: o que acabou de acontecer. */
  protected readonly dito = signal('');
  private readonly todas = signal(false);
  private leitura = 0;

  /** As com bloqueio novo e, até completar a conta, as já vistas. O servidor manda as novas primeiro. */
  protected readonly aVista = computed(() => {
    const lista = this.pessoas() ?? [];
    if (this.todas() || lista.length <= A_VISTA + 1) return lista;
    return lista.filter((p, i) => i < A_VISTA || p.novos);
  });

  constructor() {
    // Ao nascer e sempre que uma conta é suspensa ou volta.
    effect(() => {
      this.painel.suspensoes();
      untracked(() => void this.ler());
    });
  }

  protected suspensa(p: PessoaBloqueada): boolean {
    return this.painel.suspensoes().get(p.codigo) ?? !!p.suspensa;
  }

  protected async ler(): Promise<void> {
    const minha = ++this.leitura;
    this.erro.set(null);
    try {
      const lista = await this.painel.bloqueados();
      if (minha !== this.leitura) return;
      this.agora = Date.now();
      this.pessoas.set(lista);
    } catch (e) {
      if (minha !== this.leitura) return;
      this.erro.set(
        falhaDe(e, 'Não deu para carregar a lista. Confira a internet e tente de novo.'),
      );
    }
  }

  protected async ver(p: PessoaBloqueada): Promise<void> {
    if (this.vendo()) return;
    this.vendo.set(p.codigo);
    this.falhaAoVer.set(null);
    try {
      await this.painel.verBloqueios(p.codigo);
      // A pessoa fica no lugar: só na próxima leitura ela vai para depois das que têm bloqueio novo.
      this.pessoas.update((l) =>
        (l ?? []).map((x) => (x.codigo === p.codigo ? { ...x, novos: 0 } : x)),
      );
      this.dito.set(`Marcado como visto: ${p.nome}.`);
      this.focar(`bloqueado-${p.codigo}`);
      void this.painel.atualizarContagens();
    } catch (e) {
      this.falhaAoVer.set({
        codigo: p.codigo,
        texto: falhaDe(e, 'Não deu para marcar como visto. Confira a internet e tente de novo.'),
      });
    } finally {
      this.vendo.set(null);
    }
  }

  protected mostrarTodas(): void {
    const primeira = (this.pessoas() ?? []).find((p) => !this.aVista().includes(p));
    this.todas.set(true);
    if (primeira) this.focar(`bloqueado-${primeira.codigo}`);
  }

  /** Suspendeu: o botão que abriu a janela sumiu, e o foco vai para o nome da pessoa. */
  protected fechouASuspensao(p: PessoaBloqueada): void {
    this.suspendendo.set(null);
    this.focar(`${this.suspensa(p) ? 'bloqueado' : 'suspender-bloqueado'}-${p.codigo}`);
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}
