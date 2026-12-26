import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { numero, quando } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { SeloTeste } from '../selos';
import {
  chaveDoItem,
  deTeste,
  espera,
  ItemDaFila,
  LIMITE_DA_RESPOSTA,
  PerguntaNaFila,
  pontoDoVideo,
} from './dados-do-painel-da-comunidade';
import { PainelDaComunidade } from './painel-da-comunidade';

/**
 * As perguntas de uma aula na fila. Sem resposta: a resposta que a equipe escreve (e assina) e, quando a aula tem
 * mais de uma pergunta, as caixas de quais ela cobre (todas marcadas de início); publicar manda o aviso a cada pessoa.
 * Quando o conteúdo tem mentor com acesso, dá para passar a pergunta para ele (a de uma conta de teste, só para o de demonstração).
 * Respondidas: a resposta publicada com a assinatura e, só na da equipe, o "Corrigir a resposta".
 */
@Component({
  selector: 'app-item-da-fila',
  imports: [Icone, NgTemplateOutlet, SeloTeste],
  styleUrls: ['../conteudos/conteudos.css', './comunidade.css', './fila.css'],
  host: { class: 'block' },
  template: `
    @let i = item();
    @let k = chave();
    <article class="caixa" [attr.aria-labelledby]="'titulo-' + k">
      @if (teste()) {
        <p class="detalhes mb-2">
          <app-selo-teste />
          @if (!i.resposta) {
            <span>De uma conta de teste: nenhum mentor de verdade recebe.</span>
          }
        </p>
      }
      @if (i.perguntas.length > 1) {
        <h4 [id]="'titulo-' + k" class="focavel text-[16.5px] leading-snug font-bold" tabindex="-1">
          {{ numero(i.perguntas.length) }} perguntas
          {{
            i.resposta
              ? 'parecidas'
              : !i.aula
                ? 'sobre a plataforma'
                : i.particular
                  ? 'à equipe'
                  : 'desta aula'
          }}
        </h4>
        @if (i.resposta) {
          <ul class="parecidas mt-3">
            @for (p of i.perguntas; track p.id) {
              <li>
                <p class="texto-pergunta">{{ p.texto }}</p>
                <ng-container
                  [ngTemplateOutlet]="detalhes"
                  [ngTemplateOutletContext]="{ $implicit: p }"
                />
              </li>
            }
          </ul>
        } @else {
          <fieldset class="mt-0.5">
            <legend class="ajuda">
              Marque as que esta resposta cobre: cada pessoa recebe o aviso quando você publicar.
            </legend>
            <ul class="parecidas mt-3">
              @for (p of i.perguntas; track p.id) {
                <li class="com-caixa">
                  <label class="escolher">
                    <input
                      type="checkbox"
                      [checked]="!desmarcadas().has(p.id)"
                      (change)="alternar(p.id, caixa.checked)"
                      #caixa
                    />
                    <span class="min-w-0">
                      <span class="texto-pergunta block">{{ p.texto }}</span>
                      <ng-container
                        [ngTemplateOutlet]="detalhes"
                        [ngTemplateOutletContext]="{ $implicit: p }"
                      />
                    </span>
                  </label>
                </li>
              }
            </ul>
          </fieldset>
        }
      } @else if (i.perguntas.length) {
        <h4 [id]="'titulo-' + k" class="texto-pergunta focavel" tabindex="-1">
          {{ i.perguntas[0].texto }}
        </h4>
        <ng-container
          [ngTemplateOutlet]="detalhes"
          [ngTemplateOutletContext]="{ $implicit: i.perguntas[0] }"
        />
      }

      @if (i.resposta; as r) {
        @if (corrigindo()) {
          <div class="compositor">
            <label [for]="'resposta-' + k" class="rotulo-campo">Corrigir a resposta</label>
            <textarea
              #campo
              [id]="'resposta-' + k"
              class="area resposta"
              rows="6"
              autocomplete="off"
              [attr.maxlength]="limite"
              [attr.aria-describedby]="'contador-' + k + (erro() ? ' erro-' + k : '')"
              [attr.aria-invalid]="erro() === 'texto' || null"
              [value]="texto()"
              (input)="escrever(campo.value)"
            ></textarea>
            <ng-container [ngTemplateOutlet]="sobOCampo" />
            <p class="ajuda mt-2">A correção fica no lugar da resposta, na aula.</p>
            <div class="botoes-da-resposta">
              <button
                type="button"
                class="botao-primario"
                [attr.aria-busy]="enviando() || null"
                (click)="salvarCorrecao()"
              >
                {{ enviando() ? 'Salvando…' : 'Salvar a correção' }}
              </button>
              <button type="button" class="botao-secundario" (click)="cancelarCorrecao()">
                Cancelar
              </button>
            </div>
          </div>
        } @else {
          <div class="resposta-dada">
            <p class="quem">
              <app-icone nome="selo" [tamanho]="18" />
              <span>
                {{ r.autor.nome }} · {{ quando(r.respondidaEm) }}
                @if (r.respondidaPor) {
                  <span class="escreveu">escrita por {{ r.respondidaPor }}</span>
                }
              </span>
            </p>
            <p class="texto-dado mt-1.5 text-[15.5px] leading-relaxed">{{ r.texto }}</p>
            <p class="destino">
              <app-icone [nome]="i.particular ? 'cadeado' : 'livro'" [tamanho]="16" />
              {{
                i.particular
                  ? 'Só quem perguntou vê'
                  : teste()
                    ? 'Guardada na aula, só para as contas de teste'
                    : 'Guardada na aula, para todos'
              }}
              @if (r.resolveu) {
                · resolveu a dúvida de {{ numero(r.resolveu) }}
                {{ r.resolveu === 1 ? 'pessoa' : 'pessoas' }}
              }
            </p>
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            @if (r.podeCorrigir) {
              <button
                type="button"
                class="botao-pequeno"
                [id]="'corrigir-' + k"
                (click)="corrigir()"
              >
                <app-icone nome="lapis" [tamanho]="18" /> Corrigir a resposta
              </button>
            } @else {
              <p class="ajuda">Só o mentor corrige a resposta dele.</p>
            }
            <p class="ajuda" role="status">{{ salva() ? 'Correção salva.' : '' }}</p>
          </div>
        }
      } @else {
        <div class="compositor">
          <label [for]="'resposta-' + k" class="rotulo-campo">Sua resposta</label>
          <textarea
            #campo
            [id]="'resposta-' + k"
            class="area resposta"
            rows="6"
            autocomplete="off"
            autocapitalize="sentences"
            [attr.maxlength]="limite"
            [attr.aria-describedby]="'dica-' + k + ' contador-' + k + (erro() ? ' erro-' + k : '')"
            [attr.aria-invalid]="erro() === 'texto' || null"
            [value]="texto()"
            (input)="escrever(campo.value)"
          ></textarea>
          <ng-container [ngTemplateOutlet]="sobOCampo" />
          <p [id]="'dica-' + k" class="ajuda mt-2">
            {{
              i.particular
                ? 'Só quem perguntou vê esta resposta, assinada como Equipe da plataforma.'
                : teste()
                  ? 'Só as contas de teste veem esta resposta na aula, assinada como Equipe da plataforma.'
                  : 'A resposta fica na aula para todos, assinada como Equipe da plataforma.'
            }}
          </p>
          @if (i.perguntas.length > 1) {
            <p class="ajuda mt-1" aria-live="polite">
              Esta resposta cobre {{ numero(marcadas().length) }} de
              {{ numero(i.perguntas.length) }} perguntas.
            </p>
          }
          <button
            type="button"
            class="botao-primario publicar"
            [attr.aria-busy]="enviando() || null"
            (click)="publicarResposta()"
          >
            {{
              enviando() ? 'Publicando…' : i.particular ? 'Enviar resposta' : 'Publicar resposta'
            }}
          </button>
          @if (i.daEquipe && i.aula && i.mentores.length && i.perguntas.length) {
            <div class="passar">
              <p class="ajuda">
                É sobre o conteúdo da aula? {{ i.mentores.join(' e ') }} pode responder.
              </p>
              @for (p of i.perguntas; track p.id) {
                <button
                  type="button"
                  class="botao-pequeno"
                  [disabled]="passando() !== null"
                  [attr.aria-label]="
                    i.perguntas.length > 1 ? 'Passar para o mentor: ' + p.texto : null
                  "
                  (click)="passar(p.id)"
                >
                  {{
                    passando() === p.id
                      ? 'Passando…'
                      : i.perguntas.length > 1
                        ? 'Passar para o mentor: “' + comeco(p.texto) + '”'
                        : 'Passar para o mentor'
                  }}
                </button>
              }
              @if (erroAoPassar(); as e) {
                <p class="erro-campo" role="alert">
                  <app-icone nome="alerta" [tamanho]="16" /> {{ e }}
                </p>
              }
            </div>
          }
        </div>
      }
    </article>

    <ng-template #sobOCampo>
      <div class="sob-o-campo">
        @if (erro(); as e) {
          <p [id]="'erro-' + chave()" class="erro-campo" role="alert">
            <app-icone nome="alerta" [tamanho]="16" /> {{ mensagem() }}
          </p>
        }
        <span [id]="'contador-' + chave()" class="contador"
          >{{ numero(texto().length) }} de {{ numero(limite)
          }}<span class="sr-only"> caracteres</span></span
        >
      </div>
    </ng-template>

    <ng-template #detalhes let-p>
      <span class="detalhes mt-1.5">
        @if (p.autor; as a) {
          <span class="com-icone autor-da-pergunta">
            <app-icone nome="pessoa" [tamanho]="16" /> {{ a.nome }}
            @if (a.email) {
              <span class="email-do-autor">{{ a.email }}</span>
            }
          </span>
        }
        <span>{{ quando(p.criadoEm) }}</span>
        @if (!item().resposta) {
          <span class="espera">{{ espera(p.chegouEm) }}</span>
        }
        @if (p.passadaPor) {
          <span>Passada por {{ p.passadaPor }}</span>
        }
        @if (p.noVideo !== null && p.noVideo !== undefined) {
          <span class="com-icone"
            ><app-icone nome="play" [tamanho]="12" /> no vídeo {{ ponto(p.noVideo) }}</span
          >
        }
        @if (!item().particular) {
          <span class="com-icone">
            <app-icone nome="pessoas" [tamanho]="16" />
            <span aria-hidden="true">Eu também ({{ numero(p.euTambem) }})</span>
            <span class="sr-only"
              >{{
                p.euTambem === 1 ? '1 pessoa marcou' : numero(p.euTambem) + ' pessoas marcaram'
              }}
              Eu também</span
            >
          </span>
        }
      </span>
      @if (p.antes.length) {
        <details class="antes">
          <summary>Continua uma conversa: ver o que veio antes</summary>
          @for (x of p.antes; track $index) {
            <p class="antes-pergunta">{{ x.pergunta }}</p>
            @if (x.resposta) {
              <p class="antes-resposta">
                <strong>{{ x.autor?.nome }}:</strong> {{ x.resposta }}
              </p>
            }
          }
        </details>
      }
    </ng-template>
  `,
})
export class ItemDaFilaVista {
  readonly item = input.required<ItemDaFila>();
  /** Publicou a resposta (o item devolvido pelo servidor, com as perguntas que ela cobre). */
  readonly publicou = output<ItemDaFila>();
  /** Corrigiu a resposta (o item com o texto novo). */
  readonly corrigiu = output<ItemDaFila>();
  /** Passou uma pergunta para o mentor (o id dela). */
  readonly passou = output<string>();

