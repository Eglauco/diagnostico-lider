import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  chaveDoItem,
  espera,
  ItemDaFila,
  LIMITE_DA_RESPOSTA,
  nomeDaAula,
  pontoDoVideo,
} from '../../compartilhado/fila-de-perguntas';
import { numero, quando } from '../../compartilhado/formatos';
import { armazenamento, vibrar } from '../../compartilhado/util';
import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { MenuDaPergunta } from '../comunidade/menu-da-pergunta';
import { MotivoDaDenuncia } from '../comunidade/motivos-da-denuncia';
import { Icone } from '../icone';
import { MentorDoPortal } from './mentor-do-portal';

/** O que o mentor começou a escrever fica no aparelho até ele publicar. */
const rascunhoDe = (chave: string) => `portal:rascunho-do-mentor:${chave}`;

/**
 * As perguntas de uma aula na tela do mentor. Sem resposta: as perguntas (quando há mais de uma, ele marca as que a mesma
 * resposta cobre), o campo com o rascunho guardado no aparelho e o "Passar para a equipe" em cada uma. Respondidas: a
 * resposta com a assinatura, quantas pessoas ela ajudou e o "Corrigir" da dele. Em toda pergunta, o ⋯ com o "Denunciar".
 */
@Component({
  selector: 'app-item-do-mentor',
  imports: [RouterLink, Icone, MenuDaPergunta],
  styleUrls: ['../jornada/jornada-base.css', './item-do-mentor.css'],
  host: { role: 'article', tabindex: '-1', '[attr.aria-labelledby]': "'aula-' + uid()" },
  template: `
    @let i = item();
    <h2 class="aula" [id]="'aula-' + uid()">{{ nomeDaAula(i.aula) }}</h2>
    @if (i.particular) {
      <p class="quantas">Particular: só quem perguntou vê a resposta.</p>
    }
    @if (varias()) {
      <p class="quantas">
        {{ numero(i.perguntas.length) }} perguntas.
        @if (!i.resposta) {
          Marque as que a mesma resposta cobre.
        }
      </p>
    }

    <ul>
      @for (p of i.perguntas; track p.id) {
        <li
          class="pergunta"
          [class.com-caixa]="varias() && !i.resposta"
          [class.pedida]="p.id === pedida()"
        >
          @if (varias() && !i.resposta) {
            <label class="marcar">
              <input
                type="checkbox"
                #caixa
                [checked]="marcadas().has(p.id)"
                (change)="alternar(p.id, caixa.checked)"
              />
              <span class="texto">{{ p.texto }}</span>
            </label>
          } @else {
            <p class="texto">{{ p.texto }}</p>
          }
          <app-menu-da-pergunta
            [pergunta]="p.id"
            (denunciou)="denunciou.emit({ id: p.id, motivo: $event })"
          />
          <div class="detalhes">
            @if (p.autor; as a) {
              <span
                >De <strong>{{ a.nome }}</strong></span
              >
            }
            <span [title]="quando(p.criadoEm)">{{
              i.resposta ? quando(p.criadoEm) : espera(p.chegouEm)
            }}</span>
            @if (p.euTambem) {
              <span
                ><strong>{{ numero(p.euTambem) }}</strong>
                {{ p.euTambem === 1 ? 'pessoa tem' : 'pessoas têm' }} a mesma dúvida</span
              >
            }
            @if (p.passadaPor) {
              <span>Passada por {{ p.passadaPor }}</span>
            }
            @if (i.aula; as aula) {
              <a
                class="ver"
                [routerLink]="['/portal-lider/assistir', aula.conteudo]"
                [queryParams]="{ aula: aula.id, em: p.noVideo }"
              >
                <app-icone nome="play" [tamanho]="14" />{{
                  p.noVideo === null ? 'Ver a aula' : 'Ver aos ' + ponto(p.noVideo)
                }}
              </a>
            }
            @if (!i.resposta && passando() !== p.id) {
              <button type="button" class="passar" [id]="'passar-' + p.id" (click)="pedir(p.id)">
                Passar para a equipe
              </button>
            }
          </div>
          @if (p.antes.length) {
            <details class="antes" [open]="i.perguntas.length === 1">
              <summary>A dúvida continua: ver a conversa</summary>
              @for (x of p.antes; track $index) {
                <p class="antes-pergunta">{{ x.pergunta }}</p>
                @if (x.resposta) {
                  <p>{{ x.autor?.nome }}: {{ x.resposta }}</p>
                }
              }
            </details>
          }
          @if (passando() === p.id) {
            <div class="confirmar" role="group" aria-label="Passar para a equipe">
              <p>
                A equipe da plataforma responde no seu lugar e a pergunta sai da sua lista. Bom para
                dúvidas de acesso, certificado ou vídeo.
              </p>
              <div class="botoes">
                <button
                  type="button"
                  class="j-botao j-botao-verde"
                  [attr.aria-disabled]="enviando() || null"
                  (click)="passar(p.id)"
                >
                  {{ enviando() ? 'Passando…' : 'Passar para a equipe' }}
                </button>
                <button type="button" class="j-botao j-botao-cinza" (click)="desistir(p.id)">
                  Ficar com ela
                </button>
              </div>
            </div>
          }
        </li>
      }
    </ul>

    @if (i.resposta; as r) {
      @if (!corrigindo()) {
        <div class="resposta" [class.pedida]="r.id === respostaPedida()">
          <p class="assina">
            <b>{{ r.podeCorrigir ? 'Sua resposta' : r.autor.nome }}</b> · {{ quando(r.respondidaEm)
            }}{{ r.editadaEm ? ' · corrigida' : '' }}
          </p>
          <p class="dita">{{ r.texto }}</p>
          @if (r.resolveu) {
            <p class="resolveu">
              <app-icone nome="polegar" [tamanho]="18" />Resolveu a dúvida de
              {{ numero(r.resolveu) }} {{ r.resolveu === 1 ? 'pessoa' : 'pessoas' }}
            </p>
          }
        </div>
        @if (r.podeCorrigir) {
          <div class="botoes">
            <button type="button" class="j-botao j-botao-cinza corrigir" (click)="corrigir()">
              <app-icone nome="lapis" [tamanho]="18" />Corrigir a resposta
            </button>
          </div>
        }
        <p class="nota" role="status">{{ salva() ? 'Correção salva na aula.' : '' }}</p>
      }
    }

    @if (!i.resposta || corrigindo()) {
      <form class="compor" novalidate (submit)="enviar($event)">
        <label [for]="'resposta-' + uid()">{{
          corrigindo() ? 'Corrigir a resposta' : 'Sua resposta'
        }}</label>
        <textarea
          #campo
          [id]="'resposta-' + uid()"
          rows="4"
          autocapitalize="sentences"
          [attr.maxlength]="limite"
          [attr.aria-invalid]="faltaTexto() || null"
          [attr.aria-describedby]="'conta-' + uid() + (erro() ? ' erro-' + uid() : '')"
          [value]="texto()"
          (input)="escrever(campo.value)"
        ></textarea>
        <div class="sob">
          @if (erro(); as e) {
            <p class="erro" [id]="'erro-' + uid()" role="alert">
              <app-icone nome="alerta" [tamanho]="16" />{{ e }}
            </p>
          }
          <span class="conta" [id]="'conta-' + uid()"
            >{{ numero(texto().length) }} de {{ numero(limite)
            }}<span class="sr-only"> caracteres</span></span
          >
        </div>
        <p class="nota">
          {{
            corrigindo()
              ? i.particular
                ? 'A correção fica no lugar da resposta.'
                : 'A correção fica no lugar da resposta, na aula.'
              : i.particular
                ? 'Só quem perguntou vê a sua resposta, com o seu nome e a sua foto.'
                : 'A resposta fica na aula para todos, com o seu nome e a sua foto. Quem perguntou recebe o aviso.'
          }}
        </p>
        <div class="botoes">
          <button
            type="submit"
            class="j-botao j-botao-verde"
            [attr.aria-disabled]="enviando() || null"
          >
            @if (corrigindo()) {
              {{ enviando() ? 'Salvando…' : 'Salvar a correção' }}
            } @else {
              {{ enviando() ? 'Publicando…' : rotuloDePublicar() }}
            }
          </button>
          @if (corrigindo()) {
            <button type="button" class="j-botao j-botao-cinza" (click)="cancelar()">
              Cancelar
            </button>
          }
        </div>
      </form>
    }
  `,
})
export class ItemDoMentor {
  readonly item = input.required<ItemDaFila>();
  /** A pergunta (ou a resposta) do link do aviso: fica em destaque. */
  readonly pedida = input<string | null>(null);
  readonly respostaPedida = input<string | null>(null);
  /** Publicou a resposta: o item respondido. */
  readonly publicou = output<ItemDaFila>();
  readonly corrigiu = output<ItemDaFila>();
  /** Passou uma pergunta para a equipe (o id dela). */
  readonly passou = output<string>();
  /** Denunciou uma pergunta: ela sai da fila dele, e a equipe revê. */
  readonly denunciou = output<{ id: string; motivo: MotivoDaDenuncia }>();

