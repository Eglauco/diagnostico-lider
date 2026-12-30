import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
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

import { Aula, aulasDe, Titulo, umVideoSo } from '../catalogo';
import { FormularioDaPergunta } from '../comunidade/formulario-da-pergunta';
import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';

/**
 * "Perguntar a {nome}", da página do mentor (?perguntar=1): a pessoa escolhe a aula (começa na que ela está vendo) e
 * escreve no mesmo formulário das aulas, que cuida de para quem é a pergunta e de quem vê o nome. A pergunta fica na
 * aula, como as feitas durante o vídeo. No computador, uma janela no meio da tela; no celular, a tela inteira.
 */
@Component({
  selector: 'app-perguntar-ao-mentor',
  imports: [FormularioDaPergunta, Icone, RouterLink],
  template: `
    <dialog
      #dialogo
      class="janela"
      aria-labelledby="perguntar-titulo"
      (close)="fechouODialogo()"
      (click)="fecharPeloFundo($event)"
    >
      <div class="painel">
        <header class="barra">
          <h2 id="perguntar-titulo" class="barra-titulo">Perguntar a {{ nome() }}</h2>
          <button type="button" class="redondo" aria-label="Fechar" (click)="fechar()">
            <app-icone nome="fechar" [tamanho]="24" />
          </button>
        </header>
        <div class="corpo">
          <div class="qual">
            @if (conteudos().length > 1) {
              <div>
                <label for="perguntar-conteudo">Conteúdo</label>
                <span class="seletor">
                  <select id="perguntar-conteudo" (change)="escolherConteudo($event)">
                    @for (t of conteudos(); track t.id) {
                      <option [value]="t.id" [selected]="t.id === conteudo()?.id">
                        {{ t.nome }}
                      </option>
                    }
                  </select>
                  <app-icone nome="seta-baixo" [tamanho]="20" />
                </span>
              </div>
            } @else if (conteudo(); as t) {
              <p class="so-um">
                Conteúdo: <b>{{ t.nome }}</b>
              </p>
            }
            @if (modulos().length) {
              <div>
                <label for="perguntar-aula">Aula</label>
                <span class="seletor">
                  <select id="perguntar-aula" (change)="escolherAula($event)">
                    @for (m of modulos(); track m.numero) {
                      <optgroup [label]="m.nome || 'Módulo ' + m.numero">
                        @for (a of m.aulas; track a.id) {
                          <option [value]="a.id" [selected]="a.id === aula()?.id">
                            {{ a.numero }}. {{ a.nome }}
                          </option>
                        }
                      </optgroup>
                    }
                  </select>
                  <app-icone nome="seta-baixo" [tamanho]="20" />
                </span>
              </div>
            }
          </div>
          @if (aula(); as a) {
            <app-formulario-da-pergunta
              [conteudo]="conteudo()!.id"
              [aula]="a.id"
              [mentorResponde]="true"
              [levarTexto]="true"
              (enviou)="enviou()"
            />
          }
          @if (enviada()) {
            <a #minhas class="minhas" routerLink="/portal-lider/minhas-perguntas"
              >Ver as minhas perguntas</a
            >
          }
        </div>
      </div>
    </dialog>
  `,
  styleUrl: '../comunidade/janela-de-escrever.css',
  styles: `
    .janela {
      font-family: var(--pl-fonte);
    }
    .barra {
      padding-left: 16px;
    }
    .barra-titulo {
      margin-left: 0;
    }
    .qual {
      display: grid;
      gap: 14px;
      margin-bottom: 20px;
    }
    label {
      display: block;
      margin-bottom: 8px;
      font-size: 16px;
      font-weight: 600;
    }
    .so-um {
      margin: 0;
      color: var(--pl-texto-2);
      font-size: 16px;
    }
    .so-um b {
      color: #fff;
    }
    .seletor {
      position: relative;
      display: block;
    }
    .seletor app-icone {
      position: absolute;
      top: 50%;
      right: 14px;
      transform: translateY(-50%);
      pointer-events: none;
    }
    select {
      width: 100%;
      min-height: 50px;
      padding: 0 44px 0 14px;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 12px;
      background: #131416;
      color: #fff;
      font: 500 16px/1.3 var(--pl-fonte);
      text-overflow: ellipsis;
      appearance: none;
      cursor: pointer;
    }
    select:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .minhas {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      color: #7fe3a7;
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
    }
    .minhas:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    @media (min-width: 64rem) {
      .barra {
        padding-left: 28px;
      }
      .corpo {
        padding-bottom: 24px;
      }
      .qual {
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      }
    }
  `,
})
export class PerguntarAoMentor {
  /** O primeiro nome do mentor. */
  readonly nome = input.required<string>();
  /** Os conteúdos dele que já dá para assistir. */
  /** Só os que a pessoa pode assistir. */
  readonly conteudos = input.required<Titulo[]>();
  /** O conteúdo que já vem escolhido (o que a pessoa está vendo ou o mais visto). */
  readonly inicial = input<Titulo | null>(null);
  readonly fechou = output<void>();

