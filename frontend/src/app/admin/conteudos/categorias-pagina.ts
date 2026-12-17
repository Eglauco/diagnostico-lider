import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  resource,
  signal,
  viewChild,
} from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { ConteudosAbas } from './conteudos-abas';
import { CategoriaResumo, ConteudosApi, DadosDaCategoria } from './conteudos-api';

/** Quanto esperar depois do último toque nas setas para guardar a ordem (vários toques, um envio). */
const ESPERA_DA_ORDEM = 400;

const VAZIA: DadosDaCategoria = { nome: '', plural: '', descricao: '', pontos: 100, noMenu: true };

/** As palavras depois das quais o nome não muda no singular ("Encontros com líderes" → "Encontro com líderes"). */
const LIGACOES = new Set([
  'de',
  'do',
  'da',
  'dos',
  'das',
  'com',
  'para',
  'em',
  'no',
  'na',
  'nos',
  'nas',
  'ao',
  'aos',
  'à',
  'às',
  'por',
  'sobre',
  'entre',
  'sem',
]);

/**
 * A sugestão do nome de um conteúdo a partir do plural ("Workshops" → "Workshop", "Conteúdos rápidos" →
 * "Conteúdo rápido", "Formações" → "Formação"). É só o ponto de partida: o campo continua editável.
 */
export function singularDe(plural: string): string {
  const palavras = plural.trim().replace(/\s+/g, ' ').split(' ');
  const fim = palavras.findIndex((p) => LIGACOES.has(p.toLowerCase()));
  return palavras.map((p, i) => (fim === -1 || i < fim ? singularDaPalavra(p) : p)).join(' ');
}

function singularDaPalavra(p: string): string {
  if (p.length <= 3 || !/s$/i.test(p)) return p;
  const regras: [RegExp, string][] = [
    [/ões$/i, 'ão'],
    [/ães$/i, 'ão'],
    [/ais$/i, 'al'],
    [/éis$/i, 'el'],
    [/óis$/i, 'ol'],
    [/zes$/i, 'z'],
    [/ns$/i, 'm'],
    [/s$/i, ''],
  ];
  const regra = regras.find(([de]) => de.test(p));
  return regra ? p.replace(regra[0], regra[1]) : p;
}

/**
 * As categorias dos conteúdos: o nome (o plural, no menu, na página e na fileira da home; o de um conteúdo,
 * na capa), a descrição do topo da página, os pontos das conquistas e se entra no menu. A ordem desta
 * lista é a do menu e das páginas do portal. Só dá para apagar a categoria sem conteúdos.
 */
