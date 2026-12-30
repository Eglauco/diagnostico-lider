import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength, validate } from '@angular/forms/signals';
import { ActivatedRoute, Router } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import { Foto } from '../../portal/loja/dados-da-loja';
import { ParaMiniatura } from '../../portal/loja/miniatura-do-item';
import { ItemCartao, ItemDaLista } from './item-cartao';
import {
  iconeDoItem,
  inteiroDe,
  ItemNaLista,
  itemNovo,
  ItensApi,
  semAcento,
  SITUACOES,
  SituacaoDoItem,
  slugDe,
  TipoDoItemNovo,
  TIPOS_DO_ITEM_NOVO,
} from './itens-api';
import { LojaAbas } from './loja-abas';

type Filtro = 'todos' | SituacaoDoItem | 'esgotados';
type Ordem = 'menor-preco' | 'maior-preco' | 'mais-trocados';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

interface ItemNovo {
  nome: string;
  slug: string;
  tipo: TipoDoItemNovo;
  preco: string;
}

/** Esgotado no portal: o estoque zerado ou a edição do período acabada. */
function esgotado(i: ItemNaLista): boolean {
  return i.estoque === 0 || i.edicaoRestam === 0;
}

function miniaturaDe(i: ItemNaLista): ParaMiniatura {
  const foto: Foto | null = i.miniatura ? { legenda: '', src: i.miniatura, srcset: null } : null;
  return { icone: iconeDoItem(i.icone), fotos: foto ? [foto] : [] };
}

/**
 * Os itens da Loja no painel: um cartão por item (a imagem, o preço, a situação, os pedidos, os em
 * andamento, quem pediu "Avise-me" e o estoque), filtros por situação com a contagem, busca, ordem e o item
 * novo, que nasce como rascunho e abre no editor.
 */
