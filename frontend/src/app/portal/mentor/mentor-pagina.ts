import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  chaveDoItem,
  ItemDaFila,
  nomeDaAula,
  SituacaoDaFila,
} from '../../compartilhado/fila-de-perguntas';
import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { MotivoDaDenuncia, recadoDaDenuncia } from '../comunidade/motivos-da-denuncia';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { AvisosDoMentor } from './avisos-do-mentor';
import { ItemDoMentor } from './item-do-mentor';
import { ConteudoDoMentor, MentorDoPortal } from './mentor-do-portal';

/** O aviso levou a uma pergunta que saiu da lista (as mesmas frases do app). */
const A_PERGUNTA_SAIU =
  'A pergunta desse aviso não está mais aqui. Quem perguntou pode ter excluído, ou ela foi passada para a equipe.';
const A_RESPOSTA_SAIU = 'A resposta desse aviso não está mais aqui.';

/**
 * Perguntas das aulas (/portal-lider/mentor), só dos mentores: as dúvidas dos líderes nos conteúdos que ele ensina,
 * agrupadas por aula, com a que espera há mais tempo primeiro; e as respondidas nos últimos 90 dias. ?conteudo= filtra;
 * ?pergunta= e ?resposta= (os links dos avisos) levam até ela; ?avisos=1 (o do e-mail), até a escolha dos avisos.
 */
