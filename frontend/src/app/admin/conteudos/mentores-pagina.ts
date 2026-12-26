import { DecimalPipe } from '@angular/common';
import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector, resource, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { rotaDoMentor } from '../../portal/catalogo';
import { ConteudosAbas } from './conteudos-abas';
import { ConteudosApi, DadosDoMentor, MentorResumo, urlDaImagem } from './conteudos-api';
import { ETIQUETAS_DO_ACESSO, MentorAcesso } from './mentor-acesso';
import { MentorCapa } from './mentor-capa';
import { prepararImagem } from './preparar-imagem';

const VAZIO: DadosDoMentor = { nome: '', miniBio: '', especialidade: '', bio: '', frase: '', linkedin: '', instagram: '', site: '' };

/** Quanto esperar depois do último toque nas setas para guardar a ordem (vários toques, um envio). */
const ESPERA_DA_ORDEM = 400;

/**
 * Os mentores do portal (o Alê Prates e os convidados). A foto e a mini bio aparecem nos conteúdos; a
 * especialidade, a frase, a bio completa, os links e a capa, na página de cada um (Mentores, no
 * portal), que segue a ordem desta lista (as setas). Um mentor que está em algum conteúdo só sai depois
 * de tirado dos conteúdos. O acesso dele ao portal e ao aplicativo (e-mail e senha) fica no mesmo cadastro.
 */
