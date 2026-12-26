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
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import {
  AulaDaFila,
  chaveDaAula,
  chaveDoItem,
  ItemDaFila,
  nomeDaAula,
  PerguntasPorEmail,
  QuemResponde,
  SituacaoDaFila,
} from './dados-do-painel-da-comunidade';
import { ItemDaFilaVista } from './item-da-fila';
import { PainelDaComunidade } from './painel-da-comunidade';

interface AulaNaTela {
  chave: string;
  aula: AulaDaFila | null;
  itens: ItemDaFila[];
  perguntas: number;
}

/** "1 pergunta", "12 perguntas". */
function perguntas(n: number): string {
  return n === 1 ? '1 pergunta' : `${numero(n)} perguntas`;
}

/**
 * Perguntas das aulas no painel (GET /api/admin/comunidade/fila), em duas filas: as que esperam a equipe (feitas a ela,
 * passadas por um mentor ou de um conteúdo sem mentor com acesso) e as que esperam os mentores, que respondem na tela
 * deles. A resposta daqui sai sempre assinada pela equipe da plataforma. As perguntas vêm agrupadas pela aula; uma
 * resposta pode cobrir várias da mesma aula (cada pessoa recebe o aviso). Publicar tira as perguntas de "Sem resposta" (a
 * confirmação fica no lugar) e "Respondidas" mostra as dos últimos 90 dias. Cada pessoa da equipe escolhe se recebe por
 * e-mail as que esperam a equipe.
 */