@Component({
  selector: 'app-mentor-pagina',
  imports: [RouterLink, Icone, ItemDoMentor, AvisosDoMentor],
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css'],
  template: `
    <header class="cabeca">
      <h1>Perguntas das aulas</h1>
      <p>
        As dúvidas dos líderes nos conteúdos que você ensina. Responda no seu tempo: a resposta fica
        na aula, com o seu nome e a sua foto.
      </p>
    </header>

    @if (!conta.mentor()) {
      <div class="vazio">
        <p class="j-titulo">Esta tela é dos mentores.</p>
        <p class="j-texto">
          Aqui eles respondem as perguntas das aulas. As suas perguntas ficam em
          <a routerLink="/portal-lider/minhas-perguntas">Minhas perguntas</a>.
        </p>
      </div>
    } @else {
      <div class="duas">
        <section class="lista" aria-label="Perguntas">
          <div class="filtros">
            <div class="abas" role="group" aria-label="Mostrar">
              <button
                type="button"
                [attr.aria-pressed]="situacao() === 'abertas'"
                (click)="escolher('abertas')"
              >
                Sem resposta
                @if (mentor.esperando(); as n) {
                  <span class="conta">{{ numero(n) }}</span>
                }
              </button>
              <button
                type="button"
                [attr.aria-pressed]="situacao() === 'respondidas'"
                (click)="escolher('respondidas')"
              >
                Respondidas
              </button>
            </div>
            @if (conteudos().length > 1) {
              <label class="filtro">
                <span class="sr-only">Conteúdo</span>
                <select #seletor (change)="filtrar(seletor.value)">
                  <option value="" [selected]="!conteudo()">Todos os meus conteúdos</option>
                  @for (c of conteudos(); track c.id) {
                    <option [value]="c.id" [selected]="conteudo() === c.id">
                      {{ c.nome }}{{ c.esperando ? ' (' + numero(c.esperando) + ')' : '' }}
                    </option>
                  }
                </select>
                <app-icone nome="triangulo" [tamanho]="14" />
              </label>
            }
          </div>

          @if (feito(); as f) {
            <p class="feito" role="status" tabindex="-1">
              <app-icone nome="ok" [tamanho]="20" /><span>{{ f }}</span>
            </p>
          }

          @if (sumiu(); as s) {
            <p class="feito neutro" role="status">
              <app-icone nome="info" [tamanho]="20" /><span>{{ s }}</span>
            </p>
          }

          @if (erro(); as e) {
            <div class="falha" role="alert">
              <p>{{ e }}</p>
              <button type="button" class="j-botao j-botao-verde" (click)="ler()">
                Tentar de novo
              </button>
            </div>
          } @else if (!pronta()) {
            <p class="sr-only" role="status">Carregando as perguntas</p>
            <div class="esqueleto" aria-hidden="true"></div>
            <div class="esqueleto" aria-hidden="true"></div>
          } @else {
            @for (i of itens(); track chave(i)) {
              <app-item-do-mentor
                [item]="i"
                [pedida]="pergunta() ?? null"
                [respostaPedida]="resposta() ?? null"
                (publicou)="publicou($event)"
                (corrigiu)="corrigiu($event)"
                (passou)="passou($event)"
                (denunciou)="denunciou($event)"
              />
            } @empty {
              <div class="vazio">
                @if (!conteudos().length) {
                  <p class="j-titulo">Você ainda não está em nenhum conteúdo publicado.</p>
                  <p class="j-texto">
                    Quando a equipe publicar um conteúdo seu, as perguntas das aulas chegam aqui.
                  </p>
                } @else if (situacao() === 'abertas') {
                  <p class="j-titulo">Nenhuma pergunta esperando você.</p>
                  <p class="j-texto">
                    Quando um líder perguntar numa aula sua, você recebe um aviso e a pergunta
                    aparece aqui.
                  </p>
                } @else {
                  <p class="j-titulo">Nenhuma resposta nos últimos 90 dias.</p>
                  <p class="j-texto">
                    As respostas que você publicar ficam aqui, para você corrigir.
                  </p>
                }
              </div>
            }
          }
        </section>

        <aside class="lado">
          <app-avisos-do-mentor />
        </aside>
      </div>
    }
  `,
  styles: `
    .duas {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
      padding: 0 var(--pl-margem);
    }
    .lista {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      gap: 16px;
      min-width: 0;
    }
    @media (min-width: 64rem) {
      .duas {
        grid-template-columns: minmax(0, 1fr) 340px;
        align-items: start;
        gap: 28px;
        max-width: calc(1180px + 2 * var(--pl-margem));
      }
      .lado {
        position: sticky;
        top: 96px;
      }
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .abas {
      display: flex;
      gap: 2px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
    }
    .abas button {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 48px;
      padding: 0 16px;
      border: 0;
      border-radius: 999px;
      background: none;
      color: var(--pl-texto-2);
      font: 600 15px/1.1 var(--pl-fonte);
      white-space: nowrap;
      cursor: pointer;
    }
    .abas button[aria-pressed='true'] {
      background: #fff;
      color: #0b0b0c;
    }
    .conta {
      min-width: 22px;
      padding: 4px 7px;
      border-radius: 999px;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
      font-size: 12.5px;
      font-weight: 800;
      line-height: 1;
      text-align: center;
    }
    .filtro {
      position: relative;
      flex: 1 1 220px;
      max-width: 420px;
    }
    .filtro select {
      appearance: none;
      width: 100%;
      height: 54px;
      padding: 0 40px 0 18px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      border-radius: 999px;
      background: var(--pl-superficie);
      color: #fff;
      color-scheme: dark;
      font: 500 16px/1.2 var(--pl-fonte);
      text-overflow: ellipsis;
      cursor: pointer;
    }
    .filtro app-icone {
      position: absolute;
      top: 20px;
      right: 18px;
      pointer-events: none;
    }
    .feito {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin: 0;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(47, 203, 107, 0.14);
      font-size: 15px;
      line-height: 1.45;
    }
    .feito app-icone {
      flex: none;
      color: var(--pl-destaque);
    }
    .feito.neutro {
      background: rgba(255, 255, 255, 0.08);
    }
    .feito.neutro app-icone {
      color: rgba(255, 255, 255, 0.74);
    }
    .vazio {
      padding: 28px 20px;
      border: 1px dashed rgba(255, 255, 255, 0.22);
      border-radius: 20px;
    }
    .cabeca + .vazio {
      margin: 0 var(--pl-margem);
    }
    .vazio .j-titulo {
      margin: 0;
    }
    .vazio a {
      color: #fff;
      text-underline-offset: 4px;
    }
    .lista .falha,
    .lista .esqueleto {
      margin-inline: 0;
    }
    .feito:focus {
      outline: none;
    }
    .abas button:focus-visible,
    .feito:focus-visible,
    select:focus-visible,
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class MentorPagina {
  readonly conteudo = input<string | undefined>();
  readonly pergunta = input<string | undefined>();
  readonly resposta = input<string | undefined>();
  readonly avisos = input<string | undefined>();

  protected readonly conta = inject(ContaPortal);
  protected readonly mentor = inject(MentorDoPortal);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly doLado = viewChild(AvisosDoMentor);
  private readonly naTela = viewChildren(ItemDoMentor);

  protected readonly numero = numero;
  protected readonly chave = chaveDoItem;

  protected readonly situacao = signal<SituacaoDaFila>('abertas');
  protected readonly itens = signal<ItemDaFila[]>([]);
  protected readonly conteudos = signal<ConteudoDoMentor[]>([]);
  protected readonly pronta = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** O que acabou de acontecer (publicou, passou, denunciou), no alto da lista. */
  protected readonly feito = signal<string | null>(null);
  /** O aviso levou a uma pergunta (ou resposta) que saiu da lista: o que pode ter acontecido. */
  protected readonly sumiu = signal<string | null>(null);
  private leitura = 0;
  private readonly pedido = computed(() => this.resposta() ?? this.pergunta() ?? null);

  constructor() {
    // O link de uma resposta abre as respondidas; o de uma pergunta, as sem resposta.
    effect(() => {
      const resposta = this.resposta();
      const pergunta = this.pergunta();
      if (resposta) this.situacao.set('respondidas');
      else if (pergunta) this.situacao.set('abertas');
    });
    effect(() => {
      this.situacao();
      this.conteudo();
      this.pedido();
      if (this.conta.mentor()) untracked(() => void this.ler());
    });
    effect(() => {
      if (this.avisos() && this.doLado())
        untracked(() => this.depois(() => this.doLado()?.mostrar()));
    });
  }

  protected async ler(): Promise<void> {
    const vez = ++this.leitura;
    const pedido = this.pedido();
    this.erro.set(null);
    this.pronta.set(false);
    try {
      let situacao = this.situacao();
      let r = await this.mentor.fila(situacao, this.conteudo() ?? null);
      // A pergunta do aviso já foi respondida (por outro mentor ou por você em outro aparelho): mostra a resposta.
      const pergunta = this.pergunta();
      if (pergunta && situacao === 'abertas' && !this.tem(r.itens, pergunta)) {
        const outras = await this.mentor.fila('respondidas', null);
        if (this.tem(outras.itens, pergunta)) {
          situacao = 'respondidas';
          r = outras;
        }
      }
      if (vez !== this.leitura) return;
      this.sumiu.set(
        !pedido || this.tem(r.itens, pedido)
          ? null
          : this.resposta()
            ? A_RESPOSTA_SAIU
            : A_PERGUNTA_SAIU,
      );
      this.situacao.set(situacao);
      this.itens.set(r.itens);
      this.conteudos.set(r.conteudos);
      this.pronta.set(true);
      if (pedido && !this.avisos()) {
        this.depois(() =>
          this.naTela()
            .find((i) => this.tem([i.item()], pedido))
            ?.mostrar(),
        );
      }
    } catch (e) {
      if (vez === this.leitura)
        this.erro.set(
          falhaDe(e, 'Não deu para abrir as perguntas. Confira a internet e tente de novo.'),
        );
    }
  }

  protected escolher(s: SituacaoDaFila): void {
    if (s === this.situacao()) return;
    this.feito.set(null);
    this.sumiu.set(null);
    this.situacao.set(s);
    if (this.pedido()) this.irPara({ conteudo: this.conteudo() ?? null });
  }

  protected filtrar(conteudo: string): void {
    this.feito.set(null);
    this.irPara({ conteudo: conteudo || null });
  }

  /** Publicou: o item sai (ou fica com as perguntas que a resposta não cobriu) e a confirmação aparece no alto. */
  protected publicou(novo: ItemDaFila): void {
    const cobertas = new Set(novo.perguntas.map((p) => p.id));
    this.tirar(cobertas);
    this.feito.set(
      `Resposta publicada em ${nomeDaAula(novo.aula)}. ${cobertas.size === 1 ? 'Quem perguntou recebe' : 'Quem perguntou e quem tem a mesma dúvida recebem'} o aviso.`,
    );
    this.aoAlto();
  }

  protected passou(id: string): void {
    this.tirar(new Set([id]));
    this.feito.set(
      'Pergunta passada para a equipe da plataforma. A resposta dela chega a quem perguntou.',
    );
    this.aoAlto();
  }

  protected denunciou({ id, motivo }: { id: string; motivo: MotivoDaDenuncia }): void {
    this.tirar(new Set([id]));
    this.feito.set(recadoDaDenuncia('pergunta', motivo));
    this.aoAlto();
  }

  protected corrigiu(novo: ItemDaFila): void {
    this.itens.update((l) => l.map((i) => (i.resposta?.id === novo.resposta?.id ? novo : i)));
  }

  private tirar(ids: ReadonlySet<string>): void {
    this.itens.update((l) =>
      l
        .map((i) => ({ ...i, perguntas: i.perguntas.filter((p) => !ids.has(p.id)) }))
        .filter((i) => i.perguntas.length),
    );
    if (this.situacao() === 'abertas') {
      this.mentor.esperando.update((n) => Math.max(0, n - ids.size));
    }
    void this.mentor.contar();
  }

  private tem(itens: readonly ItemDaFila[], id: string): boolean {
    return itens.some((i) => i.resposta?.id === id || i.perguntas.some((p) => p.id === id));
  }

  private irPara(queryParams: { conteudo: string | null }): void {
    void this.router.navigate(['/portal-lider/mentor'], {
      queryParams,
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  /** A confirmação à vista e com o foco: o item em que a pessoa estava saiu da tela. */
  private aoAlto(): void {
    this.depois(() => {
      const aviso = document.querySelector<HTMLElement>('.feito');
      aviso?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      aviso?.focus({ preventScroll: true });
    });
  }

  private depois(f: () => void): void {
    afterNextRender(f, { injector: this.injector });
  }
}
