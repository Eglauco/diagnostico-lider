import {
  Component,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { EscolherAula, O_QUE_FALTA_NA_AULA } from './escolher-aula';
import { Janela } from './janela';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { PorTerminar } from './por-terminar';
import {
  LIMITE_DA_PERGUNTA_DOS_OLHARES,
  LIMITE_DA_RESPOSTA_DOS_OLHARES,
} from './regras-das-mensagens';
import type { Trecho } from './tipos-das-mensagens';

interface Escrito {
  trecho: Trecho | null;
  pergunta: string;
  resposta: string;
  /** A pergunta do conteúdo, como entrou no campo: quem não mexeu nela recebe a do outro conteúdo ao trocar. */
  sugerida: string;
}

/**
 * Mesma aula, dois olhares: a aula, uma pergunta para os dois e a própria resposta. Quem pergunta responde primeiro: assim
 * as duas abrem na hora em que a outra pessoa escrever a dela. A pergunta do conteúdo entra como sugestão, e a pessoa muda
 * se quiser.
 */
@Component({
  selector: 'app-novos-olhares',
  imports: [Icone, Janela, EscolherAula],
  template: `
    <app-janela titulo="Mesma aula, dois olhares" [ocupada]="enviando()" (fechou)="fechou.emit()">
      <p class="explica">
        Vocês respondem à mesma pergunta sobre a mesma aula: você agora, {{ mesa.nome() }} quando
        puder. As duas respostas abrem juntas.
      </p>
      <app-escolher-aula class="aula" [podeInteiro]="false" [(trecho)]="trecho" />
      @if (trecho()) {
        <label class="etiqueta" for="pergunta-dos-olhares">A pergunta para vocês</label>
        <div class="campo">
          <textarea
            #campoDaPergunta
            id="pergunta-dos-olhares"
            rows="2"
            autocapitalize="sentences"
            placeholder="O que você quer saber de {{ mesa.nome() }} sobre este trecho?"
            aria-describedby="conta-da-pergunta"
            [attr.maxlength]="limiteDaPergunta"
            [value]="pergunta()"
            (input)="pergunta.set(campoDaPergunta.value)"
          ></textarea>
          <p id="conta-da-pergunta" class="conta">
            {{ pergunta().length }} de {{ limiteDaPergunta }}
          </p>
        </div>
        <label class="etiqueta" for="resposta-dos-olhares">A sua resposta</label>
        <div class="campo">
          <textarea
            #campoDaResposta
            id="resposta-dos-olhares"
            rows="3"
            autocapitalize="sentences"
            placeholder="Escreva com as suas palavras"
            aria-describedby="conta-da-sua-resposta quando-a-sua-abre"
            [attr.maxlength]="limiteDaResposta"
            [value]="resposta()"
            (input)="resposta.set(campoDaResposta.value)"
          ></textarea>
          <p id="conta-da-sua-resposta" class="conta">
            {{ numero(resposta().length) }} de {{ numero(limiteDaResposta) }}
          </p>
        </div>
        <p id="quando-a-sua-abre" class="m-nota abre">
          <app-icone nome="cadeado" [tamanho]="18" [espessura]="1.8" />
          <span>{{ mesa.nome() }} só vê a sua resposta depois de escrever a própria.</span>
        </p>
      }
      @if (falha(); as f) {
        <p pe class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
      }
      <button
        pe
        type="button"
        class="m-botao m-verde pe-largo"
        [attr.aria-disabled]="!pronto() || enviando() || null"
        (click)="mandar()"
      >
        @if (enviando()) {
          <span class="m-girando" aria-hidden="true"></span>
        }
        Mandar para {{ mesa.nome() }}
      </button>
    </app-janela>
  `,
  styleUrls: ['./mensagens-base.css', './campos-das-janelas.css'],
  styles: `
    .aula {
      margin-top: 22px;
    }
    .abre {
      margin: 14px 2px 0;
    }
  `,
})
export class NovosOlhares {
  readonly fechou = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly porTerminar = inject(PorTerminar);
  private readonly janela = viewChild.required(Janela);
  protected readonly numero = numero;
  protected readonly limiteDaPergunta = LIMITE_DA_PERGUNTA_DOS_OLHARES;
  protected readonly limiteDaResposta = LIMITE_DA_RESPOSTA_DOS_OLHARES;

  private readonly formulario = `olhares:${this.mesa.codigo()}`;
  private readonly ficou = this.porTerminar.de<Escrito>(this.formulario);
  protected readonly trecho = signal(this.ficou?.trecho ?? null);
  protected readonly pergunta = signal(this.ficou?.pergunta ?? '');
  protected readonly resposta = signal(this.ficou?.resposta ?? '');
  private readonly sugerida = signal(this.ficou?.sugerida ?? '');
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly pronto = computed(
    () => !!this.trecho() && !!this.pergunta().trim() && !!this.resposta().trim(),
  );
  private readonly conteudo = computed(() => this.trecho()?.conteudo ?? null);

  constructor() {
    effect(() => {
      const conteudo = this.conteudo();
      if (conteudo) untracked(() => void this.sugerir(conteudo));
    });
    effect(() => {
      const escrito: Escrito = {
        trecho: this.trecho(),
        pergunta: this.pergunta(),
        resposta: this.resposta(),
        sugerida: this.sugerida(),
      };
      this.porTerminar.guardar(this.formulario, escrito);
    });
  }

  /** Só entra no lugar da sugestão anterior: o que a pessoa escreveu fica. */
  private async sugerir(conteudo: string): Promise<void> {
    const pergunta = (await this.mensagens.perguntaDe(conteudo)) ?? '';
    if (this.conteudo() !== conteudo || this.pergunta().trim() !== this.sugerida()) return;
    this.sugerida.set(pergunta);
    this.pergunta.set(pergunta.slice(0, LIMITE_DA_PERGUNTA_DOS_OLHARES));
  }

  protected async mandar(): Promise<void> {
    const t = this.trecho();
    if (this.enviando()) return;
    if (!t || !this.pronto()) {
      this.janela().irPara(
        !t
          ? O_QUE_FALTA_NA_AULA
          : this.pergunta().trim()
            ? '#resposta-dos-olhares'
            : '#pergunta-dos-olhares',
      );
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    const falha = await this.mensagens.mandar(this.mesa.codigo(), {
      tipo: 'olhares',
      texto: this.pergunta().trim(),
      resposta: this.resposta().trim(),
      conteudo: t.conteudo,
      ...(t.aula ? { aula: t.aula } : {}),
      ...(t.segundos ? { segundos: t.segundos } : {}),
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