  private readonly estado = inject(PortalEstado);
  private readonly documento = inject(DOCUMENT);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly minhas = viewChild<ElementRef<HTMLElement>>('minhas');
  private readonly injetor = inject(Injector);

  protected readonly enviada = signal(false);
  protected readonly conteudo = linkedSignal<Titulo | null>(
    () => this.conteudos().find((t) => t.id === this.inicial()?.id) ?? this.conteudos()[0] ?? null,
  );
  /** A aula em que a pessoa parou; senão, a primeira. */
  protected readonly aula = linkedSignal<Titulo | null, Aula | null>({
    source: this.conteudo,
    computation: (t) => {
      if (!t) return null;
      const aulas = aulasDe(t);
      const parou = this.estado.progressoDe(t.id)?.aula;
      return aulas.find((a) => a.id === parou) ?? aulas[0] ?? null;
    },
  });
  /** Os módulos com as aulas, para o campo "Aula" (vazio no conteúdo de um vídeo só). */
  protected readonly modulos = computed(() => {
    const t = this.conteudo();
    if (!t || umVideoSo(t)) return [];
    return (t.modulos ?? []).filter((m) => m.aulas.length);
  });

  private readonly origem =
    this.documento.activeElement instanceof HTMLElement &&
    this.documento.activeElement !== this.documento.body
      ? this.documento.activeElement
      : null;
  private aberta = true;

  constructor() {
    const raiz = this.documento.documentElement;
    const antes = { overflow: raiz.style.overflow, calha: raiz.style.scrollbarGutter };
    raiz.style.overflow = 'hidden';
    raiz.style.scrollbarGutter = 'stable';
    inject(DestroyRef).onDestroy(() => {
      this.aberta = false;
      raiz.style.overflow = antes.overflow;
      raiz.style.scrollbarGutter = antes.calha;
      if (this.origem?.isConnected) this.origem.focus({ preventScroll: true });
    });
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected escolherConteudo(evento: Event): void {
    const id = (evento.target as HTMLSelectElement).value;
    this.enviada.set(false);
    this.conteudo.set(this.conteudos().find((t) => t.id === id) ?? null);
  }

  protected escolherAula(evento: Event): void {
    const id = (evento.target as HTMLSelectElement).value;
    const t = this.conteudo();
    this.enviada.set(false);
    this.aula.set(t ? (aulasDe(t).find((a) => a.id === id) ?? null) : null);
  }

  /** No celular, o recado de que a pergunta foi nasce embaixo do formulário: a janela desce até ele. */
  protected enviou(): void {
    this.enviada.set(true);
    afterNextRender(() => this.minhas()?.nativeElement.scrollIntoView({ block: 'nearest' }), {
      injector: this.injetor,
    });
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  protected fechouODialogo(): void {
    if (this.aberta) this.fechou.emit();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }
}
