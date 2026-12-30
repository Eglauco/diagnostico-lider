import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import { ConteudoResumo, ConteudosApi, ESTADOS, urlDaImagem } from '../conteudos/conteudos-api';
import { PlanosAbas } from './planos-abas';

type Filtro = 'todos' | 'abertos' | 'exclusivos';

const semAcento = (texto: string) =>
  texto.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '');

/**
 * Planos › Conteúdos: quais são só de quem assina. Cada um tem a sua chave, que vale na hora, e dá para mudar de uma vez os da lista.
 * O exclusivo fecha inteiro: nenhuma aula, nem a primeira, abre no plano gratuito.
 */
@Component({
  selector: 'app-exclusivos-pagina',
  imports: [Icone, PlanosAbas, RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', '../loja/loja.css', './planos.css'],
  styles: `
    .partes {
      display: flex;
      gap: 3px;
      height: 12px;
      margin-top: 14px;
    }
    .partes span {
      min-width: 12px;
      border-radius: 4px;
    }
    .partes .abertos {
      background: var(--color-ascensao);
    }
    .partes .exclusivos {
      background: var(--color-abeto);
    }
    .legenda::before {
      content: '';
      display: inline-block;
      width: 10px;
      height: 10px;
      margin-right: 7px;
      border-radius: 3px;
      background: var(--cor);
    }
    .linha {
      display: grid;
      grid-template-columns: 84px minmax(0, 1fr) auto;
      align-items: center;
      gap: 14px;
      padding: 12px;
      border-radius: 20px;
      background: #fff;
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
    }
    @media (min-width: 640px) {
      .linha {
        grid-template-columns: 128px minmax(0, 1fr) auto;
        gap: 18px;
        padding-right: 18px;
      }
    }
    .linha .capa {
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 12px;
      background: linear-gradient(135deg, #17403a, #0f2b26 60%, #1f8a5b);
    }
    .linha .capa img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .chave {
      display: flex;
      min-width: 64px;
      min-height: 60px;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 5px;
      border-radius: 14px;
      cursor: pointer;
    }
    .chave i {
      position: relative;
      width: 52px;
      height: 32px;
      border-radius: 999px;
      background: var(--color-linha);
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
      transition: background-color 200ms;
    }
    .chave i::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgb(15 43 38 / 0.3);
      transition: transform 220ms var(--ease-mola);
    }
    .chave[aria-checked='true'] i {
      background: var(--color-abeto);
      box-shadow: none;
    }
    .chave[aria-checked='true'] i::after {
      transform: translateX(20px);
    }
    .chave small {
      color: var(--color-abeto-2);
      font-size: 12px;
      font-weight: 600;
    }
    .chave:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .chave[aria-disabled='true'] i {
      opacity: 0.55;
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:px-8">
      <app-planos-abas atual="conteudos" />

      <div class="mt-6 max-w-2xl">
        <p class="rotulo-secao">Planos</p>
        <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">
          Conteúdos exclusivos
        </h1>
        <p class="mt-3 text-[16px] leading-snug text-abeto-2">
          Um exclusivo aparece para todos: quem está no plano gratuito abre a tela dele e vê o
          trailer, as aulas, os materiais e a avaliação. Assistir, baixar e fazer, só quem assina.
        </p>
      </div>

      @if (conteudos(); as todos) {
        @if (todos.length) {
          <section class="cartao mt-6 p-5 sm:p-6" aria-labelledby="titulo-partes">
            <h2 id="titulo-partes" class="text-[17px] font-semibold">No ar agora</h2>
            <p class="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
              <span class="legenda" style="--cor: var(--color-ascensao)"
                ><strong class="tabular-nums">{{ numero(noAr().abertos) }}</strong>
                {{ noAr().abertos === 1 ? 'aberto a todos' : 'abertos a todos' }}</span
              >
              <span class="legenda" style="--cor: var(--color-abeto)"
                ><strong class="tabular-nums">{{ numero(noAr().exclusivos) }}</strong>
                {{ noAr().exclusivos === 1 ? 'exclusivo' : 'exclusivos' }}</span
              >
            </p>
            @if (noAr().abertos + noAr().exclusivos) {
              <div class="partes" aria-hidden="true">
                @if (noAr().abertos) {
                  <span class="abertos" [style.flex-grow]="noAr().abertos"></span>
                }
                @if (noAr().exclusivos) {
                  <span class="exclusivos" [style.flex-grow]="noAr().exclusivos"></span>
                }
              </div>
            }
            <p class="ajuda mt-4 max-w-3xl">
              Para o plano gratuito valer a visita, deixe aberto pelo menos 1 em cada 4 conteúdos,
              de categorias diferentes, e ponha um trailer em cada exclusivo.
            </p>
          </section>
        }

        <div class="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
            role="group"
            aria-label="Mostrar"
          >
            @for (f of filtros(); track f.id) {
              <button
                type="button"
                class="chip"
                [attr.aria-pressed]="filtro() === f.id"
                (click)="escolher(f.id)"
              >
                {{ f.nome }} <span class="contagem">{{ numero(f.total) }}</span>
              </button>
            }
          </div>
          <div class="flex flex-col gap-2 sm:flex-row lg:flex-none">
            @if (categorias().length > 1) {
              <div class="sm:w-56">
                <label for="categoria-exclusivos" class="sr-only">Mostrar a categoria</label>
                <select
                  #campoCategoria
                  id="categoria-exclusivos"
                  class="campo min-h-12!"
                  (change)="categoria.set(campoCategoria.value ? +campoCategoria.value : null)"
                >
                  <option value="" [selected]="categoria() === null">Todas as categorias</option>
                  @for (c of categorias(); track c.id) {
                    <option [value]="c.id" [selected]="categoria() === c.id">{{ c.nome }}</option>
                  }
                </select>
              </div>
            }
            <div class="sm:flex-1 lg:w-64 lg:flex-none">
              <label for="busca-exclusivos" class="sr-only">Buscar conteúdo pelo nome</label>
              <input
                #campoBusca
                id="busca-exclusivos"
                type="search"
                enterkeyhint="search"
                autocomplete="off"
                placeholder="Buscar pelo nome"
                class="campo min-h-12!"
                [value]="busca()"
                (input)="busca.set(campoBusca.value)"
              />
            </div>
          </div>
        </div>

        @if (erroAoMudar(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }

        @if (lista().length > 1) {
          <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p class="ajuda" aria-live="polite">{{ numero(lista().length) }} conteúdos</p>
            <div class="flex flex-wrap gap-2">
              @if (paraFechar().length > 1) {
                <button type="button" class="botao-pequeno" (click)="perguntar(true)">
                  Tornar exclusivos os {{ numero(paraFechar().length) }}
                </button>
              }
              @if (paraAbrir().length > 1) {
                <button type="button" class="botao-pequeno" (click)="perguntar(false)">
                  Abrir os {{ numero(paraAbrir().length) }} a todos
                </button>
              }
            </div>
          </div>
        }

        <ul class="mt-3 grid gap-2">
          @for (c of lista(); track c.id) {
            <li class="linha">
              <div class="capa" aria-hidden="true">
                @if (c.capa; as capa) {
                  <img [src]="urlDaImagem(capa, 320)" alt="" loading="lazy" decoding="async" />
                }
              </div>
              <div class="min-w-0">
                <p class="text-[13px] font-semibold text-abeto-2">
                  {{ c.categoria.nome
                  }}{{ c.estado === 'PUBLICADO' ? '' : ' · ' + estados[c.estado].rotulo }}
                </p>
                <h2 class="text-[16px] leading-snug font-semibold break-words">
                  <a
                    [routerLink]="['/administrador/conteudos', c.id]"
                    class="rounded hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-abeto"
                    >{{ c.nome }}</a
                  >
                </h2>
                <p class="text-[13.5px] leading-snug text-abeto-2">{{ oQueTem(c) }}</p>
              </div>
              <button
                type="button"
                role="switch"
                class="chave"
                [attr.aria-checked]="c.exclusivo"
                [attr.aria-disabled]="mudando().includes(c.id)"
                [attr.aria-label]="c.nome + ': exclusivo'"
                (click)="alternar(c)"
              >
                <i aria-hidden="true"></i>
                <small aria-hidden="true">{{ c.exclusivo ? 'Exclusivo' : 'Aberto' }}</small>
              </button>
            </li>
          } @empty {
            <li class="bloco text-center text-[15px] text-abeto-2">
              {{ todos.length ? 'Nenhum conteúdo neste filtro.' : 'Nenhum conteúdo ainda.' }}
            </li>
          }
        </ul>
      } @else if (erro(); as e) {
        <div class="bloco mt-6" role="alert">
          <p class="text-[16px] font-semibold">{{ e }}</p>
          <button type="button" class="botao-pequeno mt-3" (click)="carregar()">
            Tentar de novo
          </button>
        </div>
      } @else {
        <div class="grid place-items-center py-24" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando os conteúdos…</span>
        </div>
      }
    </main>

    <dialog #dialogo class="dialogo" aria-labelledby="varios-titulo">
      <div class="dialogo-corpo">
        <h2 id="varios-titulo" class="display text-[24px] leading-tight font-bold">
          {{
            fechar()
              ? 'Tornar exclusivos ' + numero(paraFechar().length) + ' conteúdos?'
              : 'Abrir ' + numero(paraAbrir().length) + ' conteúdos a todos?'
          }}
        </h2>
        <p class="mt-2 text-[15px] leading-snug text-abeto-2">
          @if (fechar()) {
            Eles fecham inteiros, e só quem assina vai assistir. Quem já tinha começado termina de
            graça.
          } @else {
            Quem está no plano gratuito também vai assistir.
          }
        </p>
        <ul
          class="mt-3 max-h-48 overflow-y-auto text-[14.5px] leading-relaxed"
          tabindex="0"
          aria-label="Os conteúdos"
        >
          @for (c of fechar() ? paraFechar() : paraAbrir(); track c.id) {
            <li>{{ c.nome }}</li>
          }
        </ul>
        <div class="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
          <button
            type="button"
            class="botao-primario"
            [disabled]="mudando().length > 0"
            (click)="mudarVarios()"
          >
            <app-icone [nome]="fechar() ? 'cadeado' : 'ok'" [tamanho]="19" />
            {{ fechar() ? 'Tornar exclusivos' : 'Abrir a todos' }}
          </button>
          <button type="button" class="botao-secundario" (click)="dialogo.close()">Voltar</button>
        </div>
      </div>
    </dialog>
  `,
})
export class ExclusivosPagina {
  private readonly api = inject(ConteudosApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly numero = numero;
  protected readonly estados = ESTADOS;
  protected readonly urlDaImagem = urlDaImagem;

  protected readonly conteudos = signal<ConteudoResumo[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly erroAoMudar = signal<string | null>(null);
  protected readonly filtro = signal<Filtro>('todos');
  protected readonly categoria = signal<number | null>(null);
  protected readonly busca = signal('');
  /** Os que estão indo para o servidor. */
  protected readonly mudando = signal<number[]>([]);
  protected readonly fechar = signal(true);

  protected readonly noAr = computed(() => {
    const noAr = (this.conteudos() ?? []).filter((c) => c.estado === 'PUBLICADO');
    const exclusivos = noAr.filter((c) => c.exclusivo).length;
    return { exclusivos, abertos: noAr.length - exclusivos };
  });
  protected readonly categorias = computed(() => {
    const vistas = new Map((this.conteudos() ?? []).map((c) => [c.categoria.id, c.categoria]));
    return [...vistas.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  });
  private readonly achados = computed(() => {
    const termo = semAcento(this.busca());
    const categoria = this.categoria();
    return (this.conteudos() ?? []).filter(
      (c) =>
        (categoria === null || c.categoria.id === categoria) &&
        (!termo || semAcento(c.nome).includes(termo)),
    );
  });
  protected readonly filtros = computed(() => {
    const achados = this.achados();
    const exclusivos = achados.filter((c) => c.exclusivo).length;
    return [
      { id: 'todos' as Filtro, nome: 'Todos', total: achados.length },
      { id: 'abertos' as Filtro, nome: 'Abertos a todos', total: achados.length - exclusivos },
      { id: 'exclusivos' as Filtro, nome: 'Exclusivos', total: exclusivos },
    ];
  });
  /** Mudados desde que o filtro foi escolhido: continuam na lista, para dar para voltar atrás no mesmo lugar. */
  private readonly tocados = signal<number[]>([]);
  protected readonly lista = computed(() => {
    const filtro = this.filtro();
    const tocados = this.tocados();
    return this.achados().filter(
      (c) =>
        filtro === 'todos' || c.exclusivo === (filtro === 'exclusivos') || tocados.includes(c.id),
    );
  });
  protected readonly paraFechar = computed(() => this.lista().filter((c) => !c.exclusivo));
  protected readonly paraAbrir = computed(() => this.lista().filter((c) => c.exclusivo));

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      this.conteudos.set(await this.api.lista());
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para carregar os conteúdos.');
    }
  }

  /** "12 aulas" ou, num exclusivo que ninguém consegue conhecer antes de assinar, "12 aulas, sem trailer ainda". */
  protected oQueTem(c: ConteudoResumo): string {
    if (!c.aulas) return 'Sem aulas ainda';
    const aulas = c.aulas === 1 ? 'Um vídeo' : `${numero(c.aulas)} aulas`;
    return c.exclusivo && !c.trailer ? `${aulas}, sem trailer ainda` : aulas;
  }

  protected escolher(filtro: Filtro): void {
    this.tocados.set([]);
    this.filtro.set(filtro);
  }

  protected alternar(c: ConteudoResumo): void {
    if (!this.mudando().includes(c.id)) void this.mudar([c.id], !c.exclusivo);
  }

  protected perguntar(fechar: boolean): void {
    this.fechar.set(fechar);
    this.dialogo().nativeElement.showModal();
  }

  protected async mudarVarios(): Promise<void> {
    const fechar = this.fechar();
    await this.mudar(
      (fechar ? this.paraFechar() : this.paraAbrir()).map((c) => c.id),
      fechar,
    );
    this.dialogo().nativeElement.close();
  }

  /** A chave muda na hora; se o servidor recusar, volta. */
  private async mudar(ids: number[], exclusivo: boolean): Promise<void> {
    this.erroAoMudar.set(null);
    this.mudando.update((m) => [...m, ...ids]);
    this.tocados.update((t) => [...t, ...ids]);
    this.marcar(ids, exclusivo);
    try {
      const lista = await this.api.mudarAcessoDeVarios(ids, exclusivo);
      // Só os que foram: outra chave pode estar a caminho, e a lista que chegou não a conhece.
      const novos = new Map(lista.filter((c) => ids.includes(c.id)).map((c) => [c.id, c]));
      this.conteudos.update((l) => l?.map((c) => novos.get(c.id) ?? c) ?? null);
    } catch (e) {
      this.marcar(ids, !exclusivo);
      this.erroAoMudar.set(problemaDe(e).detail ?? 'Não deu para mudar. Tente de novo.');
    } finally {
      this.mudando.update((m) => m.filter((id) => !ids.includes(id)));
    }
  }

  private marcar(ids: number[], exclusivo: boolean): void {
    this.conteudos.update(
      (l) => l?.map((c) => (ids.includes(c.id) ? { ...c, exclusivo } : c)) ?? null,
    );
  }
}