  private readonly painel = inject(PainelDaComunidade);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');

  protected readonly ponto = pontoDoVideo;
  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly limite = LIMITE_DA_RESPOSTA;
  protected readonly espera = espera;

  protected readonly chave = computed(() =>
    chaveDoItem(this.item()).replace(/[^a-zA-Z0-9-]/g, '-'),
  );

  protected readonly teste = computed(() => deTeste(this.item()));

  /** O texto da resposta (ou da correção). Fica quando a fila é lida de novo. */
  protected readonly texto = signal('');
  /** As perguntas que a pessoa desmarcou (as novas entram marcadas). */
  protected readonly desmarcadas = signal<ReadonlySet<string>>(new Set());
  protected readonly marcadas = computed<PerguntaNaFila[]>(() =>
    this.item().perguntas.filter((p) => !this.desmarcadas().has(p.id)),
  );

  /** O que falta: o texto, uma pergunta marcada, ou o que o servidor disse. */
  protected readonly erro = signal<'texto' | 'perguntas' | 'servidor' | null>(null);
  private readonly falhaDoServidor = signal('');
  protected readonly mensagem = computed(() => {
    switch (this.erro()) {
      case 'texto':
        return this.item().resposta
          ? 'Escreva a resposta antes de salvar.'
          : 'Escreva a resposta antes de publicar.';
      case 'perguntas':
        return 'Marque ao menos uma pergunta para esta resposta.';
      case 'servidor':
        return this.falhaDoServidor();
      default:
        return '';
    }
  });
  protected readonly enviando = signal(false);
  protected readonly corrigindo = signal(false);
  protected readonly salva = signal(false);

