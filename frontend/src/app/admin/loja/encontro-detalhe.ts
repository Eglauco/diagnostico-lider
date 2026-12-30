import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { diaPorExtenso, faixa, maiuscula, quantoFalta } from '../../portal/loja/encontros';
import { AberturaDaData, DataDialogo } from './data-dialogo';
import {
  EncontrosApi,
  Participante,
  QuemVai,
  situacaoDoEncontro,
  terminou,
  vagasDoEncontro,
} from './encontros-api';
import { ItemNoPainel, ItensApi, OpcaoNoPainel } from './itens-api';

type Rodape = 'cancelar' | 'remover' | null;

const pessoas = (n: number) => (n === 1 ? '1 pessoa' : `${numero(n)} pessoas`);

/**
 * Um encontro, para a equipe: a data, o link da sala e quem vai, com o que cada pessoa quer levar. Daqui a equipe muda a
 * data, as vagas e o link, fecha os pedidos e cancela o encontro (os créditos voltam, e todos recebem o motivo).
 */
@Component({
  selector: 'app-encontro-detalhe',
  imports: [DataDialogo, RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './loja.css'],
  template: `
    <dialog
      #dialogo
      class="dialogo dialogo-largo dialogo-medio"
      aria-labelledby="encontro-titulo"
      (close)="aoFechar($event)"
    >
      <div class="flex flex-col">
        <header
          class="flex items-start justify-between gap-4 border-b border-linha px-5 pt-5 pb-4 sm:px-7 sm:pt-6"
        >
          <div class="min-w-0">
            @if (dados(); as d) {
              @let s = situacao()!;
              <p class="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span
                  class="inline-flex min-h-7 items-center rounded-full px-2.5 text-[13px] font-semibold"
                  [class]="s.classe"
                  >{{ s.texto }}</span
                >
                @if (falta(); as f) {
                  <span class="text-[14px] font-semibold">{{ f }}</span>
                }
              </p>
              <h2
                id="encontro-titulo"
                class="display mt-2 text-[26px] leading-tight font-bold break-words"
              >
                {{ d.encontro.item }}
              </h2>
              <p class="mt-0.5 text-[15px] text-abeto-2">{{ quando() }}</p>
            } @else {
              <h2 id="encontro-titulo" class="display text-[26px] leading-tight font-bold">
                Encontro
              </h2>
            }
          </div>
          <button
            type="button"
            class="-mt-1 -mr-2 grid size-12 shrink-0 place-items-center rounded-full text-abeto-2 hover:bg-nevoa hover:text-abeto"
            aria-label="Fechar"
            (click)="fechar()"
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
              <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
            </svg>
          </button>
        </header>

        <div
          class="relative min-h-0 flex-1 space-y-7 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7"
        >
          @if (erroAoAbrir(); as e) {
            <div role="alert">
              <p class="text-[16px] font-semibold">{{ e }}</p>
              <button type="button" class="botao-pequeno mt-3" (click)="carregar()">
                Tentar de novo
              </button>
            </div>
          } @else if (!dados()) {
            <div class="grid place-items-center py-16" aria-busy="true">
              <span
                class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
                aria-hidden="true"
              ></span>
              <span class="sr-only">Abrindo o encontro…</span>
            </div>
          } @else {
            @let e = dados()!.encontro;
            @if (aviso(); as a) {
              <p
                class="rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] text-[#17714A]"
                role="status"
              >
                {{ a }}
              </p>
            }
            @if (erro(); as m) {
              <p
                class="rounded-2xl bg-travada-suave px-4 py-3 text-[15px] text-[#A52B40]"
                role="alert"
              >
                {{ m }}
              </p>
            }

            @if (e.canceladaEm) {
              <p class="text-[15px]">
                <strong class="font-semibold">Motivo:</strong> {{ e.motivo }}
              </p>
            } @else if (!passou()) {
              <section aria-labelledby="sala-titulo">
                <h3 id="sala-titulo" class="titulo-bloco">A sala</h3>
                @if (e.linkDaSala; as sala) {
                  <p class="mt-2 text-[15px] break-all">
                    <a
                      class="font-semibold underline underline-offset-2"
                      [href]="sala"
                      target="_blank"
                      rel="noopener"
                      >{{ sala }}</a
                    >
                  </p>
                  <p class="ajuda mt-1">
                    Quem tem vaga recebe este link um dia antes, por e-mail e em Meus pedidos.
                  </p>
                } @else {
                  <p class="mt-2 text-[15px]">
                    Ainda falta o link. Quem tem vaga recebe um dia antes, por e-mail e em Meus
                    pedidos.
                  </p>
                }
                <div class="mt-3 flex flex-wrap gap-2">
                  @if (!e.linkDaSala) {
                    <button
                      type="button"
                      class="botao-pequeno"
                      [disabled]="!!fazendo()"
                      (click)="mudar('linkDaSala')"
                    >
                      Pôr o link da sala
                    </button>
                  }
                  <button
                    type="button"
                    class="botao-pequeno"
                    [disabled]="!!fazendo()"
                    (click)="mudar()"
                  >
                    {{ e.linkDaSala ? 'Mudar data, vagas ou link' : 'Mudar data ou vagas' }}
                  </button>
                  @if (!comecou()) {
                    <button
                      type="button"
                      class="botao-pequeno"
                      [disabled]="!!fazendo()"
                      (click)="alternar()"
                    >
                      {{ e.ativa ? 'Fechar para novos pedidos' : 'Reabrir os pedidos' }}
                    </button>
                  }
                </div>
              </section>
            }

            @if (esperando().length) {
              <section aria-labelledby="esperando-titulo">
                <h3 id="esperando-titulo" class="titulo-bloco">
                  Esperando a sua confirmação ({{ numero(esperando().length) }})
                </h3>
                <p class="ajuda mt-1">
                  Sem a sua confirmação até a hora do encontro, o pedido é desfeito e os créditos
                  voltam.
                </p>
                <ul class="mt-3 grid gap-2">
                  @for (p of esperando(); track p.numero) {
                    <li>
                      <a
                        class="pessoa"
                        routerLink="/administrador/loja"
                        [queryParams]="{ pedido: p.numero }"
                      >
                        <span class="nome">{{ p.nome }}</span>
                        <span class="contato">{{ contato(p) }}</span>
                        @if (p.levar; as l) {
                          <span class="levar">“{{ l }}”</span>
                        }
                        <span class="ver">Ver o pedido</span>
                      </a>
                    </li>
                  }
                </ul>
              </section>
            }

            @if (e.canceladaEm) {
              <section aria-labelledby="tinha-titulo">
                <h3 id="tinha-titulo" class="titulo-bloco">Quem tinha vaga</h3>
                <p class="mt-2 text-[15px]">
                  {{
                    sairam().length
                      ? 'Os créditos voltaram para todos, e cada pessoa recebeu o motivo.'
                      : 'Ninguém tinha reservado.'
                  }}
                </p>
                @if (sairam().length) {
                  <ul class="mt-3 grid gap-1.5">
                    @for (p of sairam(); track p.numero) {
                      <li class="text-[15px]">
                        {{ p.nome }} <span class="text-abeto-2">· pedido {{ p.numero }}</span>
                      </li>
                    }
                  </ul>
                }
              </section>
            } @else {
              <section aria-labelledby="quem-titulo">
                <div class="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h3 id="quem-titulo" class="titulo-bloco">
                    {{ passou() ? 'Quem foi' : 'Quem vai' }}
                  </h3>
                  <p class="text-[14px] text-abeto-2 tabular-nums">{{ vagas() }}</p>
                </div>
                @if (vao().length) {
                  <div class="mt-3 flex flex-wrap gap-2">
                    <button type="button" class="botao-pequeno" (click)="copiar('emails')">
                      {{ copiado() === 'emails' ? 'E-mails copiados' : 'Copiar os e-mails' }}
                    </button>
                    @if (comPedido().length) {
                      <button type="button" class="botao-pequeno" (click)="copiar('levar')">
                        {{ copiado() === 'levar' ? 'Copiado' : 'Copiar o que querem levar' }}
                      </button>
                    }
                  </div>
                  <p class="sr-only" role="status">{{ copiado() ? 'Copiado.' : '' }}</p>
                  @if (comPedido().length) {
                    <p class="ajuda mt-2">
                      {{
                        comPedido().length === 1
                          ? 'Uma pessoa contou'
                          : numero(comPedido().length) + ' pessoas contaram'
                      }}
                      o que quer{{ comPedido().length === 1 ? '' : 'em' }} levar. Mande só para quem
                      conduz o encontro: foi isso que a Loja prometeu.
                    </p>
                  }
                  <ul class="mt-3 grid gap-2">
                    @for (p of vao(); track p.numero) {
                      <li>
                        <a
                          class="pessoa"
                          routerLink="/administrador/loja"
                          [queryParams]="{ pedido: p.numero }"
                        >
                          <span class="nome">{{ p.nome }}</span>
                          <span class="contato">{{ contato(p) }}</span>
                          @if (p.levar; as l) {
                            <span class="levar">“{{ l }}”</span>
                          }
                        </a>
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="mt-2 text-[15px] text-abeto-2">
                    {{
                      passou() ? 'Ninguém tinha vaga neste encontro.' : 'Ninguém reservou ainda.'
                    }}
                  </p>
                }
              </section>
            }

            @if (!e.canceladaEm && sairam().length) {
              <details class="sairam">
                <summary>
                  Cancelaram ou não foram confirmados ({{ numero(sairam().length) }})
                </summary>
                <ul class="mt-2 grid gap-1.5">
                  @for (p of sairam(); track p.numero) {
                    <li class="text-[14.5px] text-abeto-2">{{ p.nome }} · pedido {{ p.numero }}</li>
                  }
                </ul>
              </details>
            }
          }
        </div>

        @if (podeDesfazer()) {
          <footer
            class="border-t border-linha px-5 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-7"
          >
            @switch (rodape()) {
              @case ('cancelar') {
                <form (submit)="cancelar($event, motivo.value)">
                  <label class="campo-rotulo" for="encontro-motivo"
                    >Por que este encontro não vai acontecer?</label
                  >
                  <textarea
                    #motivo
                    id="encontro-motivo"
                    class="campo area"
                    rows="2"
                    maxlength="300"
                    (input)="motivo.value.trim().length >= 5 && erroDoMotivo.set(null)"
                    [attr.aria-invalid]="!!erroDoMotivo()"
                    [attr.aria-describedby]="
                      erroDoMotivo() ? 'encontro-motivo-erro' : 'encontro-motivo-ajuda'
                    "
                  ></textarea>
                  @if (erroDoMotivo(); as m) {
                    <p id="encontro-motivo-erro" class="erro-campo">{{ m }}</p>
                  } @else {
                    <p id="encontro-motivo-ajuda" class="ajuda mt-1">
                      {{
                        comVaga() === 1
                          ? 'A pessoa com vaga recebe'
                          : 'As ' + numero(comVaga()) + ' pessoas com vaga recebem'
                      }}
                      este texto no sino e por e-mail, e os créditos voltam na hora. Não dá para
                      desfazer.
                    </p>
                  }
                  <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
                    <button type="button" class="botao-secundario" (click)="rodape.set(null)">
                      Voltar
                    </button>
                    <button
                      type="submit"
                      class="botao-perigo"
                      [attr.aria-busy]="fazendo() === 'cancelar'"
                      [disabled]="!!fazendo()"
                    >
                      {{
                        fazendo() === 'cancelar' ? 'Cancelando…' : 'Cancelar e devolver os créditos'
                      }}
                    </button>
                  </div>
                </form>
              }
              @case ('remover') {
                <p class="text-[15px]">
                  Ninguém tem vaga nesta data. Ela sai da Loja, e ninguém recebe aviso.
                </p>
                <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <button type="button" class="botao-secundario" (click)="rodape.set(null)">
                    Voltar
                  </button>
                  <button
                    type="button"
                    class="botao-perigo"
                    [attr.aria-busy]="fazendo() === 'remover'"
                    [disabled]="!!fazendo()"
                    (click)="remover()"
                  >
                    {{ fazendo() === 'remover' ? 'Removendo…' : 'Remover a data' }}
                  </button>
                </div>
              }
              @default {
                <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  @if (comVaga()) {
                    <p class="text-[14px] text-abeto-2">
                      Cancelar devolve os créditos e avisa
                      {{
                        comVaga() === 1
                          ? 'a pessoa com vaga'
                          : 'as ' + numero(comVaga()) + ' pessoas com vaga'
                      }}.
                    </p>
                    <button
                      type="button"
                      class="botao-pequeno texto-perigo shrink-0"
                      (click)="abrirRodape('cancelar')"
                    >
                      Cancelar o encontro
                    </button>
                  } @else {
                    <p class="text-[14px] text-abeto-2">
                      Ninguém reservou: dá para remover sem avisar ninguém.
                    </p>
                    <button
                      type="button"
                      class="botao-pequeno texto-perigo shrink-0"
                      (click)="abrirRodape('remover')"
                    >
                      Remover esta data
                    </button>
                  }
                </div>
              }
            }
          </footer>
        }
      </div>
    </dialog>

    <app-data-dialogo (salvou)="salvou($event.recado)" />
  `,
  styles: `
    .pessoa {
      position: relative;
      display: grid;
      gap: 2px;
      min-height: 48px;
      padding: 12px 40px 12px 16px;
      border-radius: 16px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      transition: box-shadow 160ms;
    }
    /* A seta diz que a linha abre o pedido. */
    .pessoa::after {
      content: '';
      position: absolute;
      top: 50%;
      right: 18px;
      width: 8px;
      height: 8px;
      border-top: 2px solid var(--color-abeto-3);
      border-right: 2px solid var(--color-abeto-3);
      transform: translateY(-50%) rotate(45deg);
    }
    .pessoa:hover {
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
    }
    .pessoa:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .nome {
      font-size: 15.5px;
      font-weight: 600;
    }
    .contato {
      color: var(--color-abeto-2);
      font-size: 13.5px;
      overflow-wrap: anywhere;
    }
    .levar {
      margin-top: 4px;
      font-size: 14.5px;
      line-height: 1.45;
    }
    .ver {
      margin-top: 4px;
      font-size: 14px;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .sairam summary {
      display: flex;
      min-height: 48px;
      align-items: center;
      color: var(--color-abeto-2);
      font-size: 14.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .sairam summary:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
      border-radius: 8px;
    }
  `,
})
export class EncontroDetalhe {
  private readonly api = inject(EncontrosApi);
  private readonly itens = inject(ItensApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly data = viewChild.required(DataDialogo);

  readonly opcao = input.required<number>();
  readonly fechou = output<void>();
  /** O encontro mudou (a agenda relê). */
  readonly mudou = output<void>();

  protected readonly numero = numero;
  protected readonly dados = signal<QuemVai | null>(null);
  protected readonly erroAoAbrir = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly fazendo = signal<string | null>(null);
  protected readonly rodape = signal<Rodape>(null);
  protected readonly erroDoMotivo = signal<string | null>(null);
  protected readonly copiado = signal<'emails' | 'levar' | null>(null);
  private readonly agora = signal(Date.now());

  private readonly encontro = computed(() => this.dados()?.encontro ?? null);
  protected readonly situacao = computed(() => {
    const e = this.encontro();
    return e ? situacaoDoEncontro(e, this.agora()) : null;
  });
  protected readonly passou = computed(() => {
    const e = this.encontro();
    return !!e && terminou(e, this.agora());
  });
  protected readonly comecou = computed(() => {
    const e = this.encontro();
    return !!e && Date.parse(e.inicio) <= this.agora();
  });
  protected readonly quando = computed(() => {
    const e = this.encontro();
    if (!e) return '';
    const inicio = new Date(e.inicio);
    return `${maiuscula(diaPorExtenso(inicio))}, ${faixa(inicio, new Date(e.fim))}`;
  });
  /** Quanto falta (nulo: cancelado, já passou ou é agora, que a situação já diz). */
  protected readonly falta = computed(() => {
    const e = this.encontro();
    if (!e || e.canceladaEm || this.comecou()) return null;
    return quantoFalta({ inicio: new Date(e.inicio), fim: new Date(e.fim) }, this.agora());
  });
  protected readonly vagas = computed(() => {
    const e = this.encontro();
    return e && !e.canceladaEm ? vagasDoEncontro(e) : '';
  });

  private readonly valendo = computed(() =>
    (this.dados()?.pessoas ?? []).filter(
      (p) => p.situacao === 'aberto' || p.situacao === 'concluido',
    ),
  );
  protected readonly vao = computed(() => this.valendo().filter((p) => !p.aguardaAprovacao));
  protected readonly esperando = computed(() => this.valendo().filter((p) => p.aguardaAprovacao));
  protected readonly sairam = computed(() =>
    (this.dados()?.pessoas ?? []).filter(
      (p) => p.situacao !== 'aberto' && p.situacao !== 'concluido',
    ),
  );
  protected readonly comPedido = computed(() => this.vao().filter((p) => p.levar));
  protected readonly comVaga = computed(() => this.valendo().length);
  protected readonly podeDesfazer = computed(() => {
    const e = this.encontro();
    return !!e && !e.canceladaEm && !this.passou();
  });

  constructor() {
    afterNextRender(() => {
      this.dialogo().nativeElement.showModal();
      void this.carregar();
    });
  }

  protected async carregar(): Promise<void> {
    this.erroAoAbrir.set(null);
    try {
      this.mostrar(await this.api.quemVai(this.opcao()));
    } catch (e) {
      this.erroAoAbrir.set(problemaDe(e).detail ?? 'Não deu para abrir o encontro.');
    }
  }

  private mostrar(d: QuemVai): void {
    this.agora.set(Date.now());
    this.dados.set(d);
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  /** O "close" da janela da data também passa por aqui: só o desta conta. */
  protected aoFechar(evento: Event): void {
    if (evento.target === this.dialogo().nativeElement) this.fechou.emit();
  }

  protected contato(p: Participante): string {
    return [p.email, `pedido ${p.numero}`].filter(Boolean).join(' · ');
  }

  protected abrirRodape(qual: Rodape): void {
    this.erroDoMotivo.set(null);
    this.rodape.set(qual);
    if (qual === 'cancelar') setTimeout(() => document.getElementById('encontro-motivo')?.focus());
  }

  /** O cadastro inteiro da data: a agenda traz só o que mostra. */
  private async cadastro(): Promise<{ item: ItemNoPainel; opcao: OpcaoNoPainel }> {
    const item = await this.itens.item(this.encontro()!.itemId);
    const opcao = item.opcoes.find((o) => o.id === this.opcao());
    if (!opcao) throw new Error('A data saiu do item.');
    return { item, opcao };
  }

  private async fazer(qual: string, acao: () => Promise<void>): Promise<void> {
    if (this.fazendo()) return;
    this.fazendo.set(qual);
    this.erro.set(null);
    this.aviso.set(null);
    try {
      await acao();
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para guardar agora. Tente de novo.');
    } finally {
      this.fazendo.set(null);
    }
  }

  protected mudar(campo?: AberturaDaData['campo']): void {
    void this.fazer('mudar', async () => this.data().abrir({ ...(await this.cadastro()), campo }));
  }

  protected async salvou(recado: string): Promise<void> {
    this.aviso.set(recado);
    this.mudou.emit();
    await this.carregar();
  }

  protected alternar(): void {
    void this.fazer('alternar', async () => {
      const { item, opcao } = await this.cadastro();
      const { rotulo, detalhe, inicio, vagas, linkDaSala, ativa } = opcao;
      await this.itens.salvarOpcao(item.id, opcao.id, {
        rotulo,
        detalhe,
        inicio,
        vagas,
        linkDaSala,
        ativa: !ativa,
      });
      await this.salvou(
        ativa
          ? 'Fechado para novos pedidos. Quem já tem vaga continua com ela.'
          : 'Os pedidos estão abertos de novo.',
      );
    });
  }

  protected async cancelar(evento: Event, texto: string): Promise<void> {
    evento.preventDefault();
    const motivo = texto.trim();
    if (motivo.length < 5) {
      this.erroDoMotivo.set('Escreva o motivo, com pelo menos 5 letras. Quem tem vaga vai ler.');
      document.getElementById('encontro-motivo')?.focus();
      return;
    }
    this.erroDoMotivo.set(null);
    const quantas = this.comVaga();
    await this.fazer('cancelar', async () => {
      this.mostrar(await this.api.cancelar(this.opcao(), motivo));
      this.rodape.set(null);
      this.aviso.set(
        `Encontro cancelado. Os créditos de ${pessoas(quantas)} voltaram, e ${quantas === 1 ? 'ela recebeu' : 'todas receberam'} o motivo.`,
      );
      this.mudou.emit();
    });
  }

  protected async remover(): Promise<void> {
    await this.fazer('remover', async () => {
      await this.itens.removerOpcao(this.encontro()!.itemId, this.opcao());
      this.mudou.emit();
      this.fechar();
    });
  }

  /** Os e-mails de quem vai, para convidar no Zoom; ou o que cada pessoa quer levar, para quem conduz. */
  protected async copiar(qual: 'emails' | 'levar'): Promise<void> {
    const texto =
      qual === 'emails'
        ? this.vao()
            .flatMap((p) => (p.email ? [p.email] : []))
            .join(', ')
        : this.comPedido()
            .map((p) => `${p.nome.split(' ')[0]}: ${p.levar}`)
            .join('\n\n');
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(qual);
      setTimeout(() => this.copiado.set(null), 2500);
    } catch {
      this.erro.set('O navegador não deixou copiar. Selecione o texto e copie à mão.');
    }
  }
}
