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

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { CartaoDoTrecho } from './cartao-do-trecho';
import { Janela } from './janela';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { PorTerminar } from './por-terminar';
import { LIMITE_DA_RESPOSTA_DOS_OLHARES } from './regras-das-mensagens';
import type { Olhares } from './tipos-das-mensagens';

interface Escrito {
  texto: string;
}

/** A sua resposta aos dois olhares. A da outra pessoa abre assim que a sua chega. */
@Component({
  selector: 'app-responder-olhares',
  imports: [Icone, Janela, CartaoDoTrecho],
  template: `
    <app-janela titulo="A sua resposta" [ocupada]="enviando()" (fechou)="fechou.emit()">
      <label class="pergunta" for="resposta-aos-olhares">{{ olhares().pergunta }}</label>
      <div class="aula"><app-cartao-do-trecho [trecho]="olhares().trecho" /></div>
      <div class="campo">
        <textarea
          #campo
          id="resposta-aos-olhares"
          rows="5"
          autocapitalize="sentences"
          placeholder="Escreva com as suas palavras"
          aria-describedby="conta-da-resposta quando-abre"
          [attr.maxlength]="limite"
          (input)="escreveu()"
        ></textarea>
        <p id="conta-da-resposta" class="conta">
          {{ numero(texto().length) }} de {{ numero(limite) }}
        </p>
      </div>
      <p id="quando-abre" class="m-nota">
        <app-icone nome="cadeado" [tamanho]="18" [espessura]="1.8" />
        <span>{{
          olhares().outraResposta
            ? 'A resposta de ' + mesa.nome() + ' abre assim que você mandar a sua.'
            : mesa.nome() + ' só vê a sua resposta depois de escrever a própria.'
        }}</span>
      </p>
      @if (falha(); as f) {
        <p pe class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
      }
      <button
        pe
        type="button"
        class="m-botao m-verde pe-largo"
        [attr.aria-disabled]="!texto().trim() || enviando() || null"
        (click)="responder()"
      >
        @if (enviando()) {
          <span class="m-girando" aria-hidden="true"></span>
        }
        Mandar a minha resposta
      </button>
    </app-janela>
  `,
  styleUrls: ['./mensagens-base.css', './campos-das-janelas.css'],
  styles: `
    .aula {
      margin-top: 16px;
      overflow: hidden;
      border-radius: 14px;
      background: #26282c;
    }
    .campo {
      margin-top: 14px;
    }
    .m-nota {
      margin: 14px 2px 0;
    }
  `,
})
export class ResponderOlhares {
  readonly olhares = input.required<Olhares>();
  readonly fechou = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly porTerminar = inject(PorTerminar);
  private readonly formulario = computed(() => `responder-olhares:${this.olhares().id}`);
  private readonly janela = viewChild.required(Janela);
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');
  protected readonly limite = LIMITE_DA_RESPOSTA_DOS_OLHARES;
  protected readonly numero = numero;
  protected readonly texto = signal('');
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  constructor() {
    afterNextRender(() => {
      const campo = this.campo().nativeElement;
      // Quem volta de rever a aula encontra o texto no lugar.
      campo.value = this.porTerminar.de<Escrito>(this.formulario())?.texto ?? '';
      this.texto.set(campo.value);
      campo.focus();
    });
  }

  protected escreveu(): void {
    this.texto.set(this.campo().nativeElement.value);
    this.falha.set(null);
    const escrito: Escrito = { texto: this.texto() };
    this.porTerminar.guardar(this.formulario(), escrito);
  }

  protected async responder(): Promise<void> {
    const texto = this.texto().trim();
    if (this.enviando()) return;
    if (!texto) {
      this.janela().irPara('#resposta-aos-olhares');
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    const falha = await this.mensagens.responderOlhares(
      this.mesa.codigo(),
      this.olhares().id,
      texto,
    );
    this.enviando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.porTerminar.esquecer(this.formulario());
    this.janela().fechar();
  }
}