  protected readonly passando = signal<string | null>(null);
  protected readonly erroAoPassar = signal<string | null>(null);

  protected comeco(texto: string): string {
    return texto.length > 48 ? `${texto.slice(0, 48).trimEnd()}…` : texto;
  }

  protected async passar(id: string): Promise<void> {
    if (this.passando()) return;
    this.passando.set(id);
    this.erroAoPassar.set(null);
    try {
      await this.painel.passarParaOMentor(id);
      this.passou.emit(id);
    } catch (e) {
      this.erroAoPassar.set(falhaDe(e, 'Não deu para passar agora. Tente de novo.'));
    } finally {
      this.passando.set(null);
    }
  }

  protected escrever(valor: string): void {
    this.texto.set(valor);
    if (valor.trim() && this.erro() === 'texto') this.erro.set(null);
  }

  protected alternar(id: string, marcada: boolean): void {
    this.desmarcadas.update((s) => {
      const n = new Set(s);
      if (marcada) n.delete(id);
      else n.add(id);
      return n;
    });
    if (marcada && this.erro() === 'perguntas') this.erro.set(null);
  }

  protected async publicarResposta(): Promise<void> {
    if (this.enviando()) return;
    const texto = this.texto().trim();
    const ids = this.marcadas().map((p) => p.id);
    if (!texto) {
      this.erro.set('texto');
      this.campo()?.nativeElement.focus();
      return;
    }
    if (!ids.length) {
      this.erro.set('perguntas');
      this.host.nativeElement.querySelector<HTMLInputElement>('.escolher input')?.focus();
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    try {
      const item = await this.painel.responder(ids, texto);
      this.texto.set('');
      this.desmarcadas.set(new Set());
      this.publicou.emit(item);
    } catch (e) {
      this.falhaDoServidor.set(
        falhaDe(
          e,
          'Não deu para publicar agora. A resposta continua no campo: tente de novo.',
          'texto',
        ),
      );
      this.erro.set('servidor');
    } finally {
      this.enviando.set(false);
    }
  }

  protected corrigir(): void {
    this.texto.set(this.item().resposta?.texto ?? '');
    this.erro.set(null);
    this.salva.set(false);
    this.corrigindo.set(true);
    afterNextRender(() => this.campo()?.nativeElement.focus(), { injector: this.injector });
  }

  protected cancelarCorrecao(): void {
    this.corrigindo.set(false);
    this.erro.set(null);
    this.focarCorrigir();
  }

  protected async salvarCorrecao(): Promise<void> {
    const id = this.item().resposta?.id;
    if (!id || this.enviando()) return;
    const texto = this.texto().trim();
    if (!texto) {
      this.erro.set('texto');
      this.campo()?.nativeElement.focus();
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    try {
      const item = await this.painel.corrigir(id, texto);
      this.corrigindo.set(false);
      this.salva.set(true);
      this.corrigiu.emit(item);
      this.focarCorrigir();
    } catch (e) {
      this.falhaDoServidor.set(
        falhaDe(
          e,
          'Não deu para salvar a correção. O texto continua no campo: tente de novo.',
          'texto',
        ),
      );
      this.erro.set('servidor');
    } finally {
      this.enviando.set(false);
    }
  }

  private focarCorrigir(): void {
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>(`#corrigir-${this.chave()}`)?.focus(),
      { injector: this.injector },
    );
  }
}
