import { Component, computed, ElementRef, inject, resource, signal, viewChild } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { ConteudosAbas } from './conteudos-abas';
import { ConteudosApi, DimensaoDoTema, TemaResumo } from './conteudos-api';

/** Um grupo da lista: os temas de uma dimensão do diagnóstico, ou os sem dimensão (no fim). Com ele desligado, um grupo só. */
interface Grupo {
  chave: string;
  dimensao: DimensaoDoTema | null;
  temas: TemaResumo[];
}

/**
 * Os temas do portal: o nome, a dimensão do diagnóstico que o tema trabalha (os conteúdos dele vão para
 * a fileira "Porque o seu diagnóstico mostrou" de quem foi pior nela) e o título da fileira do tema
 * na home. Renomear troca o nome nos conteúdos e na home; apagar tira o tema dos conteúdos e da home. Com o diagnóstico
 * individual desligado, a dimensão some da tela, e a de cada tema continua guardada.
 */
@Component({
  selector: 'app-temas-pagina',
  imports: [ConteudosAbas],
  styleUrls: ['../admin.css', './conteudos.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-conteudos-abas atual="temas" />
      <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p class="rotulo text-brasa-escura">Portal do Líder</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Temas</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            {{
              comDiagnostico
                ? 'Os assuntos dos conteúdos. O líder navega por eles no portal, e a dimensão do diagnóstico leva os conteúdos de cada tema a quem mais precisa.'
                : 'Os assuntos dos conteúdos. O líder navega por eles em “Temas”, no menu do portal.'
            }}
          </p>
        </div>
        <button type="button" class="botao-primario w-full sm:w-auto" (click)="abrir(null)">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round" /></svg>
          Novo tema
        </button>
      </div>
      <p class="sr-only" role="status">{{ aviso() }}</p>

      @if (dados.hasValue()) {
        @if (!dados.value().temas.length) {
          <p class="bloco mt-8 text-[15px] text-abeto-2">Nenhum tema ainda. Crie o primeiro em “Novo tema”.</p>
        }
        @for (g of grupos(); track g.chave) {
          <section class="mt-10" [attr.aria-labelledby]="'grupo-' + g.chave">
            <h2 [id]="'grupo-' + g.chave" class="display text-[26px] leading-tight font-bold">
              {{ g.dimensao?.nome ?? (comDiagnostico ? 'Sem dimensão' : 'Todos os temas') }}
            </h2>
            @if (comDiagnostico) {
              <p class="mt-1 max-w-2xl text-[14.5px] leading-snug text-abeto-2">
                @if (g.dimensao; as d) {
                  Na home, quem foi pior em {{ d.nome }} no diagnóstico recebe os conteúdos destes temas.
                } @else {
                  Fora da indicação do diagnóstico. O líder encontra estes temas em “Temas”, no menu do portal.
                }
              </p>
            }
            @if (g.temas.length) {
              <ul class="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                @for (t of g.temas; track t.id) {
                  <li>
                    <button type="button" class="cartao-conteudo h-full w-full gap-1 p-4 text-left" (click)="abrir(t)">
                      <span class="block text-[17px] leading-snug font-semibold">{{ t.nome }}</span>
                      <span class="block text-[13.5px] leading-snug text-abeto-2">{{ usos(t) }}</span>
                      @if (t.nomeNaHome) {
                        <span class="block text-[13px] leading-snug text-abeto-2">Fileira: “{{ t.nomeNaHome }}”</span>
                      }
                    </button>
                  </li>
                }
              </ul>
            } @else if (g.dimensao; as d) {
              <p class="aviso-falta mt-3">Nenhum tema ligado a {{ d.nome }}: quem foi pior nessa dimensão fica sem a fileira do diagnóstico.</p>
            }
          </section>
        }
      } @else if (dados.error()) {
        <div class="bloco mt-8" role="alert">
          <p class="font-semibold">Não deu para carregar os temas.</p>
          <button type="button" class="botao-pequeno mt-3" (click)="dados.reload()">Tentar de novo</button>
        </div>
      } @else {
        <div class="mt-10 grid place-items-center py-16" aria-busy="true">
          <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
          <span class="sr-only">Carregando os temas…</span>
        </div>
      }
    </main>

    <dialog #dialogo class="dialogo" aria-labelledby="titulo-tema">
      <form class="dialogo-corpo" (submit)="$event.preventDefault(); salvar()">
        <h2 id="titulo-tema" class="display text-[26px] leading-tight font-bold">{{ editando() ? 'Editar tema' : 'Novo tema' }}</h2>

        <label for="nome-tema" class="campo-rotulo mt-5">Nome do tema</label>
        <input
          #campoNome
          id="nome-tema"
          class="campo"
          maxlength="40"
          autocomplete="off"
          autocapitalize="sentences"
          enterkeyhint="done"
          placeholder="Ex.: Negociação"
          [value]="nome()"
          (input)="nome.set(campoNome.value); erroNoNome.set(null)"
          [attr.aria-invalid]="erroNoNome() ? 'true' : null"
          [attr.aria-describedby]="descricaoDoNome()"
        />
        @if (erroNoNome(); as e) {
          <p id="nome-tema-erro" class="erro-campo" role="alert">{{ e }}</p>
        }
        @if (renomeando()) {
          <p id="nome-tema-ajuda" class="ajuda mt-1.5">{{ textoDoRenomear() }}</p>
        }

        @if (comDiagnostico) {
          <fieldset class="mt-5">
            <legend class="campo-rotulo">Dimensão do diagnóstico</legend>
            <div class="flex flex-wrap gap-2">
              @for (d of dimensoes(); track d.codigo) {
                <label class="pilula">
                  <input type="radio" name="dimensao-do-tema" class="sr-only" [checked]="dimensao() === d.codigo" (change)="dimensao.set(d.codigo)" />
                  {{ d.nome }}
                </label>
              }
              <label class="pilula">
                <input type="radio" name="dimensao-do-tema" class="sr-only" [checked]="dimensao() === null" (change)="dimensao.set(null)" />
                Nenhuma
              </label>
            </div>
            <p class="ajuda mt-2 text-[13.5px]">
              @if (dimensaoEscolhida(); as d) {
                Os conteúdos deste tema vão para quem foi pior em {{ d.nome }} no diagnóstico, na fileira “Porque o seu diagnóstico mostrou”.
              } @else {
                O tema fica fora da indicação do diagnóstico. O líder ainda o encontra em “Temas”, no menu do portal.
              }
            </p>
          </fieldset>
        }

        <label for="home-tema" class="campo-rotulo mt-5">Título da fileira na home <span class="font-normal text-abeto-2">(opcional)</span></label>
        <input
          #campoHome
          id="home-tema"
          class="campo"
          maxlength="80"
          autocomplete="off"
          autocapitalize="sentences"
          enterkeyhint="done"
          placeholder="Ex.: Carreira: as próximas cadeiras"
          [value]="nomeNaHome()"
          (input)="nomeNaHome.set(campoHome.value)"
          aria-describedby="home-tema-ajuda"
        />
        <p id="home-tema-ajuda" class="ajuda mt-1.5">
          Vale quando o tema é uma fileira da home (você escolhe em Home do portal). Sem título, a fileira se chama “{{ nomeLimpo() || 'o nome do tema' }}”.
        </p>

        @if (erro(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          @if (editando(); as t) {
            <button type="button" class="botao-pequeno perigo" [disabled]="salvando()" (click)="apagar(t)">Apagar</button>
          } @else {
            <span></span>
          }
          <div class="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" class="botao-secundario" (click)="dialogo.close()">Fechar</button>
            <button type="submit" class="botao-primario" [disabled]="salvando()">{{ salvando() ? 'Salvando…' : editando() ? 'Salvar' : 'Criar tema' }}</button>
          </div>
        </div>
      </form>
    </dialog>
  `,
})
export class TemasPagina {
  private readonly api = inject(ConteudosApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly campoNome = viewChild.required<ElementRef<HTMLInputElement>>('campoNome');

  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly dados = resource({ loader: () => this.api.temas() });
  protected readonly dimensoes = computed(() => (this.dados.hasValue() ? this.dados.value().dimensoes : []));
  /** Uma seção por dimensão, na ordem do diagnóstico (mesmo vazia: o aviso diz o que falta), e os sem dimensão no fim. */
  protected readonly grupos = computed<Grupo[]>(() => {
    if (!this.dados.hasValue()) return [];
    const { temas, dimensoes } = this.dados.value();
    if (!DIAGNOSTICO_INDIVIDUAL) {
      const todos = [...temas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      return todos.length ? [{ chave: 'todos', dimensao: null, temas: todos }] : [];
    }
    const codigos = new Set(dimensoes.map((d) => d.codigo));
    const grupos: Grupo[] = dimensoes.map((d) => ({ chave: d.codigo, dimensao: d, temas: temas.filter((t) => t.dimensao === d.codigo) }));
    const semDimensao = temas.filter((t) => !t.dimensao || !codigos.has(t.dimensao));
    if (semDimensao.length) grupos.push({ chave: 'sem-dimensao', dimensao: null, temas: semDimensao });
    return grupos;
  });

  protected readonly editando = signal<TemaResumo | null>(null);
  protected readonly nome = signal('');
  protected readonly nomeNaHome = signal('');
  protected readonly dimensao = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** O erro que é do nome (vazio, repetido, longo demais): fica embaixo do campo, não no fim da janela. */
  protected readonly erroNoNome = signal<string | null>(null);
  /** O que o leitor de tela ouve depois de criar, salvar ou apagar. */
  protected readonly aviso = signal('');

  protected readonly nomeLimpo = computed(() => this.nome().trim().replace(/\s+/g, ' '));
  protected readonly dimensaoEscolhida = computed(() => this.dimensoes().find((d) => d.codigo === this.dimensao()) ?? null);
  /** Renomeando um tema em uso: o aviso de que o nome muda também nos conteúdos e na home. */
  protected readonly renomeando = computed(() => {
    const t = this.editando();
    return !!t && !!this.nomeLimpo() && this.nomeLimpo() !== t.nome && (t.conteudos > 0 || t.naHome);
  });
  protected readonly descricaoDoNome = computed(
    () => [this.erroNoNome() ? 'nome-tema-erro' : '', this.renomeando() ? 'nome-tema-ajuda' : ''].filter(Boolean).join(' ') || null,
  );
  protected readonly textoDoRenomear = computed(() => {
    const t = this.editando();
    if (!t) return '';
    const onde = [t.conteudos === 1 ? 'no conteúdo com este tema' : t.conteudos > 1 ? `nos ${t.conteudos} conteúdos com este tema` : '', t.naHome ? 'na fileira da home' : ''];
    return `Ao salvar, o nome muda também ${onde.filter(Boolean).join(' e ')}.`;
  });

  protected usos(t: TemaResumo): string {
    const conteudos = t.conteudos === 0 ? 'Em nenhum conteúdo' : t.conteudos === 1 ? 'Em 1 conteúdo' : `Em ${t.conteudos} conteúdos`;
    return t.naHome ? `${conteudos} · fileira na home` : conteudos;
  }

  protected abrir(t: TemaResumo | null): void {
    this.editando.set(t);
    this.nome.set(t?.nome ?? '');
    this.nomeNaHome.set(t?.nomeNaHome ?? '');
    this.dimensao.set(t?.dimensao ?? null);
    this.erro.set(null);
    this.erroNoNome.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected async salvar(): Promise<void> {
    const nome = this.nomeLimpo();
    if (!nome) {
      this.mostrarErroNoNome('Escreva o nome do tema.');
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.erroNoNome.set(null);
    try {
      const t = this.editando();
      const dados = { nome, nomeNaHome: this.nomeNaHome().trim(), dimensao: this.dimensao() };
      const salvo = t ? await this.api.salvarTema(t.id, dados) : await this.api.criarTema(dados);
      this.dados.reload();
      this.dialogo().nativeElement.close();
      this.aviso.set(t ? `Tema ${salvo.nome} salvo.` : `Tema ${salvo.nome} criado.`);
    } catch (e) {
      const p = problemaDe(e);
      if (p.campos?.['nome']) this.mostrarErroNoNome(p.campos['nome']);
      else this.erro.set(Object.values(p.campos ?? {})[0] ?? p.detail ?? 'Não deu para salvar. Tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }

  protected async apagar(t: TemaResumo): Promise<void> {
    if (!confirm(this.perguntaDeApagar(t))) return;
    this.salvando.set(true);
    this.erro.set(null);
    try {
      await this.api.apagarTema(t.id);
      this.dialogo().nativeElement.close();
      this.dados.reload();
      this.aviso.set(`Tema ${t.nome} apagado.`);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para apagar. Tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }

  private mostrarErroNoNome(mensagem: string): void {
    this.erroNoNome.set(mensagem);
    this.campoNome().nativeElement.focus();
  }

  /** A confirmação diz o que sai junto: o tema dos conteúdos e a fileira dele da home. */
  private perguntaDeApagar(t: TemaResumo): string {
    const conteudos = t.conteudos === 1 ? 'Ele sai do conteúdo que o usa' : t.conteudos > 1 ? `Ele sai dos ${t.conteudos} conteúdos que o usam` : '';
    const home = t.naHome ? (conteudos ? ', e a fileira dele sai da home' : 'A fileira dele sai da home') : '';
    return `Apagar o tema ${t.nome}?${conteudos || home ? ` ${conteudos}${home}.` : ''}`;
  }
}
