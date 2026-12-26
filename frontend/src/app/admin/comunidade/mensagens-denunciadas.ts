import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';

import { numero, quando } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { MensagemDenunciada } from './dados-do-painel-da-comunidade';
import { PainelDaComunidade } from './painel-da-comunidade';

/**
 * As mensagens que quem denunciou marcou. Ficam fechadas: a equipe abre só para decidir, e cada abertura fica registrada
 * no servidor com o nome de quem abriu. Mostra as da pessoa denunciada e, para dar o contexto, as de quem denunciou (sem
 * dizer quem foi). Nada além do que foi marcado chega aqui.
 */
@Component({
  selector: 'app-mensagens-denunciadas',
  imports: [Icone],
  styleUrls: ['../conteudos/conteudos.css', './comunidade.css', './denuncias.css'],
  host: { class: 'block' },
  styles: `
    .guardadas {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 14px;
      margin-top: 10px;
    }
    .guardadas .botao-pequeno {
      background: #fff;
    }
    .conversa + .conversa {
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid var(--color-linha);
    }
    .conversa-nome {
      color: var(--color-abeto-2);
      font-size: 13px;
      font-weight: 700;
    }
    .falas {
      display: grid;
      gap: 8px;
      margin-top: 8px;
    }
    .falas li {
      max-width: 34rem;
      padding: 10px 14px;
      border-radius: 14px;
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    /* As da pessoa denunciada: a faixa ao lado e o nome dizem de quem é (a cor só ajuda). */
    .falas li.denunciada {
      box-shadow:
        inset 3px 0 0 var(--color-travada),
        inset 0 0 0 1px var(--color-linha);
    }
    .fala-de {
      display: flex;
      flex-wrap: wrap;
      gap: 0 10px;
      color: var(--color-abeto-2);
      font-size: 13px;
    }
    .fala-de strong {
      color: var(--color-abeto);
    }
    .fala {
      margin-top: 2px;
      font-size: 15.5px;
      line-height: 1.45;
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
  `,
  template: `
    <figure class="trecho">
      <figcaption>{{ legenda() }}</figcaption>
      @if (mensagens(); as lista) {
        <div class="mt-3 focavel" tabindex="-1" [id]="'mensagens-' + denuncia()">
          @for (c of conversas(); track c.numero) {
            <div class="conversa">
              @if (conversas().length > 1) {
                <p class="conversa-nome">Conversa {{ c.numero }} de {{ conversas().length }}</p>
              }
              <ol class="falas">
                @for (m of c.falas; track $index) {
                  <li [class.denunciada]="m.doDenunciado">
                    <p class="fala-de">
                      <strong>{{ m.doDenunciado ? nome() : 'Quem denunciou' }}</strong>
                      <span>{{ quando(m.em) }}</span>
                    </p>
                    <p class="fala">{{ m.texto }}</p>
                  </li>
                }
              </ol>
            </div>
          } @empty {
            <p class="ajuda">
              As mensagens desta denúncia já foram apagadas: elas ficam guardadas por 6 meses depois
              da decisão, ou por 3 anos num caso grave confirmado.
            </p>
          }
        </div>
        <button type="button" class="botao-texto mt-1" (click)="fechar()">
          Esconder {{ lista.length === 1 ? 'a mensagem' : 'as mensagens' }}
        </button>
      } @else {
        <div class="guardadas">
          <button
            type="button"
            class="botao-pequeno"
            [id]="'abrir-mensagens-' + denuncia()"
            [attr.aria-busy]="abrindo() || null"
            (click)="abrir()"
          >
            <app-icone nome="olho" [tamanho]="18" /> {{ abrindo() ? 'Abrindo…' : convite() }}
          </button>
          <p class="ajuda">Fica registrado que você abriu.</p>
        </div>
        @if (falha(); as f) {
          <p class="erro-campo" role="alert"><app-icone nome="alerta" [tamanho]="16" /> {{ f }}</p>
        }
      }
    </figure>
  `,
})
export class MensagensDenunciadas {
  /** O id da denúncia. */
  readonly denuncia = input.required<string>();
  /** Quantas mensagens foram marcadas. */
  readonly quantas = input(0);
  /** Quem foi denunciado. */
  readonly nome = input.required<string>();
  /** A pessoa denunciada excluiu a conta. */
  readonly saiu = input(false);

  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly quando = quando;
  protected readonly mensagens = signal<MensagemDenunciada[] | null>(null);
  protected readonly abrindo = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected readonly legenda = computed(() => {
    const n = this.quantas();
    const marcadas = n === 1 ? '1 marcada' : `${numero(n)} marcadas`;
    const quem = this.saiu() ? 'uma conta excluída' : this.nome();
    return `Mensagens trocadas com ${quem} · ${marcadas} por quem denunciou`;
  });
  protected readonly convite = computed(() => {
    const n = this.quantas();
    return n === 1 ? 'Ver a mensagem' : `Ver as ${numero(n)} mensagens`;
  });
  protected readonly conversas = computed(() => {
    const grupos = new Map<number, MensagemDenunciada[]>();
    for (const m of this.mensagens() ?? []) {
      grupos.set(m.conversa, [...(grupos.get(m.conversa) ?? []), m]);
    }
    return [...grupos].map(([n, falas]) => ({ numero: n, falas }));
  });

  protected async abrir(): Promise<void> {
    if (this.abrindo()) return;
    this.abrindo.set(true);
    this.falha.set(null);
    try {
      this.mensagens.set(await this.painel.abrirMensagens(this.denuncia()));
      this.focar(`mensagens-${this.denuncia()}`);
    } catch (e) {
      this.falha.set(
        falhaDe(e, 'Não deu para abrir as mensagens. Confira a internet e tente de novo.'),
      );
    } finally {
      this.abrindo.set(false);
    }
  }

  protected fechar(): void {
    this.mensagens.set(null);
    this.focar(`abrir-mensagens-${this.denuncia()}`);
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}