@Component({
  selector: 'app-fila-do-mentor',
  imports: [Icone, ItemDaFilaVista, RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './comunidade.css', './fila.css'],
  host: { class: 'block' },
  template: `
    <!-- No computador, o resumo e o seletor ficam presos à esquerda enquanto a fila rola. -->
    <section class="colunas mt-6" aria-labelledby="fila-titulo">
      <div class="lateral">
        <div class="caixa">
          <h2 id="fila-titulo" class="display text-[30px] leading-tight font-bold sm:text-[34px]">
            Fila de perguntas
          </h2>
          <p class="mt-1 text-[16px] font-semibold" aria-live="polite">{{ resumo() }}</p>

          @if (quem() === 'equipe') {
            <p class="mt-4 text-[15px] leading-snug">
              A sua resposta sai assinada como Equipe da plataforma, e quem perguntou recebe o
              aviso.
            </p>
            <p class="ajuda mt-1.5">
              Chegam aqui as perguntas feitas à equipe, as que um mentor passou e as dos conteúdos
              sem mentor com acesso.
            </p>
          } @else {
            <p class="mt-4 text-[15px] leading-snug">
              Os mentores respondem no portal e no aplicativo, com o nome e a foto deles.
            </p>
            <p class="ajuda mt-1.5">
              Se precisar, responda você: a resposta sai assinada como Equipe da plataforma e a
              pergunta deixa a fila do mentor.
            </p>
            <a routerLink="/administrador/conteudos/mentores" class="botao-texto mt-1"
              >Ver o acesso dos mentores</a
            >
          }

          @if (quem() === 'equipe' && email(); as e) {
            <div class="por-email">
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  [checked]="e.ligado"
                  [disabled]="mudandoEmail()"
                  (change)="mudarEmail(caixa.checked)"
                  aria-describedby="por-email-ajuda"
                  #caixa
                />
                <span>Receber por e-mail as perguntas à equipe</span>
              </label>
              <p id="por-email-ajuda" class="ajuda" aria-live="polite">
                {{
                  erroDoEmail() ??
                    (e.ligado
                      ? 'A primeira chega na hora e as seguintes vêm juntas, a cada 3 horas.'
                      : e.alguemRecebe
                        ? 'Outra pessoa da equipe já recebe. Ligue se você também quiser.'
                        : 'Hoje ninguém da equipe recebe. Ligue para não perder nenhuma.')
                }}
              </p>
            </div>
          }
        </div>

        <div class="segmentado de-quem mt-6 lg:mt-4" role="group" aria-label="De quem é a vez">
          <button
            type="button"
            [attr.aria-pressed]="quem() === 'equipe'"
            (click)="escolherQuem('equipe')"
          >
            Da equipe
            @if (painel.contagens()?.perguntasAbertas; as n) {
              <span class="contagem">{{ numero(n) }}</span>
            }
          </button>
          <button
            type="button"
            [attr.aria-pressed]="quem() === 'mentores'"
            (click)="escolherQuem('mentores')"
          >
            Dos mentores
            @if (painel.contagens()?.perguntasDosMentores; as n) {
              <span class="contagem">{{ numero(n) }}</span>
            }
          </button>
        </div>

        <div class="segmentado de-quem mt-2" role="group" aria-label="Mostrar">
          <button
            type="button"
            [attr.aria-pressed]="situacao() === 'abertas'"
            (click)="escolher('abertas')"
          >
            Sem resposta
          </button>
          <button
            type="button"
            [attr.aria-pressed]="situacao() === 'respondidas'"
            (click)="escolher('respondidas')"
          >
            Respondidas
          </button>
        </div>
      </div>

      <div class="min-w-0">
        @if (carregando() && !itens().length) {
          <div class="grid place-items-center py-16" aria-busy="true">
            <span
              class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
              aria-hidden="true"
            ></span>
            <span class="sr-only">Carregando as perguntas…</span>
          </div>
        } @else if (erro(); as e) {
          <div class="caixa mt-5 lg:mt-0" role="alert">
            <p class="text-[16px] font-semibold">{{ e }}</p>
            <button type="button" class="botao-pequeno mt-3" (click)="ler()">Tentar de novo</button>
          </div>
        } @else {
          @if (!aulas().length) {
            @if (situacao() === 'abertas') {
              <div class="zerada mt-5 lg:mt-0">
                <app-icone class="mt-0.5" nome="ok" [tamanho]="22" />
                <div>
                  <p class="text-[16px] font-semibold">
                    {{
                      quem() === 'equipe'
                        ? 'Nenhuma pergunta espera a equipe.'
                        : 'Nenhuma pergunta espera os mentores.'
                    }}
                  </p>
                  <p class="mt-0.5 text-[14.5px]">As respostas já estão com quem perguntou.</p>
                </div>
              </div>
            } @else {
              <p class="caixa mt-5 text-center text-[15.5px] text-abeto-2 lg:mt-0">
                {{
                  quem() === 'equipe'
                    ? 'A equipe não respondeu nenhuma pergunta nos últimos 90 dias.'
                    : 'Os mentores não responderam nenhuma pergunta nos últimos 90 dias.'
                }}
              </p>
            }
          }

          @for (a of aulas(); track a.chave) {
            <section class="mt-8 lg:first:mt-0" [attr.aria-labelledby]="'aula-' + a.chave">
              <h3 [id]="'aula-' + a.chave" class="aula-titulo">
                {{ nomeDaAula(a.aula) }}
              </h3>
              <p class="ajuda mt-1">{{ resumoDaAula(a) }}</p>
              <div class="mt-3 grid gap-3">
                @if (publicadas().get(a.chave); as feito) {
                  <div class="feito focavel" tabindex="-1" [id]="'publicada-' + a.chave">
                    <p>
                      <app-icone class="mt-0.5" nome="ok" [tamanho]="20" />
                      <span>
                        <strong>Resposta publicada.</strong>
                        {{
                          feito.perguntas.length > 1
                            ? 'As ' + numero(feito.perguntas.length) + ' perguntas passaram'
                            : 'A pergunta passou'
                        }}
                        para Respondidas e quem perguntou recebe o aviso no sino.
                      </span>
                    </p>
                    <button type="button" class="botao-texto" (click)="escolher('respondidas')">
                      Ver nas respondidas
                    </button>
                  </div>
                }
                @for (i of a.itens; track chaveDoItem(i)) {
                  <app-item-da-fila
                    [item]="i"
                    (publicou)="publicou($event)"
                    (corrigiu)="corrigiu($event)"
                    (passou)="passou($event)"
                  />
                }
              </div>
            </section>
          }
        }
      </div>
    </section>
  `,
})
export class FilaDoMentor {
  protected readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly numero = numero;
  protected readonly chaveDoItem = chaveDoItem;

  protected readonly nomeDaAula = nomeDaAula;

  protected readonly quem = signal<QuemResponde>('equipe');
  protected readonly situacao = signal<SituacaoDaFila>('abertas');

  /** O seu e-mail das perguntas à equipe (nulo até chegar). */
  protected readonly email = signal<PerguntasPorEmail | null>(null);
  protected readonly mudandoEmail = signal(false);
  protected readonly erroDoEmail = signal<string | null>(null);
  protected readonly itens = signal<ItemDaFila[]>([]);
  protected readonly carregando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** As respostas publicadas agora, por aula: a confirmação fica no alto da aula até trocar de lista. */
  protected readonly publicadas = signal<ReadonlyMap<string, ItemDaFila>>(new Map());
  /** A leitura mais recente (uma resposta que chega atrasada, de outra lista, não vale). */
  private leitura = 0;

  /** As aulas na ordem em que vieram, com os itens de cada uma (nas respondidas, um por resposta). */
  protected readonly aulas = computed<AulaNaTela[]>(() => {
    const porAula = new Map<string, AulaNaTela>();
    for (const i of this.itens()) {
      const chave = chaveDaAula(i.aula);
      const grupo = porAula.get(chave) ?? { chave, aula: i.aula, itens: [], perguntas: 0 };
      porAula.set(chave, grupo);
      grupo.itens.push(i);
      grupo.perguntas += i.perguntas.length;
    }
    // A aula que acabou de ter tudo respondido continua na tela, com a confirmação.
    for (const [chave, feito] of this.publicadas()) {
      if (!porAula.has(chave)) {
        porAula.set(chave, { chave, aula: feito.aula, itens: [], perguntas: 0 });
      }
    }
    return [...porAula.values()];
  });