@Component({
  selector: 'app-itens-pagina',
  imports: [FormField, Icone, ItemCartao, LojaAbas],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-loja-abas atual="itens" />

      <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p class="rotulo text-brasa-escura">Loja do Portal do Líder</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Itens</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            O que os líderes pedem com os créditos. Eles veem só os itens publicados e os "Em
            breve"; os rascunhos e os arquivados ficam aqui no painel.
          </p>
        </div>
        <button type="button" class="botao-primario w-full sm:w-auto" (click)="abrirNovo()">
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
          Novo item
        </button>
      </div>

      @if (itens.isLoading() && !itens.hasValue()) {
        <div class="mt-10 grid place-items-center py-16" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando os itens…</span>
        </div>
      } @else if (itens.error()) {
        <div class="bloco mt-8" role="alert">
          <p class="text-[16px] font-semibold">Não deu para carregar os itens.</p>
          <p class="ajuda mt-1">{{ erroAoCarregar() }}</p>
          <button type="button" class="botao-pequeno mt-3" (click)="itens.reload()">
            Tentar de novo
          </button>
        </div>
      } @else if (todos().length === 0) {
        <section class="bloco mt-8 max-w-3xl" aria-labelledby="titulo-vazio">
          <h2 id="titulo-vazio" class="bloco-titulo">A Loja ainda não tem itens</h2>
          <p class="ajuda mt-2">
            Crie o primeiro: ele nasce como rascunho, e você completa a entrega, as fotos e as
            regras antes de publicar.
          </p>
          <button type="button" class="botao-primario mt-5" (click)="abrirNovo()">
            Criar o primeiro item
          </button>
        </section>
      } @else {
        <div class="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
            role="group"
            aria-label="Mostrar"
          >
            @for (f of filtros(); track f.valor) {
              <button
                type="button"
                class="chip"
                [attr.aria-pressed]="filtro() === f.valor"
                (click)="filtro.set(f.valor)"
              >
                {{ f.rotulo }} <span class="contagem">{{ numero(f.total) }}</span>
              </button>
            }
          </div>
          <div class="flex flex-col gap-2 sm:flex-row lg:flex-none">
            <div class="sm:w-56">
              <label for="ordem-itens" class="sr-only">Ordenar</label>
              <select
                #campoOrdem
                id="ordem-itens"
                class="campo min-h-12!"
                (change)="ordem.set($any(campoOrdem.value))"
              >
                <option value="menor-preco" [selected]="ordem() === 'menor-preco'">
                  Menor preço primeiro
                </option>
                <option value="maior-preco" [selected]="ordem() === 'maior-preco'">
                  Maior preço primeiro
                </option>
                <option value="mais-trocados" [selected]="ordem() === 'mais-trocados'">
                  Os mais pedidos primeiro
                </option>
              </select>
            </div>
            <div class="relative sm:flex-1 lg:w-72 lg:flex-none">
              <label for="busca-itens" class="sr-only">Buscar item pelo nome ou endereço</label>
              <svg
                class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-abeto-3"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="6.5" />
                <path d="M16 16l4.5 4.5" stroke-linecap="round" />
              </svg>
              <input
                #campoBusca
                id="busca-itens"
                type="search"
                enterkeyhint="search"
                autocomplete="off"
                placeholder="Buscar pelo nome"
                class="campo min-h-12! pl-11!"
                [value]="busca()"
                (input)="busca.set(campoBusca.value)"
              />
            </div>
          </div>
        </div>

        <p class="sr-only" role="status">{{ resumoDaLista() }}</p>

        <ul
          class="mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4"
        >
          @for (v of lista(); track v.item.id) {
            <li>
              <app-item-cartao [dados]="v" />
            </li>
          } @empty {
            <li class="bloco col-span-full text-center text-[15px] text-abeto-2">
              {{
                busca() ? 'Nenhum item com “' + busca() + '” no nome.' : 'Nenhum item neste filtro.'
              }}
            </li>
          }
        </ul>
      }
    </main>

    <!-- O item novo: o básico. A entrega, as fotos, as regras e as opções vêm no editor. -->
    <dialog #dialogoNovo class="dialogo" aria-labelledby="titulo-novo" (close)="fechouNovo()">
      <form class="dialogo-corpo" (submit)="$event.preventDefault(); criar()" novalidate>
        <h2 id="titulo-novo" class="display text-[26px] leading-tight font-bold">Novo item</h2>
        <p class="ajuda mt-1">Ele nasce como rascunho: só o painel vê até você publicar.</p>

        <label for="nome-novo" class="campo-rotulo mt-5">Nome</label>
        <input
          id="nome-novo"
          class="campo"
          autocomplete="off"
          autocapitalize="sentences"
          enterkeyhint="next"
          [formField]="novo.nome"
          (input)="nomeMudou()"
          [attr.aria-invalid]="!!erroNovo('nome')"
          [attr.aria-describedby]="erroNovo('nome') ? 'nome-novo-erro' : null"
        />
        @if (erroNovo('nome'); as m) {
          <p id="nome-novo-erro" class="erro-campo">{{ m }}</p>
        }

        <label for="slug-novo" class="campo-rotulo mt-5">Endereço na Loja</label>
        <div class="campo flex items-center gap-1 pr-2!">
          <span class="shrink-0 text-[15px] text-abeto-2" aria-hidden="true">/loja/</span>
          <input
            #campoSlug
            id="slug-novo"
            class="min-w-0 flex-1 bg-transparent text-[16px]"
            maxlength="80"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            enterkeyhint="next"
            [value]="modeloNovo().slug"
            (input)="slugMudou(campoSlug)"
            [attr.aria-invalid]="!!erroNovo('slug')"
            [attr.aria-describedby]="
              'slug-novo-ajuda' + (erroNovo('slug') ? ' slug-novo-erro' : '')
            "
          />
        </div>
        <p id="slug-novo-ajuda" class="ajuda mt-1.5">
          Sai do nome. Letras minúsculas sem acento, números e hífen; não muda depois de criado.
        </p>
        @if (erroNovo('slug'); as m) {
          <p id="slug-novo-erro" class="erro-campo">{{ m }}</p>
        }

        <fieldset class="mt-5">
          <legend class="campo-rotulo">O que é</legend>
          <div class="flex flex-wrap gap-2">
            @for (t of tipos; track t.valor) {
              <label class="pilula">
                <input
                  type="radio"
                  name="tipo-novo"
                  class="sr-only"
                  aria-describedby="tipo-novo-ajuda"
                  [checked]="modeloNovo().tipo === t.valor"
                  (change)="mudarNovo({ tipo: t.valor })"
                />
                {{ t.rotulo }}
              </label>
            }
          </div>
          <p id="tipo-novo-ajuda" class="ajuda mt-2">{{ tipoEscolhido().descricao }}</p>
        </fieldset>

        <label for="preco-novo" class="campo-rotulo mt-5">Preço</label>
        <div class="campo flex items-center gap-2">
          <app-icone nome="credito" [tamanho]="20" class="text-plato" />
          <input
            id="preco-novo"
            class="min-w-0 flex-1 bg-transparent text-[17px] tabular-nums"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            enterkeyhint="done"
            [formField]="novo.preco"
            [attr.aria-invalid]="!!erroNovo('preco')"
            [attr.aria-describedby]="erroNovo('preco') ? 'preco-novo-erro' : null"
          />
          <span class="shrink-0 text-[15px] text-abeto-2" aria-hidden="true">créditos</span>
        </div>
        @if (erroNovo('preco'); as m) {
          <p id="preco-novo-erro" class="erro-campo">{{ m }}</p>
        }

        @if (erroGeral(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogoNovo.close()">
            Cancelar
          </button>
          <button
            type="submit"
            class="botao-primario"
            [disabled]="criando()"
            [attr.aria-busy]="criando()"
          >
            {{ criando() ? 'Criando…' : 'Criar e editar' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class ItensPagina {
  private readonly api = inject(ItensApi);
  private readonly router = inject(Router);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoNovo');

  protected readonly numero = numero;
  protected readonly tipos = TIPOS_DO_ITEM_NOVO;

  protected readonly itens = resource({ loader: () => this.api.lista() });
  protected readonly todos = computed(() => (this.itens.hasValue() ? this.itens.value() : []));
  protected readonly erroAoCarregar = computed(() =>
    this.itens.error() ? (problemaDe(this.itens.error()).detail ?? '') : '',
  );

  protected readonly filtro = signal<Filtro>('todos');
  protected readonly busca = signal('');
  protected readonly ordem = signal<Ordem>('menor-preco');

  /** "Todos" deixa de fora os arquivados (eles têm o filtro deles). */
  protected readonly filtros = computed(() => {
    const todos = this.todos();
    const conta = (s: SituacaoDoItem) => todos.filter((i) => i.situacao === s).length;
    const lista: { valor: Filtro; rotulo: string; total: number }[] = [
      {
        valor: 'todos',
        rotulo: 'Todos',
        total: todos.filter((i) => i.situacao !== 'arquivado').length,
      },
      { valor: 'publicado', rotulo: SITUACOES.publicado.plural, total: conta('publicado') },
      { valor: 'em-breve', rotulo: SITUACOES['em-breve'].plural, total: conta('em-breve') },
      { valor: 'rascunho', rotulo: SITUACOES.rascunho.plural, total: conta('rascunho') },
      {
        valor: 'esgotados',
        rotulo: 'Esgotados',
        total: todos.filter((i) => i.situacao !== 'arquivado' && esgotado(i)).length,
      },
      { valor: 'arquivado', rotulo: SITUACOES.arquivado.plural, total: conta('arquivado') },
    ];
    // Os filtros sem itens somem, menos "Todos" e o que está escolhido.
    return lista.filter((f) => f.valor === 'todos' || f.total > 0 || f.valor === this.filtro());
  });

  protected readonly lista = computed<ItemDaLista[]>(() => {
    const termo = semAcento(this.busca());
    const filtro = this.filtro();
    const ordem = this.ordem();
    return this.todos()
      .filter((i) => {
        if (filtro === 'todos') return i.situacao !== 'arquivado';
        if (filtro === 'esgotados') return i.situacao !== 'arquivado' && esgotado(i);
        return i.situacao === filtro;
      })
      .filter((i) => !termo || semAcento(i.nome).includes(termo) || i.slug.includes(termo))
      .sort((a, b) =>
        ordem === 'mais-trocados'
          ? b.trocas - a.trocas || a.preco - b.preco
          : ordem === 'maior-preco'
            ? b.preco - a.preco || a.id - b.id
            : a.preco - b.preco || a.id - b.id,
      )
      .map((item) => ({
        item,
        miniatura: miniaturaDe(item),
        esgotado: esgotado(item),
      }));
  });

  protected readonly resumoDaLista = computed(() => {
    const n = this.lista().length;
    return n === 1 ? '1 item na lista.' : `${numero(n)} itens na lista.`;
  });

  // ---------------------------------------------------------------- o item novo

  protected readonly modeloNovo = signal<ItemNovo>({
    nome: '',
    slug: '',
    tipo: 'encontro',
    preco: '',
  });
  protected readonly tipoEscolhido = computed(() =>
    this.tipos.find((t) => t.valor === this.modeloNovo().tipo)!,
  );
  protected readonly novo = form(this.modeloNovo, (c) => {
    validate(c.nome, ({ value }) =>
      value().trim() ? null : { kind: 'obrigatorio', message: 'Dê um nome ao item.' },
    );
    maxLength(c.nome, 120, { message: 'Use até 120 letras.' });
    validate(c.slug, ({ value }) =>
      !value()
        ? { kind: 'obrigatorio', message: 'Escreva o endereço (ex.: livro-do-mentor).' }
        : !SLUG.test(value())
          ? {
              kind: 'slug',
              message: 'Use só letras minúsculas, números e hífens, sem hífen no começo ou no fim.',
            }
          : null,
    );
    validate(c.preco, ({ value }) => {
      const n = inteiroDe(value());
      return n === null
        ? { kind: 'obrigatorio', message: 'Diga quantos créditos o item custa.' }
        : n < 1 || n > 100_000
          ? { kind: 'faixa', message: 'O preço vai de 1 a 100.000 créditos.' }
          : null;
    });
  });
  /** Até a pessoa mexer no endereço, ele acompanha o nome. */
  private slugEditado = false;
  protected readonly tentou = signal(false);
  protected readonly criando = signal(false);
  protected readonly errosDoServidor = signal<Record<string, string>>({});
  protected readonly erroGeral = signal<string | null>(null);

  protected erroNovo(campo: 'nome' | 'slug' | 'preco'): string | null {
    const servidor = this.errosDoServidor()[campo];
    if (servidor) return servidor;
    const estado = this.novo[campo]();
    if (!this.tentou() && !(campo !== 'slug' && estado.touched())) return null;
    return estado.errors()[0]?.message ?? null;
  }

  constructor() {
    // "Novo tema", na aba Encontros, chega com ?novo=encontro: a janela abre pronta para ele.
    if (inject(ActivatedRoute).snapshot.queryParamMap.get('novo') !== 'encontro') return;
    afterNextRender(() => {
      this.abrirNovo();
      void this.router.navigate([], { queryParams: { novo: null }, replaceUrl: true });
    });
  }

  protected abrirNovo(): void {
    this.modeloNovo.set({
      nome: '',
      slug: '',
      tipo: 'encontro',
      preco: '',
    });
    this.novo().reset();
    this.slugEditado = false;
    this.tentou.set(false);
    this.errosDoServidor.set({});
    this.erroGeral.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected fechouNovo(): void {
    this.erroGeral.set(null);
  }

  protected mudarNovo(mudanca: Partial<ItemNovo>): void {
    this.modeloNovo.update((m) => ({ ...m, ...mudanca }));
  }

  protected nomeMudou(): void {
    this.limparErro('nome');
    if (!this.slugEditado) {
      this.mudarNovo({ slug: slugDe(this.modeloNovo().nome) });
      this.limparErro('slug');
    }
  }

  /** O endereço em minúsculas e sem acento enquanto a pessoa digita (os hífens das pontas ficam até salvar). */
  protected slugMudou(campo: HTMLInputElement): void {
    this.slugEditado = true;
    const limpo = campo.value
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-{2,}/g, '-');
    if (limpo !== campo.value) campo.value = limpo;
    this.mudarNovo({ slug: limpo });
    this.limparErro('slug');
  }

  private limparErro(campo: string): void {
    if (this.errosDoServidor()[campo])
      this.errosDoServidor.update(({ [campo]: _, ...resto }) => resto);
    this.erroGeral.set(null);
  }

  protected async criar(): Promise<void> {
    if (this.criando()) return;
    // Hífen sobrando nas pontas: some antes de conferir.
    this.mudarNovo({ slug: this.modeloNovo().slug.replace(/^-+|-+$/g, '') });
    this.tentou.set(true);
    if (this.novo().invalid()) {
      const primeiro = (['nome', 'slug', 'preco'] as const).find((c) => this.erroNovo(c));
      document.getElementById(`${primeiro ?? 'nome'}-novo`)?.focus();
      return;
    }
    const m = this.modeloNovo();
    this.criando.set(true);
    this.errosDoServidor.set({});
    this.erroGeral.set(null);
    try {
      const item = await this.api.criar(
        itemNovo({
          nome: m.nome.trim(),
          slug: m.slug,
          tipo: m.tipo,
          preco: inteiroDe(m.preco) ?? 0,
        }),
      );
      this.dialogo().nativeElement.close();
      void this.router.navigate(['/administrador/loja/itens', item.id], {
        state: { criado: true },
      });
    } catch (erro) {
      const p = problemaDe(erro);
      const campos = p.campos ?? {};
      const doDialogo = (['nome', 'slug', 'preco'] as const).find((c) => campos[c]);
      if (doDialogo) {
        this.errosDoServidor.set(campos);
        document.getElementById(`${doDialogo}-novo`)?.focus();
      } else {
        this.erroGeral.set(p.detail ?? 'Não deu para criar o item. Tente de novo.');
      }
    } finally {
      this.criando.set(false);
    }
  }
}