@Component({
  selector: 'app-categorias-pagina',
  imports: [ConteudosAbas],
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    /* min-width: 0 para o texto cortar antes das setas no celular. */
    .linha {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 8px;
      padding: 8px 8px 8px 10px;
      border-radius: 22px;
      background: #fff;
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
    }
    .abrir {
      display: flex;
      flex: 1;
      min-width: 0;
      align-items: center;
      gap: 12px;
      min-height: 72px;
      padding: 4px;
      border-radius: 16px;
      text-align: left;
    }
    .abrir:hover .nome {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .abrir:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .posicao {
      width: 22px;
      flex: none;
      color: var(--color-abeto-2);
      font-family: var(--font-display);
      font-size: 18px;
      font-weight: 700;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .selo {
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--color-nevoa);
      color: var(--color-abeto-2);
      font-size: 12px;
      font-weight: 600;
    }
    .selo-ligado {
      background: #e2f2ea;
      color: #17714a;
    }
    .pontos {
      width: 8.5rem;
    }
    .marcar {
      display: flex;
      min-height: 48px;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 16px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      cursor: pointer;
    }
    .marcar:has(:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .rodape {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .rodape .botao-secundario {
      margin-left: auto;
    }
    @media (max-width: 639.98px) {
      .posicao {
        display: none;
      }
      .rodape > button {
        min-height: 52px;
        padding-inline: 14px;
      }
      .rodape .botao-secundario,
      .rodape .botao-primario {
        min-width: 0;
        flex: 1 1 0;
      }
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-conteudos-abas atual="categorias" />
      <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p class="rotulo text-brasa-escura">Portal do Líder</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Categorias</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            Os grupos dos conteúdos. Cada categoria tem a sua página no portal e entra no menu na
            ordem desta lista: use as setas para mudar. Todo conteúdo pode ter módulos, aulas e
            avaliação, seja qual for a categoria.
          </p>
        </div>
        <button type="button" class="botao-primario w-full sm:w-auto" (click)="abrir(null)">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" stroke-linecap="round" />
          </svg>
          Nova categoria
        </button>
      </div>

      @if (categorias.hasValue()) {
        <!-- Uma coluna só: subir e descer mexem na ordem de cima para baixo, como o líder vê. -->
        <ol class="mt-8 grid max-w-3xl gap-3">
          @for (
            c of categorias.value();
            track c.id;
            let i = $index, primeiro = $first, ultimo = $last
          ) {
            <li class="linha">
              <button type="button" class="abrir" (click)="abrir(c)">
                <span class="posicao" aria-hidden="true">{{ i + 1 }}</span>
                <span class="min-w-0 flex-1">
                  <span class="nome block text-[17px] leading-snug font-semibold">{{
                    c.plural
                  }}</span>
                  <span class="block text-[13.5px] leading-snug text-abeto-2"
                    >{{ quantos(c) }} ·
                    <span class="whitespace-nowrap">{{ pontos(c.pontos) }} ao concluir</span></span
                  >
                  <span class="mt-1.5 flex flex-wrap gap-1.5">
                    <span class="selo" [class.selo-ligado]="c.noMenu">{{
                      c.noMenu ? 'No menu' : 'Fora do menu'
                    }}</span>
                    @if (c.naHome) {
                      <span class="selo">Fileira na home</span>
                    }
                  </span>
                  <span class="sr-only">, {{ i + 1 }}ª na ordem do portal. Editar.</span>
                </span>
              </button>
              <span class="flex flex-none gap-1">
                <button
                  type="button"
                  class="botao-icone"
                  [attr.data-categoria]="c.id"
                  data-acao="subir"
                  [disabled]="primeiro"
                  (click)="mover(i, -1)"
                  [attr.aria-label]="'Subir ' + c.plural"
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
                    <path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </button>
                <button
                  type="button"
                  class="botao-icone"
                  [attr.data-categoria]="c.id"
                  data-acao="descer"
                  [disabled]="ultimo"
                  (click)="mover(i, 1)"
                  [attr.aria-label]="'Descer ' + c.plural"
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
                    <path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </button>
              </span>
            </li>
          } @empty {
            <li class="bloco text-[15px] text-abeto-2">
              Nenhuma categoria ainda. Crie a primeira em “Nova categoria”: todo conteúdo fica em
              uma.
            </li>
          }
        </ol>
        @if (erroDaOrdem(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
      } @else if (categorias.error()) {
        <div class="bloco mt-8" role="alert">
          <p class="font-semibold">Não deu para carregar as categorias.</p>
          <button type="button" class="botao-pequeno mt-3" (click)="categorias.reload()">
            Tentar de novo
          </button>
        </div>
      } @else {
        <div class="mt-10 grid place-items-center py-16" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando as categorias…</span>
        </div>
      }
      <p class="sr-only" aria-live="polite">{{ aviso() }}</p>
    </main>

    <dialog #dialogo class="dialogo" aria-labelledby="titulo-categoria">
      <form class="dialogo-corpo" (submit)="$event.preventDefault(); salvar()" novalidate>
        <h2 id="titulo-categoria" class="display text-[26px] leading-tight font-bold">
          {{ editando() ? 'Editar categoria' : 'Nova categoria' }}
        </h2>

        <label for="plural-categoria" class="campo-rotulo mt-5">Nome da categoria</label>
        <input
          #campoPlural
          id="plural-categoria"
          class="campo"
          maxlength="40"
          autocomplete="off"
          autocapitalize="sentences"
          enterkeyhint="next"
          placeholder="Ex.: Workshops"
          [value]="dados().plural"
          (input)="mudarPlural(campoPlural.value)"
          [attr.aria-invalid]="erros()['plural'] ? 'true' : null"
          [attr.aria-describedby]="
            erros()['plural']
              ? 'plural-categoria-erro plural-categoria-ajuda'
              : 'plural-categoria-ajuda'
          "
        />
        @if (erros()['plural']; as e) {
          <p id="plural-categoria-erro" class="erro-campo" role="alert">{{ e }}</p>
        }
        <p id="plural-categoria-ajuda" class="ajuda mt-1.5">
          No menu do portal, na página da categoria e na fileira da home.
        </p>

        <label for="nome-categoria" class="campo-rotulo mt-5">Como se chama um conteúdo dela</label>
        <input
          #campoNome
          id="nome-categoria"
          class="campo"
          maxlength="40"
          autocomplete="off"
          autocapitalize="sentences"
          enterkeyhint="next"
          placeholder="Ex.: Workshop"
          [value]="dados().nome"
          (input)="mudarNome(campoNome.value)"
          [attr.aria-invalid]="erros()['nome'] ? 'true' : null"
          [attr.aria-describedby]="
            erros()['nome'] ? 'nome-categoria-erro nome-categoria-ajuda' : 'nome-categoria-ajuda'
          "
        />
        @if (erros()['nome']; as e) {
          <p id="nome-categoria-erro" class="erro-campo" role="alert">{{ e }}</p>
        }
        <p id="nome-categoria-ajuda" class="ajuda mt-1.5">
          Na capa e nos detalhes de cada conteúdo: “{{ dados().nome.trim() || 'Workshop' }} · 3
          módulos”.
        </p>

        <label for="descricao-categoria" class="campo-rotulo mt-5"
          >Descrição <span class="font-normal text-abeto-2">(opcional)</span></label
        >
        <textarea
          #campoDescricao
          id="descricao-categoria"
          class="area"
          rows="3"
          maxlength="240"
          autocapitalize="sentences"
          placeholder="Ex.: Encontros práticos, com exercícios para fazer com o time."
          [value]="dados().descricao"
          (input)="alterar({ descricao: campoDescricao.value })"
          aria-describedby="descricao-categoria-ajuda"
        ></textarea>
        <p id="descricao-categoria-ajuda" class="ajuda mt-1.5">
          No topo da página da categoria no portal.
        </p>

        <label for="pontos-categoria" class="campo-rotulo mt-5"
          >Pontos ao concluir um conteúdo</label
        >
        <input
          #campoPontos
          id="pontos-categoria"
          class="campo pontos"
          inputmode="numeric"
          pattern="[0-9]*"
          maxlength="4"
          autocomplete="off"
          enterkeyhint="done"
          [value]="pontosDigitados()"
          (input)="mudarPontos(campoPontos.value)"
          [attr.aria-invalid]="erros()['pontos'] ? 'true' : null"
          [attr.aria-describedby]="
            erros()['pontos']
              ? 'pontos-categoria-erro pontos-categoria-ajuda'
              : 'pontos-categoria-ajuda'
          "
        />
        @if (erros()['pontos']; as e) {
          <p id="pontos-categoria-erro" class="erro-campo" role="alert">{{ e }}</p>
        }
        <p id="pontos-categoria-ajuda" class="ajuda mt-1.5">
          Nas conquistas do líder, de 0 a 1.000. Para comparar: cada minuto assistido vale 1 ponto.
        </p>

        <label class="marcar mt-5">
          <input
            type="checkbox"
            class="mt-0.5 size-5 flex-none accent-[var(--color-abeto)]"
            [checked]="dados().noMenu"
            (change)="alterar({ noMenu: $any($event.target).checked })"
          />
          <span>
            <span class="block text-[15px] font-semibold">Mostrar no menu do portal</span>
            <span class="ajuda block"
              >Entra no menu quando tiver conteúdo publicado ou em breve. Fora do menu, a página
              continua no ar.</span
            >
          </span>
        </label>

        @if (editando(); as c) {
          <p class="ajuda mt-4">Endereço da página no portal: /portal-lider/{{ c.slug }}</p>
        }

        @if (erro(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="rodape mt-6">
          @if (editando(); as c) {
            @if (c.conteudos > 0) {
              <p class="ajuda mb-1 basis-full">
                Para apagar, mude
                {{
                  c.conteudos === 1
                    ? 'o conteúdo desta categoria'
                    : 'os ' + numero(c.conteudos) + ' conteúdos desta categoria'
                }}
                para outra.
              </p>
            }
            <button
              type="button"
              class="botao-pequeno perigo"
              [disabled]="salvando() || c.conteudos > 0"
              (click)="apagar(c)"
            >
              Apagar
            </button>
          }
          <button type="button" class="botao-secundario" (click)="dialogo.close()">Fechar</button>
          <button type="submit" class="botao-primario" [disabled]="salvando()">
            {{ salvando() ? 'Salvando…' : editando() ? 'Salvar' : 'Criar categoria' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class CategoriasPagina {
  private readonly api = inject(ConteudosApi);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly campoPlural = viewChild.required<ElementRef<HTMLInputElement>>('campoPlural');
  private readonly campoNome = viewChild.required<ElementRef<HTMLInputElement>>('campoNome');
  private readonly campoPontos = viewChild.required<ElementRef<HTMLInputElement>>('campoPontos');

  protected readonly numero = numero;
  protected readonly categorias = resource({ loader: () => this.api.categorias() });
  protected readonly editando = signal<CategoriaResumo | null>(null);
  protected readonly dados = signal<DadosDaCategoria>(VAZIA);
  /** Os pontos como estão no campo (vazio enquanto a pessoa apaga para digitar outro). */
  protected readonly pontosDigitados = signal('100');
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** Os erros de cada campo (nome, plural, pontos): ficam embaixo dele, não no fim da janela. */
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly erroDaOrdem = signal<string | null>(null);
  /** O que o leitor de tela ouve depois de criar, salvar, apagar ou mexer na ordem. */
  protected readonly aviso = signal('');
  /** Na categoria nova, o nome de um conteúdo acompanha o plural até a pessoa mexer nele. */
  private readonly nomeTocado = signal(false);

  /** A ordem ainda não enviada, e o envio em andamento (um de cada vez, para a última valer). */
  private relogioDaOrdem: ReturnType<typeof setTimeout> | null = null;
  private fila: Promise<unknown> = Promise.resolve();

  constructor() {
    // Saiu da página logo depois de mexer nas setas: a ordem vai mesmo assim.
    inject(DestroyRef).onDestroy(() => {
      if (this.relogioDaOrdem) {
        clearTimeout(this.relogioDaOrdem);
        this.guardarOrdem();
      }
    });
  }

  protected quantos(c: CategoriaResumo): string {
    if (c.conteudos === 0) return 'Nenhum conteúdo ainda';
    const conteudos = c.conteudos === 1 ? '1 conteúdo' : `${numero(c.conteudos)} conteúdos`;
    if (c.publicados === c.conteudos) return conteudos;
    return c.publicados === 0
      ? `${conteudos}, nenhum publicado`
      : `${conteudos}, ${numero(c.publicados)} ${c.publicados === 1 ? 'publicado' : 'publicados'}`;
  }

  protected pontos(n: number): string {
    return n === 1 ? '1 ponto' : `${numero(n)} pontos`;
  }

  protected abrir(c: CategoriaResumo | null): void {
    this.editando.set(c);
    this.dados.set(
      c
        ? {
            nome: c.nome,
            plural: c.plural,
            descricao: c.descricao,
            pontos: c.pontos,
            noMenu: c.noMenu,
          }
        : VAZIA,
    );
    this.pontosDigitados.set(String(c?.pontos ?? VAZIA.pontos));
    this.nomeTocado.set(!!c);
    this.erro.set(null);
    this.erros.set({});
    this.dialogo().nativeElement.showModal();
  }

  protected alterar(parte: Partial<DadosDaCategoria>): void {
    this.dados.update((d) => ({ ...d, ...parte }));
  }

  protected mudarPlural(valor: string): void {
    this.alterar(
      this.nomeTocado() ? { plural: valor } : { plural: valor, nome: singularDe(valor) },
    );
    this.limparErro('plural');
    if (!this.nomeTocado()) this.limparErro('nome');
  }

  protected mudarNome(valor: string): void {
    this.nomeTocado.set(true);
    this.alterar({ nome: valor });
    this.limparErro('nome');
  }

  protected mudarPontos(valor: string): void {
    const digitos = valor.replace(/\D/g, '').slice(0, 4);
    if (digitos !== valor) this.campoPontos().nativeElement.value = digitos;
    this.pontosDigitados.set(digitos);
    this.limparErro('pontos');
  }

  protected async salvar(): Promise<void> {
    const plural = this.dados().plural.trim().replace(/\s+/g, ' ');
    const nome = this.dados().nome.trim().replace(/\s+/g, ' ');
    const pontos = this.pontosDigitados() === '' ? NaN : Number(this.pontosDigitados());
    const erros: Record<string, string> = {};
    if (!plural) erros['plural'] = 'Escreva o nome da categoria.';
    if (!nome) erros['nome'] = 'Escreva como se chama um conteúdo dela.';
    if (!Number.isInteger(pontos) || pontos < 0 || pontos > 1000)
      erros['pontos'] = 'Use de 0 a 1.000 pontos.';
    if (Object.keys(erros).length) {
      this.mostrarErros(erros);
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.erros.set({});
    try {
      const c = this.editando();
      const dados: DadosDaCategoria = {
        ...this.dados(),
        plural,
        nome,
        descricao: this.dados().descricao.trim(),
        pontos,
      };
      const salva = c
        ? await this.api.salvarCategoria(c.id, dados)
        : await this.api.criarCategoria(dados);
      this.categorias.reload();
      this.dialogo().nativeElement.close();
      this.aviso.set(c ? `Categoria ${salva.plural} salva.` : `Categoria ${salva.plural} criada.`);
    } catch (e) {
      const p = problemaDe(e);
      const campos = p.campos ?? {};
      const doCampo = Object.fromEntries(
        Object.entries(campos).filter(([k]) => k === 'nome' || k === 'plural' || k === 'pontos'),
      );
      if (Object.keys(doCampo).length) this.mostrarErros(doCampo);
      else
        this.erro.set(
          Object.values(campos)[0] ?? p.detail ?? 'Não deu para salvar. Tente de novo.',
        );
    } finally {
      this.salvando.set(false);
    }
  }

  protected async apagar(c: CategoriaResumo): Promise<void> {
    if (
      !confirm(`Apagar a categoria ${c.plural}?${c.naHome ? ' A fileira dela sai da home.' : ''}`)
    )
      return;
    this.salvando.set(true);
    this.erro.set(null);
    try {
      await this.api.apagarCategoria(c.id);
      this.dialogo().nativeElement.close();
      this.categorias.reload();
      this.aviso.set(`Categoria ${c.plural} apagada.`);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para apagar. Tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }

  private limparErro(campo: string): void {
    if (this.erros()[campo]) this.erros.update(({ [campo]: _, ...resto }) => resto);
  }

  /** Mostra os erros embaixo dos campos e leva o foco ao primeiro, na ordem da janela. */
  private mostrarErros(erros: Record<string, string>): void {
    this.erros.set(erros);
    const primeiro = erros['plural']
      ? this.campoPlural()
      : erros['nome']
        ? this.campoNome()
        : this.campoPontos();
    primeiro.nativeElement.focus();
  }

  // ---------------------------------------------------------------- a ordem

  /**
   * Troca a categoria de lugar na hora (a lista não espera o servidor) e guarda a ordem um pouco
   * depois do último toque. O foco segue com a categoria: no mesmo botão ou, na ponta, no outro.
   */
  protected mover(i: number, passo: number): void {
    if (!this.categorias.hasValue()) return;
    const lista = this.categorias.value();
    const j = i + passo;
    if (j < 0 || j >= lista.length) return;
    const c = lista[i];
    const nova = [...lista];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    this.categorias.set(nova);
    this.erroDaOrdem.set(null);
    this.aviso.set(`${c.plural} foi para a posição ${j + 1}.`);
    afterNextRender(
      {
        write: () => {
          const mesmo = this.botao(c.id, passo < 0 ? 'subir' : 'descer');
          (mesmo && !mesmo.disabled
            ? mesmo
            : this.botao(c.id, passo < 0 ? 'descer' : 'subir')
          )?.focus();
        },
      },
      { injector: this.injector },
    );
    if (this.relogioDaOrdem) clearTimeout(this.relogioDaOrdem);
    this.relogioDaOrdem = setTimeout(() => this.guardarOrdem(), ESPERA_DA_ORDEM);
  }

  private guardarOrdem(): void {
    this.relogioDaOrdem = null;
    if (!this.categorias.hasValue()) return;
    const ids = this.categorias.value().map((c) => c.id);
    this.fila = this.fila.then(async () => {
      try {
        await this.api.ordenarCategorias(ids);
      } catch (e) {
        this.erroDaOrdem.set(
          problemaDe(e).detail ??
            'Não deu para guardar a nova ordem. A lista voltou para a última que foi salva.',
        );
        this.categorias.reload();
      }
    });
  }

  private botao(id: number, acao: string): HTMLButtonElement | null {
    return this.host.nativeElement.querySelector<HTMLButtonElement>(
      `[data-categoria="${id}"][data-acao="${acao}"]`,
    );
  }
}
