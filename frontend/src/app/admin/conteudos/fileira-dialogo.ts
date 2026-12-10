import { afterNextRender, Component, computed, ElementRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';

import { ConteudoResumo, ESTADOS, fotoDeExemplo, urlDaImagem } from './conteudos-api';

/** Uma fileira personalizada sendo editada no painel (vai ao servidor junto com a home). */
export interface FileiraEditada {
  nome: string;
  frase: string;
  /** O número grande ao lado do cartaz, como no Top 10 (até 10 conteúdos). */
  numerada: boolean;
  conteudos: number[];
}

/** O marcador que o portal troca pelo primeiro nome de quem vê. */
export const MARCADOR_DO_NOME = '{nome}';

/** O texto para rótulos e leitores de tela: o marcador vira "nome do líder". */
export const rotuloDoNome = (texto: string) => texto.replaceAll(MARCADOR_DO_NOME, 'nome do líder');

/** O nome da prévia: mostra como fica para uma líder chamada Ana. */
const NOME_DE_EXEMPLO = 'Ana';
const MAXIMO = 30;
const MAXIMO_DA_NUMERADA = 10;

/** Sem acento e sem caixa, para a busca achar "lideranca" e "Liderança". */
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/**
 * A janela de uma fileira personalizada da home: a prévia de como o líder vê, o nome (com o botão que
 * insere o nome do líder), a frase, o estilo (cartões ou numerada, como o Top 10), os conteúdos na ordem e
 * a busca para adicionar. Nada vai ao servidor daqui: a fileira volta para a lista e é salva com a home.
 */
@Component({
  selector: 'app-fileira-dialogo',
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    /* A prévia: um pedaço da home do portal, no escuro dele, com os cartões cortados na borda. */
    .previa {
      overflow: hidden;
      padding: 14px 0 16px 16px;
      border-radius: 18px;
      background: #111214;
      color: #fff;
    }
    .previa-rotulo {
      padding-right: 16px;
      color: rgb(255 255 255 / 0.55);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .previa-nome {
      margin-top: 8px;
      padding-right: 16px;
      font-size: 19px;
      font-weight: 600;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }
    .previa-nome.vazio {
      color: rgb(255 255 255 / 0.35);
    }
    .previa-frase {
      margin-top: 3px;
      padding-right: 16px;
      color: rgb(255 255 255 / 0.7);
      font-size: 13.5px;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }
    .previa-trilho {
      display: flex;
      gap: 6px;
      margin-top: 10px;
    }
    .previa-item {
      display: flex;
      flex: 0 0 31%;
      container-type: inline-size;
    }
    .previa-capa {
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 6px;
      background: #2a2d33;
    }
    .previa-capa img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    /* Numerada: o número grande à esquerda e o cartaz em pé, como no Top 10 do portal. */
    .numerada .previa-item {
      flex-basis: 36%;
      align-items: flex-end;
    }
    .previa-numero {
      flex: 0 0 46%;
      margin-right: -6%;
      color: #111214;
      font-family: var(--font-display);
      font-size: 62cqi;
      font-weight: 800;
      letter-spacing: -0.06em;
      line-height: 0.78;
      text-align: right;
      -webkit-text-stroke: 1.5px rgb(255 255 255 / 0.85);
    }
    .numerada .previa-capa {
      position: relative;
      flex: 0 0 54%;
      aspect-ratio: 2 / 3;
    }

    /* Os conteúdos escolhidos: número, capa (do tablet para cima), nome e os botões. */
    .escolhido {
      display: flex;
      min-height: 60px;
      align-items: center;
      gap: 8px;
      padding: 6px 6px 6px 12px;
      border-radius: 16px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.8);
    }
    .numero {
      display: grid;
      width: 28px;
      height: 28px;
      flex: none;
      place-items: center;
      border-radius: 9px;
      background: #fff;
      color: var(--color-abeto-2);
      font-size: 13px;
      font-weight: 700;
    }
    .miniatura {
      width: 64px;
      flex: none;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 7px;
      background: linear-gradient(135deg, #17403a, #0f2b26);
    }
    .miniatura img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    /* A busca: cada conteúdo é um botão inteiro (o toque em qualquer parte adiciona). */
    .resultado {
      display: flex;
      width: 100%;
      min-height: 60px;
      align-items: center;
      gap: 12px;
      padding: 6px 12px 6px 6px;
      border-radius: 14px;
      text-align: left;
      transition: background-color 160ms;
    }
    .resultado:hover:not(:disabled) {
      background: var(--color-nevoa);
    }
    .resultado:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: -2px;
    }
    .resultado:disabled {
      opacity: 0.45;
    }
    .mais {
      display: grid;
      width: 36px;
      height: 36px;
      flex: none;
      place-items: center;
      border-radius: 999px;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      color: var(--color-abeto);
    }

    .rodape {
      padding-bottom: max(16px, env(safe-area-inset-bottom));
    }
  `,
  template: `
    <dialog #dialogo class="dialogo dialogo-largo dialogo-medio" aria-labelledby="titulo-fileira">
      @if (fileira(); as f) {
        <form class="flex h-full flex-col" (submit)="$event.preventDefault(); aplicar()">
          <div #corpo class="relative min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-6 sm:px-7 sm:pt-7">
            <h2 #titulo id="titulo-fileira" tabindex="-1" class="display text-[26px] leading-tight font-bold outline-none">
              {{ nova() ? 'Nova fileira' : 'Editar fileira' }}
            </h2>
            <p class="ajuda mt-1">Você escolhe os conteúdos e a ordem. Os líderes veem a fileira quando você salvar a home.</p>

            <!-- Como o líder vê (a prévia repete o que os campos dizem; leitores de tela leem os campos). -->
            <div class="previa mt-4" aria-hidden="true">
              <p class="previa-rotulo">Prévia no portal{{ temMarcador() ? ' · líder chamada Ana' : '' }}</p>
              <p class="previa-nome" [class.vazio]="!f.nome.trim()">{{ comNomeDeExemplo(f.nome.trim()) || 'Nome da fileira' }}</p>
              @if (f.frase.trim()) {
                <p class="previa-frase">{{ comNomeDeExemplo(f.frase.trim()) }}</p>
              }
              <div class="previa-trilho" [class.numerada]="f.numerada">
                @for (c of escolhidos().slice(0, 6); track c.id; let i = $index) {
                  <span class="previa-item">
                    @if (f.numerada) {
                      <span class="previa-numero">{{ i + 1 }}</span>
                    }
                    <span class="previa-capa">
                      @if (capaDe(c); as url) {
                        <img [src]="url" alt="" [style.object-position]="focoDe(c)" />
                      }
                    </span>
                  </span>
                } @empty {
                  @for (n of [1, 2, 3, 4]; track n) {
                    <span class="previa-item"><span class="previa-capa"></span></span>
                  }
                }
              </div>
            </div>

            <label for="nome-fileira" class="campo-rotulo mt-5">Nome da fileira</label>
            <input
              #campoNome
              id="nome-fileira"
              class="campo"
              maxlength="80"
              autocomplete="off"
              autocapitalize="sentences"
              enterkeyhint="next"
              aria-describedby="ajuda-nome"
              [placeholder]="'Ex.: ' + marcador + ', comece por aqui'"
              [value]="f.nome"
              [attr.aria-invalid]="erroNoNome() ? 'true' : null"
              (input)="alterar({ nome: campoNome.value })"
              (keydown.enter)="$event.preventDefault(); campoFrase.focus()"
            />
            <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <button type="button" class="botao-pequeno" (click)="inserirNome()">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                  <circle cx="12" cy="8" r="3.6" />
                  <path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6" stroke-linecap="round" />
                </svg>
                Inserir o nome do líder
              </button>
              <p id="ajuda-nome" class="ajuda text-[13.5px]">Cada líder vê o próprio primeiro nome no lugar de {{ marcador }}.</p>
            </div>

            <label for="frase-fileira" class="campo-rotulo mt-5">Frase embaixo do nome <span class="font-normal text-abeto-2">(opcional)</span></label>
            <input
              #campoFrase
              id="frase-fileira"
              class="campo"
              maxlength="160"
              autocomplete="off"
              autocapitalize="sentences"
              enterkeyhint="done"
              placeholder="Ex.: Escolhidos pela Alê para o seu primeiro mês"
              [value]="f.frase"
              (input)="alterar({ frase: campoFrase.value })"
              (keydown.enter)="$event.preventDefault(); campoFrase.blur()"
            />

            <fieldset class="mt-5">
              <legend class="campo-rotulo">Estilo</legend>
              <div class="flex flex-wrap gap-2">
                <label class="pilula">
                  <input type="radio" name="estilo-da-fileira" class="sr-only" [checked]="!f.numerada" (change)="alterar({ numerada: false })" />
                  Cartões
                </label>
                <label class="pilula">
                  <input type="radio" name="estilo-da-fileira" class="sr-only" [checked]="f.numerada" (change)="alterar({ numerada: true })" />
                  Numerada, como o Top 10
                </label>
              </div>
              <p class="ajuda mt-2 text-[13.5px]">
                {{ f.numerada ? 'O cartaz em pé com o número grande ao lado, para listas como "Os 5 essenciais". Até 10 conteúdos.' : 'Os cartões deitados, como nas outras fileiras. Até 30 conteúdos.' }}
              </p>
              @if (excedentes() > 0) {
                <p class="aviso-falta mt-1">Tire {{ excedentes() === 1 ? '1 conteúdo' : excedentes() + ' conteúdos' }}: a numerada vai até 10.</p>
              }
            </fieldset>

            <div class="mt-6 flex items-baseline justify-between gap-3">
              <h3 class="campo-rotulo mb-0">Conteúdos, na ordem</h3>
              <span class="text-[13px] font-semibold text-abeto-2">{{ f.conteudos.length }} de {{ maximo() }}</span>
            </div>
            <ol class="mt-2 space-y-2">
              @for (c of escolhidos(); track c.id; let i = $index; let primeiro = $first; let ultimo = $last) {
                <li class="escolhido">
                  <span class="numero" aria-hidden="true">{{ i + 1 }}</span>
                  <span class="miniatura hidden sm:block" aria-hidden="true">
                    @if (capaDe(c); as url) {
                      <img [src]="url" alt="" loading="lazy" [style.object-position]="focoDe(c)" />
                    }
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[14.5px] leading-snug font-semibold">{{ c.nome }}</span>
                    <span class="block text-[12.5px] leading-snug text-abeto-2">{{ detalheDe(c) }}</span>
                  </span>
                  <button type="button" class="botao-icone" [attr.data-conteudo]="c.id" data-acao="subir" [disabled]="primeiro" (click)="mover(i, -1)" [attr.aria-label]="'Subir ' + c.nome">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  </button>
                  <button type="button" class="botao-icone" [attr.data-conteudo]="c.id" data-acao="descer" [disabled]="ultimo" (click)="mover(i, 1)" [attr.aria-label]="'Descer ' + c.nome">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  </button>
                  <button type="button" class="botao-icone perigo" data-acao="tirar" (click)="tirar(i)" [attr.aria-label]="'Tirar ' + c.nome + ' da fileira'">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
                  </button>
                </li>
              } @empty {
                <li class="ajuda rounded-2xl bg-nevoa-2 px-4 py-4">Nenhum conteúdo ainda. Escolha abaixo, na ordem em que eles devem aparecer.</li>
              }
            </ol>

            <h3 class="campo-rotulo mt-6">Adicionar conteúdos</h3>
            <label class="campo flex items-center gap-3">
              <svg class="shrink-0 text-abeto-2" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="M16 16l4 4" stroke-linecap="round" />
              </svg>
              <span class="sr-only">Buscar conteúdo pelo nome</span>
              <input
                #campoBusca
                type="search"
                class="min-w-0 flex-1 self-stretch bg-transparent"
                placeholder="Buscar pelo nome"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                enterkeyhint="search"
                [value]="busca()"
                (input)="busca.set(campoBusca.value)"
                (keydown.enter)="$event.preventDefault(); campoBusca.blur()"
              />
            </label>
            @if (cheia() && !excedentes()) {
              <p class="ajuda mt-2 text-[13.5px]">A fileira chegou a {{ maximo() }} conteúdos{{ f.numerada ? ', o máximo da numerada' : '' }}. Tire um para pôr outro.</p>
            }
            <ul class="mt-2 space-y-1">
              @for (c of resultados(); track c.id) {
                <li>
                  <button type="button" class="resultado" [disabled]="cheia()" (click)="adicionar(c)">
                    <span class="miniatura" aria-hidden="true">
                      @if (capaDe(c); as url) {
                        <img [src]="url" alt="" loading="lazy" [style.object-position]="focoDe(c)" />
                      }
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="sr-only">Adicionar </span>
                      <span class="block text-[14.5px] leading-snug font-semibold">{{ c.nome }}</span>
                      <span class="block text-[12.5px] leading-snug text-abeto-2">{{ detalheDe(c) }}</span>
                    </span>
                    <span class="mais" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M12 5v14M5 12h14" stroke-linecap="round" /></svg>
                    </span>
                  </button>
                </li>
              } @empty {
                <li class="ajuda px-1 py-3">{{ busca().trim() ? 'Nenhum conteúdo com esse nome.' : 'Todos os conteúdos já estão na fileira.' }}</li>
              }
            </ul>
          </div>

          <div class="rodape border-t border-linha px-5 pt-4 sm:px-7">
            @if (erro(); as e) {
              <p class="erro-campo mt-0 mb-3" role="alert">{{ e }}</p>
            }
            <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" class="botao-secundario" (click)="dialogo.close()">Cancelar</button>
              <button type="submit" class="botao-primario">{{ nova() ? 'Adicionar fileira' : 'Aplicar' }}</button>
            </div>
          </div>
        </form>
      }
      <p class="sr-only" aria-live="polite">{{ aviso() }}</p>
    </dialog>
  `,
})
export class FileiraDialogo {
  /** Todos os conteúdos do painel, na ordem da busca (a lista já vem pelo nome). */
  readonly conteudos = input.required<ConteudoResumo[]>();
  /** A fileira pronta para voltar à lista (o nome e a frase já sem espaços nas pontas). */
  readonly pronta = output<FileiraEditada>();

  private readonly injector = inject(Injector);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly corpo = viewChild<ElementRef<HTMLElement>>('corpo');
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');
  private readonly campoNome = viewChild<ElementRef<HTMLInputElement>>('campoNome');

  protected readonly marcador = MARCADOR_DO_NOME;
  protected readonly fileira = signal<FileiraEditada | null>(null);
  protected readonly nova = signal(true);
  protected readonly busca = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly erroNoNome = signal(false);
  /** O que acabou de mudar na lista, para os leitores de tela. */
  protected readonly aviso = signal('');

  private readonly porId = computed(() => new Map(this.conteudos().map((c) => [c.id, c])));
  protected readonly escolhidos = computed(() =>
    (this.fileira()?.conteudos ?? []).map((id) => this.porId().get(id)).filter((c): c is ConteudoResumo => !!c),
  );
  protected readonly maximo = computed(() => (this.fileira()?.numerada ? MAXIMO_DA_NUMERADA : MAXIMO));
  protected readonly cheia = computed(() => (this.fileira()?.conteudos.length ?? 0) >= this.maximo());
  protected readonly excedentes = computed(() => Math.max(0, (this.fileira()?.conteudos.length ?? 0) - this.maximo()));
  protected readonly temMarcador = computed(() => {
    const f = this.fileira();
    return !!f && (f.nome.includes(MARCADOR_DO_NOME) || f.frase.includes(MARCADOR_DO_NOME));
  });
  protected readonly resultados = computed(() => {
    const f = this.fileira();
    if (!f) return [];
    const termo = normalizar(this.busca());
    const ja = new Set(f.conteudos);
    return this.conteudos().filter((c) => !ja.has(c.id) && (!termo || normalizar(c.nome).includes(termo)));
  });

  /** Abre para criar (nula) ou editar uma fileira. */
  abrir(fileira: FileiraEditada | null): void {
    const existem = this.porId();
    this.fileira.set(
      fileira ? { ...fileira, conteudos: fileira.conteudos.filter((id) => existem.has(id)) } : { nome: '', frase: '', numerada: false, conteudos: [] },
    );
    this.nova.set(!fileira);
    this.busca.set('');
    this.erro.set(null);
    this.erroNoNome.set(false);
    this.aviso.set('');
    this.dialogo().nativeElement.showModal();
    // Criando, o cursor vai para o nome; editando, para o título (no celular, o teclado não abre sozinho).
    afterNextRender(
      {
        write: () => {
          this.corpo()?.nativeElement.scrollTo(0, 0);
          (fileira ? this.titulo() : this.campoNome())?.nativeElement.focus();
        },
      },
      { injector: this.injector },
    );
  }

  protected comNomeDeExemplo(texto: string): string {
    return texto.replaceAll(MARCADOR_DO_NOME, NOME_DE_EXEMPLO);
  }

  protected alterar(mudanca: Partial<FileiraEditada>): void {
    this.fileira.update((f) => (f ? { ...f, ...mudanca } : f));
    if (mudanca.nome !== undefined && mudanca.nome.trim()) this.erroNoNome.set(false);
    this.erro.set(null);
  }

  /** Põe o marcador onde está o cursor do nome (ou no fim), com espaço quando cola numa palavra. */
  protected inserirNome(): void {
    const campo = this.campoNome()?.nativeElement;
    const f = this.fileira();
    if (!campo || !f) return;
    const inicio = campo.selectionStart ?? f.nome.length;
    const fim = campo.selectionEnd ?? inicio;
    const antes = f.nome.slice(0, inicio);
    const depois = f.nome.slice(fim);
    const espacoAntes = /[\p{L}\p{N}]$/u.test(antes) ? ' ' : '';
    const espacoDepois = /^[\p{L}\p{N}]/u.test(depois) ? ' ' : '';
    const novo = antes + espacoAntes + MARCADOR_DO_NOME + espacoDepois + depois;
    if (novo.length > 80) {
      this.erro.set('Não cabe: o nome da fileira vai até 80 caracteres.');
      return;
    }
    this.alterar({ nome: novo });
    const cursor = antes.length + espacoAntes.length + MARCADOR_DO_NOME.length;
    campo.value = novo;
    campo.focus();
    campo.setSelectionRange(cursor, cursor);
  }

  protected adicionar(c: ConteudoResumo): void {
    const f = this.fileira();
    if (!f || this.cheia()) return;
    const posicao = this.resultados().findIndex((x) => x.id === c.id);
    this.alterar({ conteudos: [...f.conteudos, c.id] });
    this.aviso.set(`${c.nome} entrou na fileira, na posição ${f.conteudos.length + 1}.`);
    // O botão tocado sai da lista: o foco vai para o conteúdo que tomou o lugar dele.
    this.focarDepois(() => {
      const botoes = this.dialogo().nativeElement.querySelectorAll<HTMLButtonElement>('.resultado');
      return botoes[Math.min(posicao, botoes.length - 1)] ?? null;
    });
  }

  protected mover(i: number, passo: number): void {
    const f = this.fileira();
    const para = i + passo;
    if (!f || para < 0 || para >= f.conteudos.length) return;
    const conteudos = [...f.conteudos];
    [conteudos[i], conteudos[para]] = [conteudos[para], conteudos[i]];
    const id = f.conteudos[i];
    this.alterar({ conteudos });
    this.aviso.set(`${this.porId().get(id)?.nome ?? 'O conteúdo'} foi para a posição ${para + 1}.`);
    // O item muda de lugar na página: o foco segue com ele (no mesmo botão ou, na ponta, no outro).
    this.focarDepois(() => {
      const raiz = this.dialogo().nativeElement;
      const mesmo = raiz.querySelector<HTMLButtonElement>(`[data-conteudo="${id}"][data-acao="${passo < 0 ? 'subir' : 'descer'}"]`);
      return mesmo && !mesmo.disabled ? mesmo : raiz.querySelector<HTMLButtonElement>(`[data-conteudo="${id}"][data-acao="${passo < 0 ? 'descer' : 'subir'}"]`);
    });
  }

  protected tirar(i: number): void {
    const f = this.fileira();
    if (!f) return;
    const nome = this.porId().get(f.conteudos[i])?.nome ?? 'O conteúdo';
    this.alterar({ conteudos: f.conteudos.filter((_, j) => j !== i) });
    this.aviso.set(`${nome} saiu da fileira.`);
    this.focarDepois(() => {
      const botoes = this.dialogo().nativeElement.querySelectorAll<HTMLButtonElement>('[data-acao="tirar"]');
      return botoes[Math.min(i, botoes.length - 1)] ?? this.campoNome()?.nativeElement ?? null;
    });
  }

  protected aplicar(): void {
    const f = this.fileira();
    if (!f) return;
    const nome = f.nome.trim();
    if (!nome) {
      this.erro.set('Dê um nome à fileira.');
      this.erroNoNome.set(true);
      this.campoNome()?.nativeElement.focus();
      return;
    }
    if (!f.conteudos.length) {
      this.erro.set('Escolha pelo menos um conteúdo para a fileira.');
      return;
    }
    if (this.excedentes() > 0) {
      this.erro.set(`A fileira numerada vai até 10 conteúdos: tire ${this.excedentes() === 1 ? '1' : this.excedentes()} ou use o estilo Cartões.`);
      return;
    }
    this.pronta.emit({ nome, frase: f.frase.trim(), numerada: f.numerada, conteudos: [...f.conteudos] });
    this.dialogo().nativeElement.close();
  }

  protected capaDe(c: ConteudoResumo): string | null {
    if (c.capa) return urlDaImagem(c.capa, 640);
    return c.capaExemplo ? fotoDeExemplo(c.capaExemplo, 640) : null;
  }

  protected focoDe(c: ConteudoResumo): string {
    return c.capa ? `${c.capa.focoX}% ${c.capa.focoY}%` : '50% 50%';
  }

  protected detalheDe(c: ConteudoResumo): string {
    const categoria = c.categoria.nome;
    return c.estado === 'RASCUNHO' ? `${categoria} · Rascunho: só aparece depois de publicado` : `${categoria} · ${ESTADOS[c.estado].rotulo}`;
  }

  private focarDepois(alvo: () => HTMLElement | null): void {
    afterNextRender({ write: () => alvo()?.focus({ preventScroll: false }) }, { injector: this.injector });
  }
}
