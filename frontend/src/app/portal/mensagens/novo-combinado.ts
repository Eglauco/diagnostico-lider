import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icone } from '../icone';
import { EscolherDia } from './escolher-dia';
import { Janela } from './janela';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { PorTerminar } from './por-terminar';
import { diaDoCombinado, LIMITE_DO_COMBINADO, noDia } from './regras-das-mensagens';
import { Subida } from './subida';
import type { Trecho } from './tipos-das-mensagens';

interface Escrito {
  texto: string;
  aula: Trecho | null;
}

/**
 * Um combinado: uma coisa que a pessoa vai praticar, e até quando. No dia, o portal pergunta como foi. Quem está do outro
 * lado acompanha.
 */
@Component({
  selector: 'app-novo-combinado',
  imports: [Icone, Janela, EscolherDia, Subida],
  template: `
    <app-janela titulo="Novo combinado" [ocupada]="enviando()" (fechou)="fechou.emit()">
      <label class="pergunta" for="combinado-texto">O que você vai praticar?</label>
      <div class="campo">
        <textarea
          #campo
          id="combinado-texto"
          rows="2"
          autocapitalize="sentences"
          placeholder="Uma coisa só, que dê para fazer e contar depois"
          aria-describedby="combinado-conta"
          [attr.maxlength]="limite"
          (input)="mudou()"
        ></textarea>
        <p id="combinado-conta" class="conta">{{ texto().length }} de {{ limite }}</p>
      </div>
      @if (aula(); as t) {
        <p class="aula">
          <app-icone nome="play" [tamanho]="13" />
          <span>Da aula {{ t.nome ?? t.conteudoNome }}</span>
          <button
            type="button"
            class="m-icone"
            aria-label="Tirar a aula do combinado"
            (click)="tirarAAula()"
          >
            <app-icone nome="fechar" [tamanho]="17" [espessura]="1.9" />
          </button>
        </p>
      }
      <app-escolher-dia class="dia" [(dia)]="dia" />
      <div class="curva" aria-hidden="true">
        <app-subida [ate]="0" [largura]="440" [altura]="104" [ponto]="7" />
        <p>
          <span>{{ quando() === 'hoje' ? '' : 'hoje' }}</span><span>{{ quando() }}</span>
        </p>
      </div>
      <p class="explica">
        {{ comecoDaFrase() }}, o portal pergunta a você como foi. O combinado e a sua resposta
        aparecem só nesta conversa.
      </p>
      @if (falha(); as f) {
        <p pe class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
      }
      <button
        pe
        type="button"
        class="m-botao m-verde pe-largo"
        [attr.aria-disabled]="!pronto() || enviando() || null"
        (click)="combinar()"
      >
        @if (enviando()) {
          <span class="m-girando" aria-hidden="true"></span>
        }
        Combinar com {{ mesa.nome() }}
      </button>
    </app-janela>
  `,
  styleUrls: ['./mensagens-base.css', './campos-das-janelas.css'],
  styles: `
    .campo {
      margin-top: 14px;
    }
    .campo textarea {
      font-size: 18px;
      line-height: 1.4;
    }
    .aula {
      display: flex;
      align-items: center;
      gap: 9px;
      margin: 4px 0 0;
      color: rgba(255, 255, 255, 0.7);
      font-size: 14.5px;
    }
    .aula > app-icone {
      flex: none;
    }
    .dia {
      display: block;
      margin-top: 22px;
    }
    .curva {
      margin: 22px 0 16px;
    }
    .curva p {
      display: flex;
      justify-content: space-between;
      margin: 6px 0 0;
      color: rgba(255, 255, 255, 0.66);
      font: 500 14px/1.3 var(--pl-fonte);
    }
  `,
})
export class NovoCombinado {
  /** Quando veio de uma mensagem: o texto dela e a aula. */
  readonly inicio = input('');
  readonly trecho = input<Trecho | null>(null);
  readonly fechou = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly porTerminar = inject(PorTerminar);
  private readonly formulario = `combinado:${this.mesa.codigo()}`;
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');
  private readonly janela = viewChild.required(Janela);
  protected readonly limite = LIMITE_DO_COMBINADO;

  protected readonly texto = signal('');
  protected readonly aula = signal<Trecho | null>(null);
  protected readonly dia = signal('');
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly pronto = computed(() => !!this.texto().trim() && !!this.dia());
  protected readonly quando = computed(() =>
    this.dia() ? diaDoCombinado(this.dia(), this.mensagens.agora()) : 'o dia que você escolher',
  );
  protected readonly comecoDaFrase = computed(() => {
    if (!this.dia()) return 'No dia';
    const frase = noDia(this.dia(), this.mensagens.agora());
    return frase.charAt(0).toLocaleUpperCase('pt-BR') + frase.slice(1);
  });

  constructor() {
    afterNextRender(() => {
      // Vindo de uma mensagem, vale o texto dela; senão, o que tinha ficado por terminar.
      const ficou = this.inicio() ? null : this.porTerminar.de<Escrito>(this.formulario);
      const campo = this.campo().nativeElement;
      campo.value = ficou?.texto ?? this.inicio();
      this.aula.set(ficou ? ficou.aula : this.trecho());
      this.mudou();
      campo.focus();
    });
  }

  protected mudou(): void {
    this.texto.set(this.campo().nativeElement.value);
    const escrito: Escrito = { texto: this.texto(), aula: this.aula() };
    this.porTerminar.guardar(this.formulario, escrito);
  }

  protected tirarAAula(): void {
    this.aula.set(null);
    this.mudou();
  }

  protected async combinar(): Promise<void> {
    if (this.enviando()) return;
    if (!this.pronto()) {
      this.janela().irPara(this.texto().trim() ? '[name="dia-do-combinado"]' : '#combinado-texto');
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    const t = this.aula();
    const falha = await this.mensagens.mandar(this.mesa.codigo(), {
      tipo: 'combinado',
      texto: this.texto().trim(),
      dia: this.dia(),
      ...(t ? { conteudo: t.conteudo, ...(t.aula ? { aula: t.aula } : {}) } : {}),
    });
    this.enviando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.porTerminar.esquecer(this.formulario);
    this.janela().fechar();
  }
}