  /** O resumo do alto: quantas perguntas sem resposta (ou quantas respostas). */
  protected readonly resumo = computed(() => {
    const itens = this.itens();
    const total = itens.reduce((t, i) => t + i.perguntas.length, 0);
    if (this.situacao() === 'respondidas') {
      const respostas = itens.length === 1 ? '1 resposta' : `${numero(itens.length)} respostas`;
      return `${respostas} para ${perguntas(total)} nos últimos 90 dias`;
    }
    if (!total) return 'Nenhuma pergunta sem resposta';
    return `${perguntas(total)} sem resposta`;
  });

  constructor() {
    effect(() => {
      this.situacao();
      this.quem();
      untracked(() => void this.ler());
    });
    void this.lerEmail();
  }

  private async lerEmail(): Promise<void> {
    try {
      this.email.set(await this.painel.perguntasPorEmail());
    } catch {
      // Sem a preferência, o quadro não aparece; a fila continua.
    }
  }

  protected async mudarEmail(ligado: boolean): Promise<void> {
    const antes = this.email();
    this.mudandoEmail.set(true);
    this.erroDoEmail.set(null);
    this.email.set({ ligado, alguemRecebe: true });
    try {
      this.email.set(await this.painel.ligarPerguntasPorEmail(ligado));
    } catch (e) {
      this.email.set(antes ? { ...antes } : null);
      this.erroDoEmail.set(falhaDe(e, 'Não deu para mudar agora. Tente de novo.'));
    } finally {
      this.mudandoEmail.set(false);
    }
  }

  protected escolherQuem(q: QuemResponde): void {
    if (q === this.quem()) return;
    this.publicadas.set(new Map());
    this.itens.set([]);
    this.quem.set(q);
  }

  /** Passou a pergunta ao mentor: ela sai desta fila. */
  protected passou(id: string): void {
    this.itens.update((lista) =>
      lista
        .map((i) => ({ ...i, perguntas: i.perguntas.filter((p) => p.id !== id) }))
        .filter((i) => i.perguntas.length),
    );
    void this.ler();
    void this.painel.atualizarContagens();
  }

  protected resumoDaAula(a: AulaNaTela): string {
    if (this.situacao() === 'respondidas') {
      return `${perguntas(a.perguntas)} ${a.perguntas === 1 ? 'respondida' : 'respondidas'}`;
    }
    return a.perguntas
      ? `${perguntas(a.perguntas)} sem resposta`
      : 'Nada mais esperando resposta nesta aula';
  }

  protected escolher(s: SituacaoDaFila): void {
    if (s === this.situacao()) return;
    this.publicadas.set(new Map());
    this.itens.set([]);
    this.situacao.set(s);
  }

  /** Lê a lista (de novo, sem tirar da tela a que já está, depois de publicar). */
  protected async ler(): Promise<void> {
    const minha = ++this.leitura;
    const situacao = this.situacao();
    const quem = this.quem();
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const itens = await this.painel.fila(situacao, quem);
      if (minha !== this.leitura) return;
      this.itens.set(itens);
    } catch (e) {
      if (minha !== this.leitura) return;
      this.erro.set(
        falhaDe(e, 'Não deu para carregar a fila. Confira a internet e tente de novo.'),
      );
    } finally {
      if (minha === this.leitura) this.carregando.set(false);
    }
  }

  /** Publicou: a confirmação entra no alto da aula (e leva o foco); a fila e as contagens são lidas de novo. */
  protected publicou(item: ItemDaFila): void {
    const chave = chaveDaAula(item.aula);
    this.publicadas.update((m) => new Map(m).set(chave, item));
    const respondidas = new Set(item.perguntas.map((p) => p.id));
    this.itens.update((lista) =>
      lista
        .map((i) =>
          chaveDaAula(i.aula) === chave && !i.resposta
            ? { ...i, perguntas: i.perguntas.filter((p) => !respondidas.has(p.id)) }
            : i,
        )
        .filter((i) => i.perguntas.length),
    );
    afterNextRender(() => this.documento.getElementById(`publicada-${chave}`)?.focus(), {
      injector: this.injector,
    });
    void this.ler();
    void this.painel.atualizarContagens();
  }

  /** Corrigiu uma resposta: o item com o texto novo fica no lugar do antigo. */
  protected corrigiu(item: ItemDaFila): void {
    const id = item.resposta?.id;
    if (!id) return;
    this.itens.update((lista) => lista.map((i) => (i.resposta?.id === id ? item : i)));
  }
}