@Component({
  selector: 'app-mentores-pagina',
  imports: [DecimalPipe, RouterLink, ConteudosAbas, MentorAcesso, MentorCapa],
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    /* min-width: 0 — sem ele, a linha da grade cresce até caber o texto cortado (nowrap) e as setas
       saem da tela no celular. */
    .linha-mentor {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 8px;
      padding: 8px 8px 8px 10px;
      border-radius: 22px;
      background: #fff;
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
    }
    .abrir-mentor {
      display: flex;
      flex: 1;
      min-width: 0;
      align-items: center;
      gap: 12px;
      min-height: 64px;
      padding: 4px;
      border-radius: 16px;
      text-align: left;
    }
    .abrir-mentor:hover .nome-mentor {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .abrir-mentor:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    /* A posição na página Mentores do portal. */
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
    .controles {
      display: flex;
      flex: none;
      gap: 4px;
    }
    .foto-mentor {
      display: grid;
      width: 56px;
      height: 56px;
      flex: none;
      place-items: center;
      overflow: hidden;
      border-radius: 50%;
      background: var(--color-nevoa);
      color: var(--color-abeto-2);
      font-family: var(--font-display);
      font-size: 20px;
      font-weight: 700;
    }
    .foto-mentor img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .foto-grande {
      width: 112px;
      height: 112px;
      font-size: 34px;
    }
    @media (max-width: 479.98px) {
      .posicao {
        display: none;
      }
      .foto-mentor:not(.foto-grande) {
        width: 48px;
        height: 48px;
        font-size: 17px;
      }
    }
    .contador {
      color: var(--color-abeto-2);
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
    }
    .botao-pequeno:has(input:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    /* O rodapé da janela numa linha só, também no celular (o formulário é longo, e três botões
       empilhados tomavam um quarto da tela): Apagar à esquerda, Fechar e Salvar à direita. */
    .rodape-dialogo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .rodape-aviso {
      flex: 1 0 100%;
      margin: 0 0 4px;
    }
    .rodape-dialogo .botao-secundario {
      margin-left: auto;
    }
    @media (max-width: 639.98px) {
      .rodape-dialogo > * {
        min-height: 52px;
        padding-inline: 14px;
      }
      .rodape-dialogo .botao-secundario,
      .rodape-dialogo .botao-primario {
        min-width: 0;
        flex: 1 1 0;
      }
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-conteudos-abas atual="mentores" />
      <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p class="rotulo text-brasa-escura">Portal do Líder</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Mentores</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            Quem ensina nos conteúdos. A foto e a mini bio aparecem em cada conteúdo; o perfil e a capa, na página do mentor. A ordem desta lista é a da página
            Mentores do portal: use as setas para mudar. O e-mail e a senha com que cada um entra no portal também ficam no cadastro.
          </p>
        </div>
        <button type="button" class="botao-primario w-full sm:w-auto" (click)="abrir(null)">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round" /></svg>
          Novo mentor
        </button>
      </div>

      @if (mentores.hasValue()) {
        <!-- Uma coluna só: subir e descer mexem na ordem de cima para baixo, como o líder vê. -->
        <ol class="mt-8 grid max-w-3xl gap-3">
          @for (m of mentores.value(); track m.id; let i = $index, primeiro = $first, ultimo = $last) {
            <li class="linha-mentor">
              <button type="button" class="abrir-mentor" (click)="abrir(m)">
                <span class="posicao" aria-hidden="true">{{ i + 1 }}</span>
                <span class="foto-mentor" aria-hidden="true">
                  @if (m.foto) {
                    <img [src]="foto(m)" alt="" loading="lazy" [style.object-position]="m.foto.focoX + '% ' + m.foto.focoY + '%'" />
                  } @else {
                    {{ iniciais(m.nome) }}
                  }
                </span>
                <span class="min-w-0 flex-1">
                  <span class="nome-mentor block text-[17px] leading-snug font-semibold">{{ m.nome }}</span>
                  <span class="block truncate text-[13.5px] leading-snug text-abeto-2">{{ m.especialidade || m.miniBio || 'Sem especialidade ainda' }}</span>
                  <span class="mt-0.5 block text-[12.5px] font-semibold text-abeto-2">{{ nosConteudos(m) }}{{ m.capa ? ' · com capa' : '' }}</span>
                  @if (m.acesso; as a) {
                    <span class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] font-semibold">
                      <span class="rounded-full px-2 py-0.5 {{ etiquetas[a.situacao].classe }}">{{ etiquetas[a.situacao].texto }}</span>
                      @if (a.situacao === 'ATIVO' && a.esperando) {
                        <span class="text-abeto-2">{{ a.esperando === 1 ? '1 pergunta esperando' : (a.esperando | number) + ' perguntas esperando' }}</span>
                      }
                    </span>
                  }
                  <span class="sr-only">, {{ i + 1 }}º na página Mentores. Editar.</span>
                </span>
              </button>
              <span class="controles">
                <button type="button" class="botao-icone" [attr.data-mentor]="m.id" data-acao="subir" [disabled]="primeiro" (click)="mover(i, -1)" [attr.aria-label]="'Subir ' + m.nome">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 15l6-6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </button>
                <button type="button" class="botao-icone" [attr.data-mentor]="m.id" data-acao="descer" [disabled]="ultimo" (click)="mover(i, 1)" [attr.aria-label]="'Descer ' + m.nome">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </button>
              </span>
            </li>
          } @empty {
            <li class="bloco text-[15px] text-abeto-2">Nenhum mentor ainda. O catálogo de exemplo traz os mentores dos conteúdos dele.</li>
          }
        </ol>
        @if (erroDaOrdem(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
      } @else if (mentores.error()) {
        <div class="bloco mt-8" role="alert">
          <p class="font-semibold">Não deu para carregar os mentores.</p>
          <button type="button" class="botao-pequeno mt-3" (click)="mentores.reload()">Tentar de novo</button>
        </div>
      } @else {
        <div class="mt-10 grid place-items-center py-16" aria-busy="true">
          <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
          <span class="sr-only">Carregando os mentores…</span>
        </div>
      }
      <p class="sr-only" aria-live="polite">{{ aviso() }}</p>
    </main>

    <dialog #dialogo class="dialogo dialogo-largo dialogo-medio" aria-labelledby="titulo-mentor" (close)="fechou()">
      <form class="flex h-full flex-col" (submit)="$event.preventDefault(); salvar()">
        <div class="relative min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-4 sm:px-7 sm:pt-7">
          <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="titulo-mentor" class="display text-[26px] leading-tight font-bold">{{ editando() ? 'Editar mentor' : 'Novo mentor' }}</h2>
            @if (editando(); as m) {
              @if (m.conteudos > 0) {
                <a class="text-[14px] font-semibold underline underline-offset-4" [routerLink]="paginaNoPortal(m)" target="_blank" rel="noopener"
                  >Ver a página no portal<span class="sr-only"> (abre em outra aba)</span></a
                >
              }
            }
          </div>

          @if (editando(); as m) {
            <div class="mt-5 flex items-center gap-4">
              <span class="foto-mentor foto-grande" aria-hidden="true">
                @if (m.foto) {
                  <img [src]="foto(m)" alt="" [style.object-position]="m.foto.focoX + '% ' + m.foto.focoY + '%'" />
                } @else {
                  {{ iniciais(m.nome) }}
                }
              </span>
              <div class="flex flex-col gap-2">
                <label class="botao-pequeno cursor-pointer" [class.opacity-50]="enviandoFoto()">
                  <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" [disabled]="enviandoFoto()" (change)="enviarFoto($event)" />
                  {{ enviandoFoto() ? 'Enviando…' : m.foto ? 'Trocar a foto' : 'Escolher a foto' }}
                </label>
                @if (m.foto) {
                  <button type="button" class="botao-pequeno perigo" (click)="removerFoto()">Tirar a foto</button>
                }
              </div>
            </div>
            <p class="ajuda mt-2">Uma foto de rosto, de pelo menos 400 × 400 pixels. Aparece nos conteúdos, no cartão da página Mentores e na capa montada.</p>
          }

          <label for="nome-mentor" class="campo-rotulo mt-5">Nome</label>
          <input #campoNome id="nome-mentor" class="campo" maxlength="120" autocomplete="off" [value]="dados().nome" (input)="alterar({ nome: campoNome.value })" />

          <app-mentor-acesso class="mt-5" [mentor]="editando()" (mudou)="mudou($event)" />

          <label for="especialidade-mentor" class="campo-rotulo mt-6">Especialidade <span class="font-normal text-abeto-2">(opcional)</span></label>
          <input
            #campoEspecialidade
            id="especialidade-mentor"
            class="campo"
            maxlength="80"
            autocomplete="off"
            placeholder="Ex.: Liderança de alta performance"
            aria-describedby="ajuda-especialidade"
            [value]="dados().especialidade"
            (input)="alterar({ especialidade: campoEspecialidade.value })"
          />
          <p id="ajuda-especialidade" class="ajuda mt-1">Uma linha curta: aparece no cartão e embaixo do nome.</p>

          <label for="mini-bio-mentor" class="campo-rotulo mt-4">Mini bio</label>
          <textarea
            #campoMiniBio
            id="mini-bio-mentor"
            class="area"
            rows="3"
            maxlength="400"
            placeholder="Ex.: 20 anos formando líderes em empresas de varejo."
            aria-describedby="ajuda-mini-bio"
            [value]="dados().miniBio"
            (input)="alterar({ miniBio: campoMiniBio.value })"
          ></textarea>
          <p id="ajuda-mini-bio" class="ajuda mt-1">Aparece nos detalhes de cada conteúdo, em "Quem ensina".</p>

          <h3 class="mt-7 border-t border-linha pt-6 text-[16px] leading-snug font-semibold">Página no portal</h3>
          <p class="ajuda mt-1">O que aparece quando alguém abre o mentor na página Mentores.</p>

          <label for="frase-mentor" class="campo-rotulo mt-4">Frase em destaque <span class="font-normal text-abeto-2">(opcional)</span></label>
          <input
            #campoFrase
            id="frase-mentor"
            class="campo"
            maxlength="200"
            autocomplete="off"
            placeholder="Ex.: Liderar é fazer o time crescer sem você."
            aria-describedby="ajuda-frase"
            [value]="dados().frase"
            (input)="alterar({ frase: campoFrase.value })"
          />
          <p id="ajuda-frase" class="ajuda mt-1">Vai na capa, entre aspas (não precisa digitá-las).</p>

          <div class="mt-4 flex items-end justify-between gap-3">
            <label for="bio-mentor" class="campo-rotulo">Bio completa <span class="font-normal text-abeto-2">(opcional)</span></label>
            <span class="contador mb-1.5" aria-hidden="true">{{ dados().bio.length }}/2000</span>
          </div>
          <textarea
            #campoBio
            id="bio-mentor"
            class="area"
            rows="7"
            maxlength="2000"
            placeholder="A trajetória, o que ensina e para quem. Deixe uma linha em branco entre os parágrafos."
            aria-describedby="ajuda-bio"
            [value]="dados().bio"
            (input)="alterar({ bio: campoBio.value })"
          ></textarea>
          <p id="ajuda-bio" class="ajuda mt-1">É o "Sobre" da página. Sem ela, o portal usa a mini bio.</p>

          <fieldset class="mt-5">
            <legend class="campo-rotulo">Links <span class="font-normal text-abeto-2">(opcionais)</span></legend>
            <p id="ajuda-links" class="ajuda">Abrem numa aba nova. Cole o endereço inteiro ou escreva sem o https://; no Instagram, basta o &#64;.</p>
            <div class="mt-2 grid gap-3 sm:grid-cols-3">
              <label class="block">
                <span class="campo-rotulo">LinkedIn</span>
                <input
                  #campoLinkedin
                  class="campo"
                  maxlength="300"
                  inputmode="url"
                  autocapitalize="off"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="linkedin.com/in/…"
                  aria-describedby="ajuda-links"
                  [value]="dados().linkedin"
                  (input)="alterar({ linkedin: campoLinkedin.value })"
                />
              </label>
              <label class="block">
                <span class="campo-rotulo">Instagram</span>
                <!-- O teclado de e-mail já traz o @ e o ponto na primeira tela do celular. -->
                <input
                  #campoInstagram
                  class="campo"
                  maxlength="300"
                  inputmode="email"
                  autocapitalize="off"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="&#64;perfil"
                  aria-describedby="ajuda-links"
                  [value]="dados().instagram"
                  (input)="alterar({ instagram: campoInstagram.value })"
                />
              </label>
              <label class="block">
                <span class="campo-rotulo">Site</span>
                <input
                  #campoSite
                  class="campo"
                  maxlength="300"
                  inputmode="url"
                  autocapitalize="off"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="seusite.com.br"
                  aria-describedby="ajuda-links"
                  [value]="dados().site"
                  (input)="alterar({ site: campoSite.value })"
                />
              </label>
            </div>
          </fieldset>

          @if (editando(); as m) {
            <app-mentor-capa [mentor]="m" [nome]="dados().nome" (mudou)="mudou($event)" />
          } @else {
            <p class="aviso-falta mt-6">Crie o mentor para escolher a foto e a capa.</p>
          }

        </div>
        <!-- O aviso de criado e o erro de salvar ficam no rodapé, junto do botão (o formulário é
             longo: no fim dele, a pessoa não veria). -->
        <div class="rodape-dialogo border-t border-linha px-5 py-4 sm:px-7">
          @if (erro(); as e) {
            <p class="erro-campo rodape-aviso" role="alert">{{ e }}</p>
          } @else if (criado()) {
            <p class="rodape-aviso text-[14px] font-semibold text-[#17714A]" role="status">Mentor criado. Se quiser, escolha agora a foto e a capa.</p>
          }
          @if (editando(); as m) {
            <button type="button" class="botao-pequeno perigo" [disabled]="salvando()" (click)="apagar(m)">Apagar</button>
          }
          <button type="button" class="botao-secundario" (click)="dialogo.close()">Fechar</button>
          <button type="submit" class="botao-primario" [disabled]="salvando()">{{ salvando() ? 'Salvando…' : editando() ? 'Salvar' : 'Criar' }}</button>
        </div>
      </form>
    </dialog>
  `,
})
export class MentoresPagina {
  private readonly api = inject(ConteudosApi);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  private readonly acesso = viewChild.required(MentorAcesso);

  protected readonly etiquetas = ETIQUETAS_DO_ACESSO;
  protected readonly mentores = resource({ loader: () => this.api.mentores() });
  protected readonly editando = signal<MentorResumo | null>(null);
  protected readonly dados = signal<DadosDoMentor>(VAZIO);
  protected readonly salvando = signal(false);
  protected readonly enviandoFoto = signal(false);
  protected readonly criado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly erroDaOrdem = signal<string | null>(null);
  /** O que o leitor de tela ouve depois de mexer na ordem. */
  protected readonly aviso = signal('');
  protected readonly total = computed(() => (this.mentores.hasValue() ? this.mentores.value().length : 0));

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

  protected foto(m: MentorResumo): string {
    return m.foto ? urlDaImagem(m.foto, 240) : '';
  }

  protected iniciais(nome: string): string {
    const partes = nome.trim().split(/\s+/);
    return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
  }

  protected nosConteudos(m: MentorResumo): string {
    return m.conteudos === 0 ? 'Em nenhum conteúdo' : m.conteudos === 1 ? 'Em 1 conteúdo' : `Em ${m.conteudos} conteúdos`;
  }

  protected paginaNoPortal(m: MentorResumo): string[] {
    return rotaDoMentor({ id: String(m.id), nome: m.nome });
  }

  protected alterar(parte: Partial<DadosDoMentor>): void {
    this.dados.update((d) => ({ ...d, ...parte }));
  }

  protected abrir(m: MentorResumo | null): void {
    this.editando.set(m);
    this.dados.set(m ? dadosDe(m) : VAZIO);
    this.erro.set(null);
    this.criado.set(false);
    this.acesso().abrir(m);
    this.dialogo().nativeElement.showModal();
  }

  protected fechou(): void {
    this.criado.set(false);
    this.acesso().esquecer();
  }

  protected async salvar(): Promise<void> {
    const dados = limpos(this.dados());
    if (!dados.nome) {
      this.erro.set('Escreva o nome.');
      return;
    }
    this.erro.set(null);
    if (!this.acesso().valido()) return;
    const acesso = this.acesso().pedido();
    this.salvando.set(true);
    this.erro.set(null);
    try {
      const m = this.editando();
      const salvo = m ? await this.api.salvarMentor(m.id, dados, acesso) : await this.api.criarMentor(dados, acesso);
      this.mentores.reload();
      this.editando.set(salvo);
      this.dados.set(dadosDe(salvo));
      const entregar = this.acesso().salvou(salvo, acesso);
      // Fica aberto para a foto e a capa (criado) ou para entregar a senha nova.
      this.criado.set(!m);
      if (m && !entregar) this.dialogo().nativeElement.close();
    } catch (e) {
      const p = problemaDe(e);
      if (this.acesso().mostrarErros(p.campos as { email?: string; senha?: string } | undefined)) return;
      this.erro.set(p.detail ?? 'Não deu para salvar. Tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }

  /** A foto ou a capa mudou (já salva): a janela e a lista mostram a nova. */
  protected mudou(m: MentorResumo): void {
    this.editando.set(m);
    this.mentores.reload();
  }

  protected async enviarFoto(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    const m = this.editando();
    if (!arquivo || !m) return;
    this.enviandoFoto.set(true);
    this.erro.set(null);
    try {
      const imagem = await prepararImagem(arquivo, [240, 640], { largura: 400, altura: 400 });
      URL.revokeObjectURL(imagem.url);
      this.mudou(await this.api.enviarFotoDoMentor(m.id, imagem.tamanhos, 50, 35));
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : (problemaDe(e).detail ?? 'Não deu para enviar a foto.'));
    } finally {
      this.enviandoFoto.set(false);
    }
  }

  protected async removerFoto(): Promise<void> {
    const m = this.editando();
    if (!m) return;
    try {
      this.mudou(await this.api.removerFotoDoMentor(m.id));
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para tirar a foto.');
    }
  }

  protected async apagar(m: MentorResumo): Promise<void> {
    const acesso = m.acesso?.email ? ' O acesso ao portal e ao aplicativo também acaba.' : '';
    if (!confirm(`Apagar ${m.nome}?${acesso}`)) return;
    this.salvando.set(true);
    try {
      await this.api.apagarMentor(m.id);
      this.dialogo().nativeElement.close();
      this.mentores.reload();
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para apagar.');
    } finally {
      this.salvando.set(false);
    }
  }

  // ---------------------------------------------------------------- a ordem

  /**
   * Troca o mentor de lugar na hora (a lista não espera o servidor) e guarda a ordem um pouco depois
   * do último toque. O foco segue com o mentor: no mesmo botão ou, na ponta, no outro.
   */
  protected mover(i: number, passo: number): void {
    if (!this.mentores.hasValue()) return;
    const lista = this.mentores.value();
    const j = i + passo;
    if (j < 0 || j >= lista.length) return;
    const m = lista[i];
    const nova = [...lista];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    this.mentores.set(nova);
    this.erroDaOrdem.set(null);
    this.aviso.set(`${m.nome} foi para a posição ${j + 1}.`);
    afterNextRender(
      {
        write: () => {
          const mesmo = this.botao(m.id, passo < 0 ? 'subir' : 'descer');
          (mesmo && !mesmo.disabled ? mesmo : this.botao(m.id, passo < 0 ? 'descer' : 'subir'))?.focus();
        },
      },
      { injector: this.injector },
    );
    if (this.relogioDaOrdem) clearTimeout(this.relogioDaOrdem);
    this.relogioDaOrdem = setTimeout(() => this.guardarOrdem(), ESPERA_DA_ORDEM);
  }

  private guardarOrdem(): void {
    this.relogioDaOrdem = null;
    if (!this.mentores.hasValue()) return;
    const ids = this.mentores.value().map((m) => m.id);
    this.fila = this.fila.then(async () => {
      try {
        await this.api.ordenarMentores(ids);
      } catch (e) {
        this.erroDaOrdem.set(problemaDe(e).detail ?? 'Não deu para guardar a nova ordem. A lista voltou para a última que foi salva.');
        this.mentores.reload();
      }
    });
  }

  private botao(id: number, acao: string): HTMLButtonElement | null {
    return this.host.nativeElement.querySelector<HTMLButtonElement>(`[data-mentor="${id}"][data-acao="${acao}"]`);
  }
}

function dadosDe(m: MentorResumo): DadosDoMentor {
  return {
    nome: m.nome,
    miniBio: m.miniBio,
    especialidade: m.especialidade,
    bio: m.bio,
    frase: m.frase,
    linkedin: m.linkedin,
    instagram: m.instagram,
    site: m.site,
  };
}

function limpos(d: DadosDoMentor): DadosDoMentor {
  return {
    nome: d.nome.trim(),
    miniBio: d.miniBio.trim(),
    especialidade: d.especialidade.trim(),
    bio: d.bio.trim(),
    frase: d.frase.trim(),
    linkedin: d.linkedin.trim(),
    instagram: d.instagram.trim(),
    site: d.site.trim(),
  };
}
