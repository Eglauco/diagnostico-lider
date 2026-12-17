import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  inject,
  Injector,
  signal,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import {
  LIMITE_DA_PERGUNTA_DE_SEGUNDA,
  PerguntaDeSegunda,
  PerguntasDeSegunda,
} from './dados-do-painel-da-comunidade';
import { PainelDaComunidade } from './painel-da-comunidade';

/** Uma pergunta na lista da tela. A chave é local: fica a mesma ao reordenar e dá os ids dos campos. */
interface ItemDaLista {
  chave: string;
  id: string | null;
  texto: string;
  ativa: boolean;
}

let ultimaChave = 0;
const novaChave = (): string => `segunda-${++ultimaChave}`;

/** O que vai ao servidor, na ordem da lista (e o que conta para saber se algo mudou). */
function paraSalvar(lista: ItemDaLista[]): PerguntaDeSegunda[] {
  return lista.map((p) => ({ id: p.id, texto: p.texto.trim(), ativa: p.ativa }));
}

/** Os erros de cada pergunta num 422 ("perguntas[2].texto" é a 3ª da lista mandada). */
function errosDoServidor(erro: unknown, lista: ItemDaLista[]): Record<string, string> {
  if (!(erro instanceof HttpErrorResponse)) return {};
  const corpo = erro.error as { campos?: unknown } | null;
  const campos = corpo && typeof corpo === 'object' ? corpo.campos : null;
  if (!campos || typeof campos !== 'object') return {};
  const r: Record<string, string> = {};
  for (const [campo, mensagem] of Object.entries(campos as Record<string, unknown>)) {
    const i = /^perguntas\[(\d+)\]/.exec(campo)?.[1];
    const item = i === undefined ? undefined : lista[Number(i)];
    if (item && typeof mensagem === 'string' && mensagem && !r[item.chave]) {
      r[item.chave] = mensagem;
    }
  }
  return r;
}

/**
 * A "Pergunta de segunda" no painel (GET/PUT /api/admin/comunidade/perguntas-de-segunda): toda segunda às 8h, cada
 * comunidade ganha um post fixado no alto do mural com a pergunta da semana. As ativas se revezam pela semana do ano,
 * na ordem desta lista, e todas as comunidades recebem a mesma na mesma semana. A equipe adiciona, edita, desativa e
 * reordena (botões subir e descer); a lista inteira é salva de uma vez. A pergunta já publicada não muda.
 */