  private readonly mentor = inject(MentorDoPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');

  protected readonly nomeDaAula = nomeDaAula;
  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly espera = espera;
  protected readonly ponto = pontoDoVideo;
  protected readonly limite = LIMITE_DA_RESPOSTA;

  private readonly chave = computed(() => chaveDoItem(this.item()));
  protected readonly uid = computed(() => this.chave().replace(/[^a-zA-Z0-9-]/g, '-'));
  protected readonly varias = computed(() => this.item().perguntas.length > 1);

  /** O rascunho deste aparelho (só para perguntas sem resposta). */
  protected readonly texto = linkedSignal<string, string>({
    source: this.chave,
    computation: (chave) => armazenamento.ler<string>(rascunhoDe(chave)) ?? '',
  });
  /**
   * As perguntas que a resposta cobre. Com uma só, é ela. Com várias, a do aviso ou a primeira já vem marcada: publicar
   * para todas é uma escolha, porque dúvidas da mesma aula podem ser bem diferentes.
   */
  protected readonly marcadas = linkedSignal<string, ReadonlySet<string>>({
    source: computed(() =>
      this.item()
        .perguntas.map((p) => p.id)
        .join(),
    ),
    computation: (_, antes) => {
      const ids = this.item().perguntas.map((p) => p.id);
      const ficam = [...(antes?.value ?? [])].filter((id) => ids.includes(id));
      if (ficam.length) return new Set(ficam);
      const pedida = this.pedida();
      return new Set(pedida && ids.includes(pedida) ? [pedida] : ids.slice(0, 1));
    },
  });

  protected readonly rotuloDePublicar = computed(() =>
    this.varias() && this.marcadas().size > 1
      ? `Publicar para ${numero(this.marcadas().size)} perguntas`
      : 'Publicar resposta',
  );

  protected readonly erro = signal<string | null>(null);
  protected readonly faltaTexto = signal(false);
  protected readonly enviando = signal(false);
  protected readonly corrigindo = signal(false);
  protected readonly salva = signal(false);
  protected readonly passando = signal<string | null>(null);

  /** Leva a tela até este item (o link do aviso). */
  mostrar(): void {
    const alvo = this.host.nativeElement.querySelector('.pedida') ?? this.host.nativeElement;
    alvo.scrollIntoView({ block: 'center' });
    this.host.nativeElement.focus({ preventScroll: true });
  }

  protected escrever(valor: string): void {
    this.texto.set(valor);
    if (valor.trim()) {
      this.faltaTexto.set(false);
      this.erro.set(null);
    }
    if (this.corrigindo()) return;
    if (valor.trim()) armazenamento.gravar(rascunhoDe(this.chave()), valor);
    else armazenamento.remover(rascunhoDe(this.chave()));
  }

  protected alternar(id: string, marcada: boolean): void {
    this.marcadas.update((s) => {
      const n = new Set(s);
      if (marcada) n.add(id);
      else n.delete(id);
      return n;
    });
    this.erro.set(null);
  }

  protected async enviar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.enviando()) return;
    const texto = this.texto().trim();
    if (!texto) {
      this.faltaTexto.set(true);
      this.erro.set('Escreva a resposta antes.');
      this.campo()?.nativeElement.focus();
      return;
    }
    const ids = this.varias() ? [...this.marcadas()] : this.item().perguntas.map((p) => p.id);
    const resposta = this.item().resposta;
    if (!resposta && !ids.length) {
      this.erro.set('Marque ao menos uma pergunta para esta resposta.');
      return;
    }
    const rascunho = rascunhoDe(this.chave());
    this.enviando.set(true);
    this.erro.set(null);
    try {
      if (resposta) {
        const item = await this.mentor.corrigir(resposta.id, texto);
        this.corrigindo.set(false);
        this.salva.set(true);
        this.corrigiu.emit(item);
        this.focar('.corrigir');
      } else {
        const item = await this.mentor.responder(ids, texto);
        armazenamento.remover(rascunho);
        this.texto.set('');
        vibrar();
        this.publicou.emit(item);
      }
    } catch (e) {
      this.erro.set(
        falhaDe(e, 'Não deu para salvar agora. O texto continua no campo: tente de novo.', 'texto'),
      );
    } finally {
      this.enviando.set(false);
    }
  }

  protected corrigir(): void {
    this.texto.set(this.item().resposta?.texto ?? '');
    this.erro.set(null);
    this.salva.set(false);
    this.corrigindo.set(true);
    this.focar('textarea');
  }

  protected cancelar(): void {
    this.corrigindo.set(false);
    this.erro.set(null);
    this.focar('.corrigir');
  }

  protected pedir(id: string): void {
    this.erro.set(null);
    this.passando.set(id);
    this.focar('.confirmar .j-botao');
  }

  protected desistir(id: string): void {
    this.passando.set(null);
    this.focar(`#passar-${id}`);
  }

  protected async passar(id: string): Promise<void> {
    if (this.enviando()) return;
    this.enviando.set(true);
    try {
      await this.mentor.passar(id);
      this.passando.set(null);
      this.passou.emit(id);
    } catch (e) {
      this.passando.set(null);
      this.erro.set(falhaDe(e, 'Não deu para passar agora. Tente de novo.'));
    } finally {
      this.enviando.set(false);
    }
  }

  private focar(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
