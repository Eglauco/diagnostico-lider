import {
  Component,
  computed,
  ElementRef,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { ConteudosAbas } from './conteudos-abas';
import {
  ConteudoResumo,
  ConteudosApi,
  ESTADOS,
  EstadoDoConteudo,
  urlDaImagem,
} from './conteudos-api';

type Filtro = 'todos' | EstadoDoConteudo;

/**
 * Os conteúdos do Portal do Líder no painel: um cartão por conteúdo (a capa, a categoria, o estado e o que
 * falta), filtros por estado e categoria, busca, criar conteúdo e, com a lista vazia, trazer o catálogo de
 * exemplo como rascunho para a equipe editar.
 */
@Component({
  selector: 'app-conteudos-pagina',
  imports: [ConteudosAbas, RouterLink],
  styleUrls: ['../admin.css', './conteudos.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-conteudos-abas atual="conteudos" />

      <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p class="rotulo text-brasa-escura">Portal do Líder</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Conteúdos</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            Os conteúdos de todas as categorias do Portal do Líder. Os vídeos ficam na Panda Video; as
            capas e os materiais, no nosso armazenamento. Os líderes só veem o que estiver
            publicado.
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
          Novo conteúdo
        </button>
      </div>

      @if (conteudos.isLoading() && !conteudos.hasValue()) {
        <div class="mt-10 grid place-items-center py-16" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando os conteúdos…</span>
        </div>
      } @else if (conteudos.error()) {
        <div class="bloco mt-8" role="alert">
          <p class="text-[16px] font-semibold">Não deu para carregar os conteúdos.</p>
          <button type="button" class="botao-pequeno mt-3" (click)="conteudos.reload()">
            Tentar de novo
          </button>
        </div>
      } @else if (todos().length === 0) {
        <!-- Lista vazia: o catálogo de exemplo, como rascunho, para começar. -->
        <section class="bloco mt-8 max-w-3xl" aria-labelledby="titulo-comecar">
          <h2 id="titulo-comecar" class="bloco-titulo">Comece pelo catálogo de exemplo</h2>
          <p class="ajuda mt-2">
            Os 23 conteúdos de exemplo do portal (trilhas com módulos e aulas, palestras, mentores e
            a coleção "Rota da Ascensão") entram como rascunho. Vocês trocam a capa, colam o link do
            vídeo de cada aula e publicam um a um. Nada aparece para os líderes antes disso.
          </p>
          <div class="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              class="botao-primario"
              [attr.aria-busy]="importando()"
              [disabled]="importando()"
              (click)="importar()"
            >
              {{ importando() ? 'Trazendo…' : 'Trazer o catálogo de exemplo' }}
            </button>
            <button type="button" class="botao-secundario" (click)="abrirNovo()">
              Criar do zero
            </button>
          </div>
          @if (erroImportacao(); as e) {
            <p class="erro-campo" role="alert">{{ e }}</p>
          }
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
                {{ f.rotulo }} <span class="contagem">{{ f.total }}</span>
              </button>
            }
          </div>
          <div class="flex flex-col gap-2 sm:flex-row lg:flex-none">
            @if (opcoesDeCategoria().length > 1) {
              <div class="sm:w-60">
                <label for="categoria-conteudo" class="sr-only">Mostrar a categoria</label>
                <select
                  #campoCategoria
                  id="categoria-conteudo"
                  class="campo min-h-12!"
                  (change)="
                    categoriaFiltro.set(campoCategoria.value ? +campoCategoria.value : null)
                  "
                >
                  <option value="" [selected]="categoriaFiltro() === null">
                    Todas as categorias
                  </option>
                  @for (c of opcoesDeCategoria(); track c.id) {
                    <option [value]="c.id" [selected]="categoriaFiltro() === c.id">
                      {{ c.plural }}
                    </option>
                  }
                </select>
              </div>
            }
            <div class="relative sm:flex-1 lg:w-72 lg:flex-none">
              <label for="busca-conteudo" class="sr-only">Buscar conteúdo pelo nome</label>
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
                id="busca-conteudo"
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

        @if (resultado(); as r) {
          <p
            class="mt-4 rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] text-[#17714A]"
            role="status"
          >
            Pronto: {{ r }}
          </p>
        }

        <ul
          class="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          @for (c of lista(); track c.id) {
            @let e = estados[c.estado];
            <li>
              <a [routerLink]="[c.id]" class="cartao-conteudo h-full">
                <div class="capa-conteudo">
                  @if (capaDe(c); as url) {
                    <img [src]="url" alt="" loading="lazy" decoding="async" />
                  } @else {
                    <div class="capa-vazia" aria-hidden="true">{{ c.nome }}</div>
                  }
                  <span class="estado" [style.background]="e.fundo" [style.color]="e.texto"
                    >{{ e.rotulo }}{{ c.estreia ? ' · ' + dataCurta(c.estreia) : '' }}</span
                  >
                  @if (c.exclusivo) {
                    <span class="estado exclusivo">
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.6"
                        aria-hidden="true"
                      >
                        <path d="M6 10.5h12v9.5H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                      </svg>
                      Exclusivo
                    </span>
                  }
                </div>
                <div class="flex flex-1 flex-col p-4">
                  <p class="text-[12.5px] font-bold tracking-[0.08em] text-abeto-2 uppercase">
                    {{ c.categoria.nome }}
                  </p>
                  <h2 class="display mt-1 text-[20px] leading-tight font-bold">{{ c.nome }}</h2>
                  <p class="mt-1 text-[14px] text-abeto-2">
                    {{ tamanho(c) }}
                    @if (c.mentores.length) {
                      · {{ c.mentores.join(', ') }}
                    }
                  </p>
                  @if (oQueFalta(c); as falta) {
                    <p class="aviso-falta mt-auto pt-3">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 4.5l8.5 15h-17zM12 10v4.2M12 16.9v.1"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        />
                      </svg>
                      {{ falta }}
                    </p>
                  }
                </div>
              </a>
            </li>
          } @empty {
            <li class="bloco col-span-full text-center text-[15px] text-abeto-2">
              {{
                busca()
                  ? 'Nenhum conteúdo com “' + busca() + '” no nome.'
                  : 'Nenhum conteúdo neste filtro.'
              }}
            </li>
          }
        </ul>
      }
    </main>

    <!-- Novo conteúdo: a categoria e o nome. Módulos, aulas e avaliação vêm depois, no editor. -->
    <dialog #dialogoNovo class="dialogo" aria-labelledby="titulo-novo" (close)="erroNovo.set(null)">
      <form class="dialogo-corpo" (submit)="$event.preventDefault(); criar()" novalidate>
        <h2 id="titulo-novo" class="display text-[26px] leading-tight font-bold">Novo conteúdo</h2>
        @if (categorias.error()) {
          <div class="mt-5" role="alert">
            <p class="text-[15px] font-semibold">Não deu para carregar as categorias.</p>
            <button type="button" class="botao-pequeno mt-2" (click)="categorias.reload()">
              Tentar de novo
            </button>
          </div>
        } @else if (categorias.hasValue() && opcoesDeCategoria().length === 0) {
          <p class="mt-4 text-[15px] leading-snug text-abeto-2">
            Todo conteúdo fica em uma categoria, e ainda não há nenhuma.
            <a
              routerLink="/administrador/conteudos/categorias"
              class="font-semibold text-abeto underline underline-offset-2"
              >Crie a primeira em Categorias</a
            >.
          </p>
        } @else {
          <fieldset class="mt-5">
            <legend class="campo-rotulo">Categoria</legend>
            <div class="grid gap-2 sm:grid-cols-2">
              @for (c of opcoesDeCategoria(); track c.id) {
                <label class="tipo-conteudo" [class.tipo-escolhido]="categoria() === c.id">
                  <input
                    type="radio"
                    name="categoria"
                    class="sr-only"
                    [checked]="categoria() === c.id"
                    (change)="categoria.set(c.id)"
                  />
                  <span class="block text-[16px] font-semibold">{{ c.nome }}</span>
                  @if (c.descricao) {
                    <span class="mt-0.5 line-clamp-2 text-[13.5px] leading-snug text-abeto-2">{{
                      c.descricao
                    }}</span>
                  }
                </label>
              }
            </div>
          </fieldset>
          <p class="ajuda mt-2">
            Qualquer conteúdo pode ter módulos, aulas e avaliação. Com uma aula só, o portal toca o
            vídeo direto.
          </p>
        }
        <label for="nome-novo" class="campo-rotulo mt-5">Nome</label>
        <input
          #campoNome
          id="nome-novo"
          class="campo"
          maxlength="120"
          autocomplete="off"
          autocapitalize="sentences"
          enterkeyhint="done"
          [value]="nome()"
          (input)="nome.set(campoNome.value)"
          [attr.aria-invalid]="!!erroNovo()"
          [attr.aria-describedby]="erroNovo() ? 'nome-novo-erro' : null"
        />
        @if (erroNovo(); as e) {
          <p id="nome-novo-erro" class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogoNovo.close()">
            Cancelar
          </button>
          <button
            type="submit"
            class="botao-primario"
            [disabled]="criando() || categoria() === null"
            [attr.aria-busy]="criando()"
          >
            {{ criando() ? 'Criando…' : 'Criar e editar' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
  styles: `
    .tipo-conteudo {
      /* Sem descrição, o nome fica no meio do cartão. */
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-height: 72px;
      padding: 12px 16px;
      border-radius: 18px;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      cursor: pointer;
    }
    .tipo-conteudo.tipo-escolhido {
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 2px var(--color-abeto);
    }
    .tipo-conteudo:has(:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
  `,
})
export class ConteudosPagina {
  private readonly api = inject(ConteudosApi);
  private readonly router = inject(Router);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoNovo');

  protected readonly estados = ESTADOS;

  protected readonly conteudos = resource({ loader: () => this.api.lista() });
  /** As categorias, na ordem do cadastro: o filtro da lista e a escolha do conteúdo novo. */
  protected readonly categorias = resource({ loader: () => this.api.categorias() });
  protected readonly opcoesDeCategoria = computed(() =>
    this.categorias.hasValue() ? this.categorias.value() : [],
  );
  protected readonly todos = computed(() =>
    this.conteudos.hasValue() ? this.conteudos.value() : [],
  );
  protected readonly filtro = signal<Filtro>('todos');
  protected readonly categoriaFiltro = signal<number | null>(null);
  protected readonly busca = signal('');
  /** Os conteúdos da categoria escolhida no filtro (todos, sem filtro): as contagens dos estados saem daqui. */
  private readonly naCategoria = computed(() => {
    const categoria = this.categoriaFiltro();
    return categoria === null
      ? this.todos()
      : this.todos().filter((c) => c.categoria.id === categoria);
  });
  protected readonly filtros = computed(() => {
    const todos = this.naCategoria();
    const conta = (e: EstadoDoConteudo) => todos.filter((c) => c.estado === e).length;
    return [
      { valor: 'todos' as Filtro, rotulo: 'Todos', total: todos.length },
      { valor: 'PUBLICADO' as Filtro, rotulo: 'Publicados', total: conta('PUBLICADO') },
      { valor: 'EM_BREVE' as Filtro, rotulo: 'Em breve', total: conta('EM_BREVE') },
      { valor: 'RASCUNHO' as Filtro, rotulo: 'Rascunhos', total: conta('RASCUNHO') },
    ];
  });
  protected readonly lista = computed(() => {
    const termo = this.busca()
      .trim()
      .toLocaleLowerCase('pt-BR')
      .normalize('NFD')
      .replace(/\p{M}/gu, '');
    const filtro = this.filtro();
    return this.naCategoria().filter(
      (c) =>
        (filtro === 'todos' || c.estado === filtro) &&
        (!termo ||
          c.nome
            .toLocaleLowerCase('pt-BR')
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .includes(termo)),
    );
  });

  protected readonly categoria = signal<number | null>(null);
  protected readonly nome = signal('');
  protected readonly criando = signal(false);
  protected readonly erroNovo = signal<string | null>(null);

  protected readonly importando = signal(false);
  protected readonly erroImportacao = signal<string | null>(null);
  protected readonly resultado = signal<string | null>(null);

  protected capaDe(c: ConteudoResumo): string | null {
    return c.capa ? urlDaImagem(c.capa, 640) : null;
  }

  /** O tamanho do conteúdo no cartão: o mesmo jeito de contar para qualquer categoria. */
  protected tamanho(c: ConteudoResumo): string {
    if (c.aulas === 0) return 'Sem aulas ainda';
    if (c.aulas === 1) return 'Um vídeo';
    const aulas = `${numero(c.aulas)} aulas`;
    return c.modulos <= 1 ? aulas : `${numero(c.modulos)} módulos · ${aulas}`;
  }

  /** "2 aulas sem vídeo · faltam 3 imagens" (vazio: nada). */
  protected oQueFalta(c: ConteudoResumo): string {
    const falta: string[] = [];
    if (c.aulasSemVideo) {
      falta.push(
        c.aulas === 1
          ? 'falta o vídeo'
          : c.aulasSemVideo === 1
            ? '1 aula sem vídeo'
            : `${numero(c.aulasSemVideo)} aulas sem vídeo`,
      );
    }
    if (c.imagensQueFaltam) {
      falta.push(
        c.imagensQueFaltam === 1 ? 'falta 1 imagem' : `faltam ${c.imagensQueFaltam} imagens`,
      );
    }
    const frase = falta.join(' · ');
    return frase && frase[0].toUpperCase() + frase.slice(1);
  }

  protected dataCurta(iso: string): string {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'short',
    });
  }

  /** Abre com a categoria do filtro (ou a primeira) já escolhida. */
  protected abrirNovo(): void {
    const opcoes = this.opcoesDeCategoria();
    const doFiltro = opcoes.find((c) => c.id === this.categoriaFiltro());
    const atual = opcoes.find((c) => c.id === this.categoria());
    this.categoria.set((doFiltro ?? atual ?? opcoes[0])?.id ?? null);
    this.nome.set('');
    this.erroNovo.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected async criar(): Promise<void> {
    const categoria = this.categoria();
    if (categoria === null) return;
    if (!this.nome().trim()) {
      this.erroNovo.set('Dê um nome ao conteúdo.');
      return;
    }
    this.criando.set(true);
    try {
      const conteudo = await this.api.criar(categoria, this.nome().trim());
      this.dialogo().nativeElement.close();
      void this.router.navigate(['/administrador/conteudos', conteudo.id]);
    } catch (erro) {
      const p = problemaDe(erro);
      // A categoria sumiu enquanto a janela estava aberta: a lista volta atualizada.
      if (p.campos?.['categoria']) this.categorias.reload();
      this.erroNovo.set(
        p.campos?.['categoria'] ?? p.detail ?? 'Não deu para criar o conteúdo. Tente de novo.',
      );
    } finally {
      this.criando.set(false);
    }
  }

  /** O catálogo de exemplo vai do front para o banco, como rascunho. */
  protected async importar(): Promise<void> {
    this.importando.set(true);
    this.erroImportacao.set(null);
    try {
      const { TITULOS_DE_EXEMPLO, COLECOES_DE_EXEMPLO } =
        await import('../../portal/catalogo-exemplo');
      const corpo = {
        conteudos: TITULOS_DE_EXEMPLO.map((t) => ({
          id: t.id,
          categoria: t.categoria,
          nome: t.nome,
          resumo: t.resumo,
          ano: t.ano,
          nivel: t.nivel,
          temas: t.temas,
          clima: t.clima,
          mentores: t.mentores,
          faixas: t.faixas,
          popularidade: t.popularidade,
          minutos: t.minutos ?? null,
          modulos: (t.modulos ?? []).map((m) => ({
            nome: m.nome,
            aulas: m.aulas.map((a) => ({ nome: a.nome, resumo: a.resumo, minutos: a.minutos })),
          })),
          selo: t.selo ?? null,
          original: t.original ?? false,
          premios: t.premios ?? [],
        })),
        colecoes: COLECOES_DE_EXEMPLO.map((c) => ({
          id: c.id,
          nome: c.nome,
          nomeDeCima: c.nomeDeCima,
          nomeDeBaixo: c.nomeDeBaixo,
          descricao: c.descricao,
          itens: c.itens,
        })),
      };
      const r = await this.api.importarExemplo(corpo);
      this.resultado.set(
        `${r.conteudos === 1 ? '1 conteúdo' : r.conteudos + ' conteúdos'}, ${r.mentores === 1 ? '1 mentor' : r.mentores + ' mentores'} e ${r.colecoes === 1 ? '1 coleção' : r.colecoes + ' coleções'} como rascunho.`,
      );
      this.conteudos.reload();
    } catch (erro) {
      this.erroImportacao.set(
        problemaDe(erro).detail ?? 'Não deu para trazer o catálogo. Tente de novo.',
      );
    } finally {
      this.importando.set(false);
    }
  }
}