@Component({
  selector: 'app-perguntas-de-segunda',
  imports: [Icone],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './comunidade.css'],
  host: { class: 'block', '(window:beforeunload)': 'avisarAoSair($event)' },
  styles: `
    .item {
      padding: 14px 16px 12px;
      transition: background-color 160ms;
    }
    @media (min-width: 640px) {
      .item {
        padding: 18px 22px 14px;
      }
    }
    .item.inativa {
      background: var(--color-nevoa-2);
    }
    .item .area {
      min-height: 80px;
      field-sizing: content;
    }
    .tag-semana {
      background: var(--color-ascensao-suave);
      box-shadow: none;
      color: #135c3d;
    }
    .tag-fora {
      background: #fff;
    }
    .desta-semana {
      background: var(--color-abeto);
      box-shadow: none;
      color: #fff;
    }
    .desta-semana .rotulo {
      color: rgb(255 255 255 / 0.82);
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .desta-semana .nota {
      color: rgb(255 255 255 / 0.85);
      font-size: 14px;
      line-height: 1.45;
    }
    .regras {
      display: grid;
      gap: 8px;
      padding-left: 18px;
      list-style: disc;
      color: var(--color-abeto-2);
      font-size: 14px;
      line-height: 1.45;
    }

    /* Ativa: um interruptor de 48 px de alvo; o estado vai no aria-checked, o rótulo não muda. */
    .interruptor {
      display: inline-flex;
      min-height: 48px;
      align-items: center;
      gap: 10px;
      margin-left: -6px;
      padding: 0 12px 0 6px;
      border-radius: 999px;
      color: var(--color-abeto);
      font-size: 15px;
      font-weight: 600;
    }
    .interruptor:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .interruptor-trilho {
      position: relative;
      width: 44px;
      height: 26px;
      flex: none;
      border-radius: 999px;
      background: var(--color-abeto-3);
      transition: background-color 160ms;
    }
    .interruptor-trilho::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 2px rgb(15 43 38 / 0.3);
      transition: transform 160ms var(--ease-mola);
    }
    .interruptor[aria-checked='true'] .interruptor-trilho {
      background: var(--color-ascensao);
    }
    .interruptor[aria-checked='true'] .interruptor-trilho::after {
      transform: translateX(18px);
    }
    .tirar {
      display: inline-flex;
      min-height: 48px;
      align-items: center;
      gap: 6px;
      padding: 0 12px;
      border-radius: 999px;
      color: #a52b40;
      font-size: 14.5px;
      font-weight: 600;
    }
    .tirar:hover {
      background: #fdedef;
    }
    .tirar:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .adicionar {
      width: 100%;
    }
    @media (min-width: 640px) {
      .adicionar {
        width: auto;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .interruptor-trilho,
      .interruptor-trilho::after,
      .item {
        transition: none;
      }
    }
  `,
  template: `
    <!-- No computador, a explicação e a pergunta desta semana ficam presas à esquerda enquanto a lista rola. -->
    <div class="colunas mt-6">
      <div class="lateral">
        <h2 id="segunda-titulo" class="display text-[30px] leading-tight font-bold sm:text-[34px]">
          Pergunta de segunda
        </h2>
        <p class="mt-1 text-[16px] leading-snug text-abeto-2">
          Toda segunda, às 8h, cada comunidade ganha uma pergunta fixada no alto do mural, para os
          líderes contarem como está a semana.
        </p>

        @if (daSemana(); as p) {
          <div class="caixa desta-semana mt-4">
            <p class="rotulo">Desta semana</p>
            <p class="mt-2 text-[17px] leading-snug font-semibold">{{ p.texto }}</p>
            <p class="nota mt-2">
              Está no alto do mural das comunidades. Mudar o texto aqui não muda o que já foi
              publicado.
            </p>
          </div>
        }

        <div class="caixa mt-4">
          <h3 class="text-[16px] font-bold">Como funciona</h3>
          <ul class="regras mt-3">
            <li>As perguntas ativas se revezam, uma por semana, na ordem desta lista.</li>
            <li>Todas as comunidades recebem a mesma pergunta na mesma semana.</li>
            <li>Desativar tira a pergunta do rodízio sem apagar.</li>
            <li>Escreva uma pergunta só, que qualquer líder responda em poucas linhas.</li>
          </ul>
        </div>
      </div>

      <div class="min-w-0">
        <section class="mt-6 lg:mt-0" aria-labelledby="segunda-titulo">
          @if (carregando()) {
            <div class="grid place-items-center py-16" aria-busy="true">
              <span
                class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
                aria-hidden="true"
              ></span>
              <span class="sr-only">Carregando as perguntas…</span>
            </div>
          } @else if (erroAoLer(); as e) {
            <div class="caixa" role="alert">
              <p class="text-[16px] font-semibold">{{ e }}</p>
              <button type="button" class="botao-pequeno mt-3" (click)="ler()">
                Tentar de novo
              </button>
            </div>
          } @else {
            <p class="text-[15px] text-abeto-2">{{ resumo() }}</p>

            @if (lista().length) {
              <ol class="mt-3 grid gap-3">
                @for (p of lista(); track p.chave; let i = $index, ultima = $last) {
                  <li class="caixa item" [class.inativa]="!p.ativa">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <label class="text-[15px] font-bold" [for]="'texto-' + p.chave">
                          Pergunta {{ i + 1 }}
                        </label>
                        @if (p.id && p.id === destaSemana()) {
                          <span class="tag tag-semana">Desta semana</span>
                        }
                        @if (!p.id) {
                          <span class="tag">Nova</span>
                        }
                        @if (!p.ativa) {
                          <span class="tag tag-fora">Fora do rodízio</span>
                        }
                      </div>
                      <div class="-mr-2 flex shrink-0">
                        <button
                          type="button"
                          class="botao-icone"
                          [id]="'subir-' + p.chave"
                          [disabled]="i === 0"
                          [attr.aria-label]="'Subir a pergunta ' + (i + 1)"
                          (click)="mover(p.chave, -1)"
                        >
                          <app-icone nome="seta-cima" [tamanho]="22" />
                        </button>
                        <button
                          type="button"
                          class="botao-icone"
                          [id]="'descer-' + p.chave"
                          [disabled]="ultima"
                          [attr.aria-label]="'Descer a pergunta ' + (i + 1)"
                          (click)="mover(p.chave, 1)"
                        >
                          <app-icone nome="seta-baixo" [tamanho]="22" />
                        </button>
                      </div>
                    </div>

                    <textarea
                      #campo
                      class="area mt-2"
                      rows="2"
                      [id]="'texto-' + p.chave"
                      [attr.maxlength]="limite"
                      [value]="p.texto"
                      [attr.aria-invalid]="!!erros()[p.chave] || null"
                      [attr.aria-describedby]="
                        (erros()[p.chave] ? 'erro-' + p.chave + ' ' : '') + 'conta-' + p.chave
                      "
                      (input)="mudarTexto(p.chave, campo.value)"
                    ></textarea>
                    <div class="mt-1.5 flex items-start justify-between gap-3">
                      @if (erros()[p.chave]; as e) {
                        <p [id]="'erro-' + p.chave" class="erro-campo mt-0!">
                          <app-icone nome="alerta" [tamanho]="16" /> {{ e }}
                        </p>
                      } @else {
                        <span></span>
                      }
                      <span [id]="'conta-' + p.chave" class="ajuda shrink-0 tabular-nums"
                        >{{ p.texto.length }}/{{ limite }}</span
                      >
                    </div>

                    <div class="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        role="switch"
                        class="interruptor"
                        [attr.aria-checked]="p.ativa"
                        (click)="alternarAtiva(p.chave)"
                      >
                        <span class="interruptor-trilho" aria-hidden="true"></span>
                        <span
                          ><span class="sr-only">Pergunta {{ i + 1 }} </span>Ativa</span
                        >
                      </button>
                      @if (!p.id) {
                        <button type="button" class="tirar" (click)="tirar(p.chave)">
                          <app-icone nome="lixeira" [tamanho]="18" /> Tirar
                          <span class="sr-only">a pergunta {{ i + 1 }}</span>
                        </button>
                      }
                    </div>
                  </li>
                }
              </ol>
            } @else {
              <p class="caixa mt-3 text-center text-[15.5px] text-abeto-2">
                Nenhuma pergunta ainda. Sem pergunta ativa, a segunda passa sem ritual.
              </p>
            }

            <button
              id="segunda-adicionar"
              type="button"
              class="botao-pequeno adicionar mt-3"
              (click)="adicionar()"
            >
              <app-icone nome="mais" [tamanho]="18" /> Adicionar pergunta
            </button>

            @if (semAtiva()) {
              <p id="segunda-sem-ativa" class="erro-campo mt-4" role="alert" tabindex="-1">
                <app-icone nome="alerta" [tamanho]="16" /> Deixe ao menos uma pergunta ativa: sem
                ela, a segunda passa sem ritual.
              </p>
            }
            @if (falha(); as f) {
              <p class="erro-campo mt-4" role="alert">
                <app-icone nome="alerta" [tamanho]="16" /> {{ f }}
              </p>
            }
            @if (salvou()) {
              <div id="segunda-salvas" class="feito mt-4" tabindex="-1">
                <p>
                  <app-icone nome="ok" [tamanho]="18" /> Perguntas salvas. O rodízio segue esta
                  lista a partir da próxima segunda.
                </p>
              </div>
            }
            @if (sujo()) {
              <div class="barra-salvar" role="region" aria-label="Alterações não salvas">
                <span>As perguntas mudaram: falta salvar.</span>
                <span class="flex gap-1">
                  <button type="button" class="descartar" (click)="descartar()">Desfazer</button>
                  <button
                    type="button"
                    class="salvar"
                    [disabled]="salvando()"
                    [attr.aria-busy]="salvando() || null"
                    (click)="salvar()"
                  >
                    {{ salvando() ? 'Salvando…' : 'Salvar' }}
                  </button>
                </span>
              </div>
            }
          }
          <p class="sr-only" role="status">{{ anuncio() }}</p>
        </section>
      </div>
    </div>
  `,
})
export class PerguntasDeSegundaNoPainel {
  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly limite = LIMITE_DA_PERGUNTA_DE_SEGUNDA;

