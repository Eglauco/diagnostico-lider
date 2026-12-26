import {
  Component,
  computed,
  effect,
  inject,
  input,
  type OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { ABRIR_ESCREVER_DE_FORA } from '../comunidade/abrir-escrever';
import { ComunidadeDoPortal } from '../comunidade/comunidade-do-portal';
import { Icone } from '../icone';
import { Chave } from './chave';
import { diasParaCombinar, EscolherDia } from './escolher-dia';
import { Janela } from './janela';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { PorTerminar } from './por-terminar';
import { LIMITE_DO_COMO_FOI } from './regras-das-mensagens';
import { Subida } from './subida';
import type { Combinado, ComoFicou } from './tipos-das-mensagens';

const OPCOES = [
  { id: 'feito', nome: 'Fiz' },
  { id: 'ainda-nao', nome: 'Ainda não' },
  { id: 'remarcado', nome: 'Remarcar' },
] as const;

interface Escrito {
  como: Exclude<ComoFicou, 'desfeito'>;
  aconteceu: string;
  diferente: string;
}

/**
 * "Como foi?": o que aconteceu com o combinado. As três respostas têm o mesmo peso; contar os detalhes é opcional. Quem
 * fez pode levar a história para o mural, com o texto pronto para revisar.
 */
@Component({
  selector: 'app-como-foi',
  imports: [Icone, Janela, Subida, EscolherDia, Chave],
  template: `
    <app-janela titulo="Seu combinado" [ocupada]="enviando()" (fechou)="fechou.emit()">
      <app-subida
        class="curva"
        [ate]="como() === 'feito' ? 1 : 0.82"
        [largura]="440"
        [altura]="104"
        [ponto]="7.5"
        [animar]="true"
      />
      <h3 class="pergunta">Como foi?</h3>
      <p class="explica texto">{{ combinado().texto }}</p>
      <div class="opcoes" role="radiogroup" aria-label="Como foi?">
        @for (o of opcoes(); track o.id) {
          <label>
            <input
              type="radio"
              name="como-foi"
              [value]="o.id"
              [checked]="como() === o.id"
              (change)="escolher(o.id)"
            />
            @if (como() === o.id && o.id === 'feito') {
              <app-icone nome="ok" [tamanho]="18" [espessura]="2.4" />
            }
            {{ o.nome }}
          </label>
        }
      </div>

      @switch (como()) {
        @case ('remarcado') {
          <app-escolher-dia
            class="novo-dia"
            pergunta="Para quando?"
            [menos]="combinado().dia"
            [(dia)]="dia"
          />
        }
        @default {
          <label class="etiqueta" for="aconteceu"
            >{{ como() === 'feito' ? 'O que aconteceu?' : 'O que atrapalhou?' }}
            <span>Se quiser</span></label
          >
          <div class="campo">
            <textarea
              #aconteceuCampo
              id="aconteceu"
              rows="3"
              autocapitalize="sentences"
              [attr.maxlength]="limite"
              [value]="aconteceu()"
              (input)="aconteceu.set(aconteceuCampo.value)"
            ></textarea>
          </div>
          @if (como() === 'feito') {
            <label class="etiqueta" for="diferente"
              >O que você faria diferente? <span>Se quiser</span></label
            >
            <div class="campo">
              <textarea
                #diferenteCampo
                id="diferente"
                rows="2"
                autocapitalize="sentences"
                [attr.maxlength]="limite"
                [value]="diferente()"
                (input)="diferente.set(diferenteCampo.value)"
              ></textarea>
            </div>
            <div class="escolha">
              <div>
                <b id="no-mural">Contar também no mural</b>
                <span id="no-mural-explica"
                  >Vira uma conversa da comunidade, com o seu nome. Você revisa o texto antes de
                  publicar.</span
                >
              </div>
              <app-chave
                [ligada]="noMural()"
                nome="no-mural"
                descricao="no-mural-explica"
                (mudou)="noMural.set($event)"
              />
            </div>
          }
        }
      }
      @if (falha(); as f) {
        <p pe class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
      }
      @if (aberto()) {
        <button
          type="button"
          class="m-texto desfazer"
          [disabled]="enviando()"
          (click)="contar('desfeito')"
        >
          Desfazer este combinado
        </button>
      }
      <button
        pe
        type="button"
        class="m-botao m-verde pe-largo"
        [attr.aria-disabled]="!pronto() || enviando() || null"
        (click)="contar(como())"
      >
        @if (enviando()) {
          <span class="m-girando" aria-hidden="true"></span>
        }
        {{
          como() === 'remarcado'
            ? 'Remarcar'
            : mesa.podeEscrever()
              ? 'Contar para ' + mesa.nome()
              : 'Contar'
        }}
      </button>
    </app-janela>
  `,
  styleUrls: ['./mensagens-base.css', './campos-das-janelas.css'],
  styles: `
    .curva {
      margin-bottom: 14px;
    }
    .texto {
      margin-top: 6px;
      overflow-wrap: anywhere;
    }
    .opcoes {
      display: grid;
      grid-auto-columns: 1fr;
      grid-auto-flow: column;
      gap: 8px;
      margin-top: 18px;
    }
    .opcoes label {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 48px;
      padding: 0 6px;
      border-radius: 999px;
      background: rgba(128, 130, 138, 0.28);
      font: 600 15px/1.2 var(--pl-fonte);
      text-align: center;
      cursor: pointer;
      transition: background-color 150ms;
    }
    .opcoes label:hover {
      background: rgba(128, 130, 138, 0.42);
    }
    .opcoes label:has(input:checked) {
      background: #fff;
      color: #0b0b0c;
    }
    .opcoes label:has(input:focus-visible) {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .opcoes input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .novo-dia {
      display: block;
      margin-top: 24px;
    }
    .desfazer {
      margin: 14px 0 -10px -10px;
      color: rgba(255, 255, 255, 0.66);
    }
  `,
})
export class ComoFoiJanela implements OnInit {
  readonly combinado = input.required<Combinado>();
  readonly fechou = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly comunidade = inject(ComunidadeDoPortal);
  private readonly porTerminar = inject(PorTerminar);
  private readonly router = inject(Router);
  private readonly janela = viewChild.required(Janela);
  protected readonly limite = LIMITE_DO_COMO_FOI;
  /** Quem já contou que ainda não deu volta para dizer que fez ou para marcar outro dia. */
  protected readonly aberto = computed(() => this.combinado().situacao === 'aberto');
  protected readonly opcoes = computed(() =>
    this.aberto() ? OPCOES : OPCOES.filter((o) => o.id !== 'ainda-nao'),
  );

  protected readonly como = signal<Exclude<ComoFicou, 'desfeito'>>('feito');
  protected readonly aconteceu = signal('');
  protected readonly diferente = signal('');
  protected readonly dia = signal('');
  protected readonly noMural = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly pronto = computed(() => this.como() !== 'remarcado' || !!this.dia());
  private readonly formulario = computed(() => `como-foi:${this.combinado().id}`);

  constructor() {
    effect(() => {
      const escrito: Escrito = {
        como: this.como(),
        aconteceu: this.aconteceu(),
        diferente: this.diferente(),
      };
      this.porTerminar.guardar(this.formulario(), escrito);
    });
  }

  ngOnInit(): void {
    const ficou = this.porTerminar.de<Escrito>(this.formulario());
    if (!ficou) return;
    this.escolher(this.opcoes().some((o) => o.id === ficou.como) ? ficou.como : 'feito');
    this.aconteceu.set(ficou.aconteceu);
    this.diferente.set(ficou.diferente);
  }

  protected escolher(como: Exclude<ComoFicou, 'desfeito'>): void {
    this.como.set(como);
    this.falha.set(null);
    if (como === 'remarcado' && !this.dia()) {
      const depois = diasParaCombinar(this.mensagens.agora()).slice(1);
      this.dia.set(depois.find((d) => d.dia > this.combinado().dia)?.dia ?? '');
    }
  }

  protected async contar(como: ComoFicou): Promise<void> {
    if (this.enviando()) return;
    if (como !== 'desfeito' && !this.pronto()) {
      this.janela().irPara('[name="dia-do-combinado"]');
      return;
    }
    const [aconteceu, diferente] = [this.aconteceu().trim(), this.diferente().trim()];
    this.enviando.set(true);
    this.falha.set(null);
    const falha = await this.mensagens.contarComoFoi(this.mesa.codigo(), this.combinado().id, {
      como,
      ...(aconteceu && como !== 'remarcado' && como !== 'desfeito' ? { aconteceu } : {}),
      ...(diferente && como === 'feito' ? { diferente } : {}),
      ...(como === 'remarcado' ? { dia: this.dia() } : {}),
    });
    this.enviando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.porTerminar.esquecer(this.formulario());
    this.janela().fechar();
    if (como === 'feito' && this.noMural()) this.levarAoMural(aconteceu, diferente);
  }

  /**
   * O texto vai pela memória, nunca pelo endereço, depois do que a pessoa já estivesse escrevendo lá; o nome de quem
   * combinou junto não vai.
   */
  private levarAoMural(aconteceu: string, diferente: string): void {
    const combinado = this.combinado()
      .texto.trim()
      .replace(/[.!]+$/, '');
    this.comunidade.rascunho.update((r) =>
      [
        r.trim(),
        `Combinei e fiz: “${combinado}”.`,
        aconteceu,
        diferente ? `O que eu faria diferente:\n${diferente}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    );
    void this.router.navigate(['/portal-lider/comunidade'], {
      queryParams: { escrever: 1 },
      state: ABRIR_ESCREVER_DE_FORA,
    });
  }
}
