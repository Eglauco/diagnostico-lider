import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { Icone } from '../../portal/icone';
import { CortesiaDialogo } from './cortesia-dialogo';
import { porqueAssiste, quandoVale } from './frases-do-plano';
import {
  AssinaturaNoPainel,
  dia,
  diaEHora,
  ESTADOS_DA_ASSINATURA,
  ESTADOS_DA_COBRANCA,
  FichaDoPlano,
  LIMITES_DOS_PLANOS,
  PassagemNoPainel,
  PASSOS,
  PlanosApi,
  QUEM_FEZ,
} from './planos-api';

/** O que a equipe confirma, com o motivo. */
interface Pedido {
  acao: 'cancelar' | 'devolver';
  assinatura: AssinaturaNoPainel;
}

/**
 * O plano de uma pessoa: o que ela tem hoje e por quê, a cortesia, e cada assinatura com as cobranças, o que ela aceitou e o
 * histórico. Daqui a equipe confere no provedor, cancela a renovação, devolve o último pagamento e dá ou encerra a cortesia.
 */
@Component({
  selector: 'app-ficha-do-plano',
  imports: [CortesiaDialogo, Icone],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', '../loja/loja.css', './planos.css'],
  styles: `
    .cobranca {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 2px 12px;
      padding: 12px 0;
    }
    summary {
      display: flex;
      min-height: 48px;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-size: 15px;
      font-weight: 600;
      list-style: none;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary:focus-visible {
      border-radius: 12px;
      outline: 2px solid var(--color-abeto);
    }
    summary app-icone {
      transition: transform 200ms;
    }
    details[open] summary app-icone {
      transform: rotate(180deg);
    }
  `,
  template: `
    <div class="mt-5">
      <button type="button" class="botao-pequeno" (click)="voltou.emit()">
        <app-icone nome="seta-esquerda" [tamanho]="18" />
        Todas as pessoas
      </button>
    </div>

    @if (ficha(); as f) {
      <div class="mt-5">
        <p class="rotulo-secao">Plano de</p>
        <h1 class="display mt-2 text-[34px] leading-none font-bold break-words sm:text-[44px]">
          {{ f.nome }}
        </h1>
        <p class="mt-2 text-[15px] text-abeto-2">
          <span class="break-all">{{ f.email }}</span> · na plataforma desde {{ dia(f.desde) }}
        </p>
      </div>

      <div
        class="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
      >
        <div class="grid grid-cols-[minmax(0,1fr)] gap-5">
          <section class="bloco" aria-labelledby="titulo-plano-de-hoje">
            <h2 id="titulo-plano-de-hoje" class="bloco-titulo">
              {{ f.plano ?? 'Tudo aberto' }}
            </h2>
            <p class="mt-1 text-[15.5px] leading-snug">{{ porque() }}</p>
            @if (aviso(); as a) {
              <p
                class="mt-3 rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] text-[#17714A]"
                role="status"
              >
                {{ a }}
              </p>
            }
            @if (erroDaAcao(); as e) {
              <p class="erro-campo" role="alert">{{ e }}</p>
            }
          </section>

          @for (a of f.assinaturas; track a.id; let primeira = $first) {
            @let e = estados[a.estado];
            <section class="bloco" [attr.aria-labelledby]="'assinatura-' + a.id">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 [id]="'assinatura-' + a.id" class="bloco-titulo">{{ a.preco }}</h2>
                <span class="situacao" [class]="e.classe">{{ e.texto }}</span>
              </div>
              <p class="mt-1 text-[15px] leading-snug text-abeto-2">{{ quandoVale(a) }}</p>
              @if (a.aDevolverDesde) {
                <p class="nota nota-atencao mt-3">
                  <app-icone nome="alerta" [tamanho]="20" />
                  <span
                    >O dinheiro ainda não voltou para a pessoa: pedido em
                    {{ dia(a.aDevolverDesde) }}.</span
                  >
                </p>
              }

              @if (a.podeCancelar || a.devolucao || a.referencia) {
                <div class="mt-4 flex flex-wrap gap-2">
                  @if (a.referencia && a.estado !== 'ENCERRADA') {
                    <button
                      type="button"
                      class="botao-pequeno"
                      [disabled]="ocupado()"
                      (click)="conferir(a)"
                    >
                      {{ conferindo() === a.id ? 'Conferindo…' : 'Conferir no provedor' }}
                    </button>
                  }
                  @if (a.podeCancelar) {
                    <button
                      type="button"
                      class="botao-pequeno"
                      [disabled]="ocupado()"
                      (click)="pedir('cancelar', a)"
                    >
                      Cancelar a renovação
                    </button>
                  }
                  @if (a.devolucao) {
                    <button
                      type="button"
                      class="botao-pequeno texto-perigo"
                      [disabled]="ocupado()"
                      (click)="pedir('devolver', a)"
                    >
                      Devolver e encerrar
                    </button>
                  }
                </div>
              }

              @if (a.soNaLoja && a.estado !== 'ENCERRADA') {
                <p class="ajuda mt-3 max-w-2xl">
                  Assinou no iPhone: só a própria pessoa cancela e pede o dinheiro de volta. No
                  aparelho, fica em Ajustes, no nome dela, Assinaturas. A devolução se pede à Apple,
                  em reportaproblem.apple.com.
                </p>
              }

              <dl class="dados mt-5">
                @if (a.pagamento) {
                  <div>
                    <dt>Forma de pagamento</dt>
                    <dd>{{ a.pagamento }}</dd>
                  </div>
                }
                @if (a.comecouEm) {
                  <div>
                    <dt>Começou em</dt>
                    <dd>{{ dia(a.comecouEm) }}</dd>
                  </div>
                }
                @if (a.veioDe) {
                  <div>
                    <dt>Assinou a partir de</dt>
                    <dd>{{ a.veioDe }}</dd>
                  </div>
                }
                <div>
                  <dt>Provedor</dt>
                  <dd class="wrap-anywhere">
                    {{ a.provedor }}{{ a.referencia ? ' · ' + a.referencia : '' }}
                    @if (a.conferidaEm) {
                      <span class="block text-[13.5px] text-abeto-2"
                        >Conferida em {{ diaEHora(a.conferidaEm) }}</span
                      >
                    }
                  </dd>
                </div>
                <div class="sm:col-span-2">
                  <dt>O que a pessoa aceitou</dt>
                  <dd>
                    “{{ a.aceite }}”
                    <span class="block text-[13.5px] text-abeto-2"
                      >Em {{ diaEHora(a.criadaEm) }}, com os Termos de uso de
                      {{ dia(a.termos + 'T12:00:00Z') }}</span
                    >
                  </dd>
                </div>
              </dl>

              @if (a.cobrancas.length) {
                <h3 class="titulo-bloco mt-6">Cobranças</h3>
                <ul class="mt-1 divide-y divide-linha">
                  @for (c of a.cobrancas; track $index) {
                    @let ec = cobranca[c.estado];
                    <li class="cobranca">
                      <div class="min-w-0">
                        <p class="text-[15.5px] font-semibold tabular-nums">{{ c.valor }}</p>
                        <p class="text-[14px] text-abeto-2 break-words">
                          {{ dia(c.em) }}{{ c.venceria ? ' (a de ' + dia(c.venceria) + ')' : ''
                          }}{{ c.pagamento ? ' · ' + c.pagamento : '' }}
                        </p>
                        @if (c.recibo) {
                          <a
                            [href]="c.recibo"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="-ml-1 inline-flex min-h-12 items-center gap-1.5 rounded-lg px-1 text-[14.5px] font-semibold underline decoration-linha underline-offset-4"
                            >{{
                              c.estado === 'ABERTA' || c.estado === 'FALHOU'
                                ? 'Página do pagamento'
                                : 'Comprovante'
                            }}
                            <app-icone nome="externo" [tamanho]="15" /><span class="sr-only">
                              (abre em outra aba)</span
                            ></a
                          >
                        }
                      </div>
                      <span class="situacao self-start" [class]="ec.classe">{{ ec.texto }}</span>
                    </li>
                  }
                </ul>
              }

              @if (a.historico.length) {
                <details class="mt-4 border-t border-linha pt-1" [open]="primeira">
                  <summary>
                    Tudo o que aconteceu
                    <app-icone class="ml-auto" nome="seta-baixo" [tamanho]="18" />
                  </summary>
                  <ol class="historico mt-1 mb-1">
                    @for (h of a.historico; track $index) {
                      <li class="text-[14.5px] leading-snug">
                        <p class="font-semibold">{{ passos[h.passo] ?? h.passo }}</p>
                        <p class="text-abeto-2">{{ diaEHora(h.em) }} · {{ quem(h) }}</p>
                        @if (h.texto) {
                          <p class="mt-0.5 break-words">{{ h.texto }}</p>
                        }
                      </li>
                    }
                  </ol>
                </details>
              }
            </section>
          } @empty {
            <p class="bloco ajuda">Nunca abriu o pagamento.</p>
          }
        </div>

        <section class="bloco lg:sticky lg:top-24" aria-labelledby="titulo-cortesia">
          <h2 id="titulo-cortesia" class="bloco-titulo">Cortesia</h2>
          @if (f.cortesia; as k) {
            <p class="mt-1 text-[15.5px] leading-snug font-semibold">
              {{ k.ate ? 'Até ' + dia(k.ate) : 'Sem prazo' }}
            </p>
            <p class="ajuda mt-1 break-words">
              “{{ k.motivo }}”<br />Desde {{ dia(k.desde)
              }}{{ k.dadaPor ? ', por ' + k.dadaPor : '' }}
            </p>
            @if (encerrando()) {
              <p class="mt-4 text-[15px] font-semibold">
                Encerrar agora? Os exclusivos fecham na hora, e a pessoa recebe um aviso.
              </p>
              <div class="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  class="botao-perigo"
                  [disabled]="ocupado()"
                  (click)="encerrarCortesia(k.id)"
                >
                  Encerrar
                </button>
                <button type="button" class="botao-pequeno" (click)="encerrando.set(false)">
                  Manter
                </button>
              </div>
            } @else {
              <button type="button" class="botao-pequeno mt-4" (click)="encerrando.set(true)">
                Encerrar a cortesia
              </button>
            }
          } @else if (f.motivo === 'EQUIPE' || f.motivo === 'MENTOR') {
            <p class="ajuda mt-1">Não precisa: esta pessoa já assiste a tudo.</p>
          } @else {
            <p class="ajuda mt-1">
              Abre todos os exclusivos para esta pessoa, sem cobrança, pelo tempo que você escolher.
            </p>
            <button type="button" class="botao-pequeno mt-4" (click)="dando.set(true)">
              Dar o acesso
            </button>
          }
        </section>
      </div>

      @if (dando()) {
        <app-cortesia-dialogo
          [pessoa]="{ conta: f.conta, nome: f.nome }"
          (fechou)="dando.set(false)"
          (deu)="ganhou($event)"
        />
      }
    } @else if (erro(); as e) {
      <div class="bloco mt-5" role="alert">
        <p class="text-[16px] font-semibold">{{ e }}</p>
        <button type="button" class="botao-pequeno mt-3" (click)="carregar()">
          Tentar de novo
        </button>
      </div>
    } @else {
      <div class="grid place-items-center py-20" aria-busy="true">
        <span
          class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
          aria-hidden="true"
        ></span>
        <span class="sr-only">Abrindo o plano da pessoa…</span>
      </div>
    }

    <!-- Cancelar e devolver: o que acontece, e o motivo. -->
    <dialog #dialogo class="dialogo" aria-labelledby="acao-titulo" (close)="pedido.set(null)">
      @if (pedido(); as p) {
        <form class="dialogo-corpo" (submit)="$event.preventDefault(); confirmar()" novalidate>
          <h2 id="acao-titulo" class="display text-[24px] leading-tight font-bold">
            {{ p.acao === 'cancelar' ? 'Cancelar a renovação?' : 'Devolver o pagamento?' }}
          </h2>
          <p class="mt-2 text-[15px] leading-snug text-abeto-2">
            @if (p.acao === 'cancelar') {
              A pessoa continua assistindo até {{ dia(p.assinatura.valeAte) }}, não é mais cobrada e
              recebe o protocolo por e-mail.
            } @else {
              A assinatura termina agora, e os exclusivos fecham. O valor de
              <b class="text-abeto">{{ p.assinatura.devolucao }}</b> volta inteiro para a pessoa,
              pela mesma forma em que ela pagou. Não dá para desfazer.
            }
          </p>
          <label for="acao-motivo" class="campo-rotulo mt-5">Motivo</label>
          <textarea
            #campoDoMotivo
            id="acao-motivo"
            class="campo area"
            rows="3"
            [attr.maxlength]="limites.motivo"
            [value]="motivo()"
            (input)="motivo.set(campoDoMotivo.value); erroDoMotivo.set(null)"
            [attr.aria-invalid]="!!erroDoMotivo()"
            [attr.aria-describedby]="erroDoMotivo() ? 'acao-motivo-erro' : 'acao-motivo-ajuda'"
          ></textarea>
          @if (erroDoMotivo(); as e) {
            <p id="acao-motivo-erro" class="erro-campo" role="alert">{{ e }}</p>
          } @else {
            <p id="acao-motivo-ajuda" class="ajuda mt-1.5">Fica no histórico, só para a equipe.</p>
          }
          <div class="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="submit"
              [class]="p.acao === 'cancelar' ? 'botao-primario' : 'botao-perigo'"
              [attr.aria-busy]="ocupado()"
              [disabled]="ocupado()"
            >
              {{ p.acao === 'cancelar' ? 'Cancelar a renovação' : 'Devolver e encerrar' }}
            </button>
            <button type="button" class="botao-secundario" (click)="dialogo.close()">Voltar</button>
          </div>
        </form>
      }
    </dialog>
  `,
})
export class FichaDoPlanoPainel {
  private readonly api = inject(PlanosApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  readonly conta = input.required<number>();
  readonly voltou = output<void>();

  protected readonly dia = dia;
  protected readonly diaEHora = diaEHora;
  protected readonly estados = ESTADOS_DA_ASSINATURA;
  protected readonly cobranca = ESTADOS_DA_COBRANCA;
  protected readonly passos = PASSOS;
  protected readonly limites = LIMITES_DOS_PLANOS;

  protected readonly ficha = signal<FichaDoPlano | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly erroDaAcao = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly conferindo = signal<number | null>(null);
  protected readonly dando = signal(false);
  protected readonly encerrando = signal(false);
  protected readonly pedido = signal<Pedido | null>(null);
  protected readonly motivo = signal('');
  protected readonly erroDoMotivo = signal<string | null>(null);

  protected readonly porque = computed(() => porqueAssiste(this.ficha()!));
  protected readonly quandoVale = quandoVale;

  constructor() {
    effect(() => {
      this.conta();
      untracked(() => {
        this.ficha.set(null);
        this.aviso.set(null);
        this.erroDaAcao.set(null);
        this.encerrando.set(false);
        void this.carregar();
      });
    });
  }

  protected async carregar(): Promise<void> {
    const conta = this.conta();
    this.erro.set(null);
    try {
      const f = await this.api.ficha(conta);
      if (conta === this.conta()) this.ficha.set(f);
    } catch (e) {
      if (conta === this.conta())
        this.erro.set(problemaDe(e).detail ?? 'Não deu para abrir esta pessoa.');
    }
  }

  protected quem(h: PassagemNoPainel): string {
    return h.nome ? `por ${h.nome}` : QUEM_FEZ[h.quem];
  }

  protected ganhou(f: FichaDoPlano): void {
    this.dando.set(false);
    this.ficha.set(f);
    this.aviso.set('Pronto: a pessoa já assiste a tudo.');
  }

  protected conferir(a: AssinaturaNoPainel): Promise<void> {
    this.conferindo.set(a.id);
    return this.fazer(() => this.api.conferir(a.id), 'Conferido com o provedor.').finally(() =>
      this.conferindo.set(null),
    );
  }

  protected encerrarCortesia(id: number): Promise<void> {
    return this.fazer(() => this.api.encerrarCortesia(id), 'A cortesia foi encerrada.').finally(
      () => this.encerrando.set(false),
    );
  }

  protected pedir(acao: Pedido['acao'], assinatura: AssinaturaNoPainel): void {
    this.pedido.set({ acao, assinatura });
    this.motivo.set('');
    this.erroDoMotivo.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected async confirmar(): Promise<void> {
    const p = this.pedido();
    const motivo = this.motivo().trim();
    if (!p || this.ocupado()) return;
    if (!motivo) {
      this.erroDoMotivo.set('Conte o motivo.');
      document.getElementById('acao-motivo')?.focus();
      return;
    }
    await this.fazer(
      () => this.api[p.acao](p.assinatura.id, motivo),
      p.acao === 'cancelar'
        ? 'A renovação foi cancelada.'
        : 'A assinatura terminou, e o pedido de devolução foi para o provedor.',
    );
    this.dialogo().nativeElement.close();
  }

  private async fazer(pedido: () => Promise<FichaDoPlano | null>, aviso: string): Promise<void> {
    this.ocupado.set(true);
    this.aviso.set(null);
    this.erroDaAcao.set(null);
    try {
      const f = await pedido();
      // A pessoa excluiu a conta enquanto a ficha estava aberta.
      if (!f) {
        this.voltou.emit();
        return;
      }
      this.ficha.set(f);
      this.aviso.set(aviso);
    } catch (e) {
      this.erroDaAcao.set(problemaDe(e).detail ?? 'Não deu para fazer agora. Tente de novo.');
      // Outra pessoa da equipe (ou o provedor) pode ter mudado algo: a ficha volta como está.
      void this.carregar();
    } finally {
      this.ocupado.set(false);
    }
  }
}