  protected readonly carregando = signal(true);
  protected readonly erroAoLer = signal<string | null>(null);
  /** A lista como está no servidor. */
  private readonly salva = signal<ItemDaLista[]>([]);
  /** A lista na tela (a cópia de trabalho). */
  protected readonly lista = signal<ItemDaLista[]>([]);
  /** O id da pergunta desta semana (nulo: ainda não há, ou o servidor não disse). */
  protected readonly destaSemana = signal<string | null>(null);
  /** Os erros de cada pergunta, pela chave (só depois de tentar salvar, ou os que o servidor mandou). */
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly semAtiva = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly salvou = signal(false);
  /** O que o leitor de tela anuncia (mover, tirar, salvar). */
  protected readonly anuncio = signal('');
  private readonly tentou = signal(false);

  protected readonly sujo = computed(
    () => JSON.stringify(paraSalvar(this.lista())) !== JSON.stringify(paraSalvar(this.salva())),
  );
  private readonly ativas = computed(() => this.lista().filter((p) => p.ativa).length);
  /** "16 perguntas, 15 ativas no rodízio". */
  protected readonly resumo = computed(() => {
    const total = this.lista().length;
    if (!total) return 'Nenhuma pergunta na lista.';
    const ativas = this.ativas();
    const perguntas = total === 1 ? '1 pergunta' : `${numero(total)} perguntas`;
    const noRodizio =
      ativas === 0
        ? 'nenhuma ativa'
        : ativas === total
          ? total === 1
            ? 'ativa no rodízio'
            : 'todas ativas no rodízio'
          : ativas === 1
            ? '1 ativa no rodízio'
            : `${numero(ativas)} ativas no rodízio`;
    return `${perguntas}, ${noRodizio}.`;
  });
  /** A pergunta desta semana, como está salva. */
  protected readonly daSemana = computed(() => {
    const id = this.destaSemana();
    return id ? (this.salva().find((p) => p.id === id) ?? null) : null;
  });

  private readonly problemas = computed(() => {
    const r: Record<string, string> = {};
    for (const p of this.lista()) {
      if (!p.texto.trim()) {
        r[p.chave] = p.id
          ? 'Escreva a pergunta. Para tirá-la do rodízio, desative.'
          : 'Escreva a pergunta ou toque em Tirar.';
      }
    }
    return r;
  });

  constructor() {
    void this.ler();
  }

  protected async ler(): Promise<void> {
    this.carregando.set(true);
    this.erroAoLer.set(null);
    try {
      this.aplicar(await this.painel.perguntasDeSegunda());
    } catch (e) {
      this.erroAoLer.set(
        falhaDe(e, 'Não deu para carregar as perguntas. Confira a internet e tente de novo.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  protected mudarTexto(chave: string, texto: string): void {
    this.lista.update((l) => l.map((p) => (p.chave === chave ? { ...p, texto } : p)));
    this.mudou();
  }

  protected alternarAtiva(chave: string): void {
    this.lista.update((l) => l.map((p) => (p.chave === chave ? { ...p, ativa: !p.ativa } : p)));
    this.mudou();
  }

  /** Troca a pergunta de lugar com a vizinha; o foco fica no mesmo botão (ou no outro, na ponta da lista). */
  protected mover(chave: string, passo: -1 | 1): void {
    const lista = [...this.lista()];
    const de = lista.findIndex((p) => p.chave === chave);
    const para = de + passo;
    if (de < 0 || para < 0 || para >= lista.length) return;
    [lista[de], lista[para]] = [lista[para], lista[de]];
    this.lista.set(lista);
    this.mudou();
    this.anuncio.set(`Pergunta movida para a posição ${para + 1} de ${lista.length}.`);
    const naPonta = passo < 0 ? para === 0 : para === lista.length - 1;
    const botao = passo < 0 !== naPonta ? 'subir' : 'descer';
    this.focar(`${botao}-${chave}`);
  }

  protected adicionar(): void {
    const chave = novaChave();
    this.lista.update((l) => [...l, { chave, id: null, texto: '', ativa: true }]);
    this.mudou();
    this.anuncio.set('Pergunta nova no fim da lista.');
    this.focar(`texto-${chave}`);
  }

  /** Tira uma pergunta nova (ainda não salva); as salvas só se desativam. */
  protected tirar(chave: string): void {
    const lista = this.lista();
    const i = lista.findIndex((p) => p.chave === chave);
    if (i < 0 || lista[i].id) return;
    const resto = lista.filter((p) => p.chave !== chave);
    this.lista.set(resto);
    this.erros.update((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== chave)));
    this.mudou();
    this.anuncio.set('Pergunta tirada da lista.');
    const vizinha = resto[i] ?? resto[i - 1];
    this.focar(vizinha ? `texto-${vizinha.chave}` : 'segunda-adicionar');
  }

  protected descartar(): void {
    this.lista.set(this.salva());
    this.erros.set({});
    this.semAtiva.set(false);
    this.falha.set(null);
    this.tentou.set(false);
    this.anuncio.set('Alterações desfeitas.');
  }

  protected async salvar(): Promise<void> {
    if (this.salvando()) return;
    this.tentou.set(true);
    this.falha.set(null);
    const problemas = this.problemas();
    this.erros.set(problemas);
    this.semAtiva.set(this.ativas() === 0);
    const primeira = this.lista().find((p) => problemas[p.chave]);
    if (primeira) {
      this.focar(`texto-${primeira.chave}`);
      return;
    }
    if (this.semAtiva()) {
      this.focar('segunda-sem-ativa');
      return;
    }
    this.salvando.set(true);
    const enviada = this.lista();
    try {
      this.aplicar(await this.painel.salvarPerguntasDeSegunda(paraSalvar(enviada)), enviada);
      this.tentou.set(false);
      this.salvou.set(true);
      this.anuncio.set('Perguntas salvas.');
      // A barra de salvar some: o foco vai para a confirmação.
      this.focar('segunda-salvas');
    } catch (e) {
      const doServidor = errosDoServidor(e, enviada);
      const primeiraDoServidor = enviada.find((p) => doServidor[p.chave]);
      if (primeiraDoServidor) {
        this.erros.set(doServidor);
        this.focar(`texto-${primeiraDoServidor.chave}`);
      } else {
        this.falha.set(falhaDe(e, 'Não deu para salvar as perguntas. Tente de novo.'));
      }
    } finally {
      this.salvando.set(false);
    }
  }

  /** Fechar a aba com algo por salvar pergunta antes. */
  protected avisarAoSair(evento: BeforeUnloadEvent): void {
    if (this.sujo()) evento.preventDefault();
  }

  /**
   * Põe no lugar a lista do servidor. Depois de salvar, as perguntas mantêm as chaves da lista mandada (a mesma ordem):
   * os campos não são recriados e o foco não se perde.
   */
  private aplicar(r: PerguntasDeSegunda, enviada?: ItemDaLista[]): void {
    const mesmaOrdem = enviada?.length === r.perguntas.length;
    const itens = r.perguntas.map((p, i) => ({
      chave: mesmaOrdem && enviada ? enviada[i].chave : novaChave(),
      id: p.id ?? null,
      texto: p.texto,
      ativa: p.ativa,
    }));
    this.salva.set(itens);
    this.lista.set(itens);
    this.destaSemana.set(r.destaSemana ?? null);
    this.erros.set({});
    this.semAtiva.set(false);
  }

  /** Qualquer mudança apaga o "salvas" e, depois de tentar salvar, refaz os erros. */
  private mudou(): void {
    this.salvou.set(false);
    this.falha.set(null);
    if (this.tentou()) {
      this.erros.set(this.problemas());
      this.semAtiva.set(this.ativas() === 0);
    }
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus(), {
      injector: this.injector,
    });
  }
}
