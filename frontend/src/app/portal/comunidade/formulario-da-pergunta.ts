import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';

import { pontoDoVideo } from '../../compartilhado/fila-de-perguntas';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { queryDaAula } from '../suporte/aula-do-endereco';
import { SuporteDoPortal } from '../suporte/suporte-do-portal';
import { LIMITE_DA_PERGUNTA, PerguntasDoPortal, QuemVeONome } from './perguntas-do-portal';
import { EscolhaDoNome } from './quem-ve-o-nome';

/** O que a pessoa começou a escrever em cada aula: fechar a gaveta (ou o Esc) não apaga. */
const rascunhos = new Map<string, string>();

/**
 * O campo para perguntar ao mentor da aula: quem vê o nome e se marca o ponto do vídeo. O nome fica escondido até a pessoa
 * escolher mostrar. O que é sobre a plataforma (acesso, vídeo, certificado) tem o caminho logo no alto: o Suporte, que abre
 * sabendo qual é a aula e com o que ela já escreveu.
 */
@Component({
  selector: 'app-formulario-da-pergunta',
  imports: [FormField, RouterLink, Icone, EscolhaDoNome],
  template: `
    <a
      class="ao-suporte"
      routerLink="/portal-lider/suporte"
      [queryParams]="aulaNoSuporte()"
      (click)="aoSuporte()"
    >
      <app-icone nome="suporte" [tamanho]="22" [espessura]="1.7" />
      <span
        ><b>É sobre a plataforma?</b> Acesso, vídeo, certificado:
        <span class="abre">fale com o Suporte</span></span
      >
      <app-icone nome="seta-direita" [tamanho]="18" />
    </a>
    <form (submit)="enviar($event)" novalidate>
      <div>
        <label class="da-duvida" for="pda-duvida">Sua dúvida sobre esta aula</label>
        <textarea
          #campo
          id="pda-duvida"
          class="campo"
          rows="3"
          autocapitalize="sentences"
          [formField]="formulario.texto"
          [attr.aria-invalid]="faltaTexto()"
          [attr.aria-describedby]="
            (faltaTexto() ? 'pda-erro ' : '') + 'pda-contador pda-privacidade'
          "
          (input)="enviada.set(false)"
        ></textarea>
        <div class="sob-campo">
          @if (faltaTexto()) {
            <p id="pda-erro" class="erro">Escreva a sua dúvida antes de enviar.</p>
          }
          <span id="pda-contador" class="contador"
            >{{ numero(tamanho()) }} de {{ limite }}<span class="sr-only"> caracteres</span></span
          >
        </div>
      </div>

      @if (ponto(); as p) {
        <label class="marcar">
          <input type="checkbox" [formField]="formulario.marcarPonto" />
          Marcar o ponto do vídeo ({{ p }})
        </label>
      }

      <app-quem-ve-o-nome grupo="quem-ve-na-aula" [(escolha)]="quemVe" />

      <button type="submit" class="enviar" [attr.aria-disabled]="enviando() || null">
        {{ enviando() ? 'Enviando…' : 'Enviar ao mentor' }}
      </button>
      @if (falha(); as f) {
        <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="18" />{{ f }}</p>
      }
      <p id="pda-privacidade" class="privacidade">
        <app-icone nome="livro" [tamanho]="16" />
        <span>
          A pergunta e a resposta ficam nesta aula, para todos.
          @if (!mentorResponde()) {
            Por enquanto, quem responde aqui é a equipe da plataforma.
          }
        </span>
      </p>
    </form>

    <p class="confirmacao" role="status">
      @if (enviada()) {
        <app-icone nome="ok" [tamanho]="18" />
        <span
          >Pergunta enviada. Quando a resposta chegar, você recebe um aviso, e ela aparece na
          aula.</span
        >
      }
    </p>
  `,
  styles: `
    :host {
      display: block;
      color: #fff;
    }
    p {
      margin: 0;
    }
    form {
      display: grid;
      gap: 12px;
    }
    .ao-suporte {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 52px;
      margin-bottom: 18px;
      padding: 8px 12px 8px 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.07);
      color: var(--pl-texto-2, rgba(255, 255, 255, 0.74));
      font-size: 14px;
      line-height: 1.4;
      text-decoration: none;
      transition: background-color 150ms;
    }
    .ao-suporte:hover {
      background: rgba(255, 255, 255, 0.12);
    }
    .ao-suporte > span {
      flex: 1;
    }
    .ao-suporte app-icone {
      flex: none;
    }
    .ao-suporte b {
      color: #fff;
      font-weight: 600;
    }
    .abre {
      color: #7fe3a7;
      font-weight: 600;
    }
    .da-duvida {
      display: block;
      margin-bottom: 8px;
      font-size: 16px;
      font-weight: 600;
    }
    .campo {
      display: block;
      box-sizing: border-box;
      width: 100%;
      min-height: 104px;
      padding: 12px 14px;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 12px;
      background: rgba(0, 0, 0, 0.28);
      color: #fff;
      font: 400 16px/1.45 var(--pl-fonte, var(--font-sans));
      resize: vertical;
    }
    .campo[aria-invalid='true'] {
      border-color: #ff9a9a;
    }
    .sob-campo {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-top: 6px;
      font-size: 13px;
      line-height: 1.4;
    }
    .erro {
      color: #ff9a9a;
    }
    .contador {
      margin-left: auto;
      color: var(--pl-texto-2, rgba(255, 255, 255, 0.74));
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .marcar {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      margin: -8px 0;
      color: var(--pl-texto-2, rgba(255, 255, 255, 0.74));
      font-size: 15px;
      cursor: pointer;
    }
    .marcar input {
      flex: none;
      width: 22px;
      height: 22px;
      margin: 0;
      accent-color: var(--pl-destaque, #2fcb6b);
      cursor: pointer;
    }
    .enviar {
      min-height: 48px;
      padding: 0 22px;
      border: 0;
      border-radius: 999px;
      background: var(--pl-destaque, #2fcb6b);
      color: var(--pl-sobre-destaque, #07101f);
      font: 700 16px/1.1 var(--pl-fonte, var(--font-sans));
      cursor: pointer;
      transition: background-color 150ms;
    }
    .enviar:hover {
      background: #4bdb82;
    }
    /* Enviando: o botão fica, mas não manda de novo. */
    .enviar[aria-disabled='true'] {
      cursor: progress;
      opacity: 0.7;
    }
    .falha,
    .privacidade {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      font-size: 13px;
      line-height: 1.45;
    }
    .falha {
      color: #ffd2d2;
      font-size: 14px;
    }
    .privacidade {
      color: var(--pl-texto-2, rgba(255, 255, 255, 0.74));
    }
    .falha app-icone,
    .privacidade app-icone {
      flex: none;
      margin-top: 1px;
    }
    .falha app-icone {
      color: #ff8a8a;
    }
    .confirmacao:not(:empty) {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-top: 14px;
      padding: 12px 14px;
      border-radius: 12px;
      background: rgba(47, 203, 107, 0.12);
      font-size: 15px;
      line-height: 1.45;
    }
    .confirmacao app-icone {
      flex: none;
      margin-top: 1px;
      color: var(--pl-destaque, #2fcb6b);
    }
    .ao-suporte:focus-visible,
    .campo:focus-visible,
    .enviar:focus-visible,
    .marcar input:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class FormularioDaPergunta {
  readonly conteudo = input.required<string>();
  readonly aula = input.required<string>();
  /** Onde o vídeo está, em segundos (o ponto que a pergunta marca). */
  readonly tempo = input(0);
  /** Um mentor do conteúdo entra na plataforma; sem isso, a equipe responde por ele. */
  readonly mentorResponde = input(true);
  /** A aula é escolhida aqui do lado (a página do mentor): trocar de aula leva junto o que a pessoa já escreveu. */
  readonly levarTexto = input(false);
  /** Enviou uma pergunta. */
  readonly enviou = output();

  private readonly suporte = inject(SuporteDoPortal);
  private readonly perguntas = inject(PerguntasDoPortal);
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');

  protected readonly limite = LIMITE_DA_PERGUNTA;
  protected readonly numero = numero;

  private readonly chave = computed(() => `${this.conteudo()}|${this.aula()}`);
  protected readonly aulaNoSuporte = computed(() =>
    queryDaAula(this.conteudo(), this.aula(), this.tempo()),
  );
  /** Trocar de aula esconde o nome de novo (mostrar é sempre uma escolha da vez). */
  protected readonly quemVe = linkedSignal<string, QuemVeONome>({
    source: this.chave,
    computation: (_, antes) => (this.levarTexto() && antes ? antes.value : 'NINGUEM'),
  });

  /** O texto e o "marcar o ponto"; trocar de aula traz o rascunho daquela aula. */
  protected readonly modelo = linkedSignal<string, { texto: string; marcarPonto: boolean }>({
    source: this.chave,
    computation: (chave, antes) =>
      this.levarTexto() && antes?.value.texto.trim()
        ? antes.value
        : { texto: rascunhos.get(chave) ?? '', marcarPonto: true },
  });
  /** O limite vira o maxlength do campo (o navegador não deixa passar). */
  protected readonly formulario = form(this.modelo, (c) => maxLength(c.texto, LIMITE_DA_PERGUNTA));
  private readonly tentou = signal(false);
  protected readonly enviada = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  protected readonly tamanho = computed(() => this.modelo().texto.length);
  protected readonly faltaTexto = computed(() => this.tentou() && !this.modelo().texto.trim());
  /** O vídeo ainda no começo não tem ponto para marcar. */
  protected readonly ponto = computed(() =>
    this.tempo() >= 1 ? pontoDoVideo(this.tempo()) : null,
  );

  constructor() {
    let anterior: string | null = null;
    effect(() => {
      const chave = this.chave();
      const { texto } = this.modelo();
      // O texto foi para outra aula: o rascunho não fica nas duas.
      if (this.levarTexto() && anterior !== null && anterior !== chave) rascunhos.delete(anterior);
      anterior = chave;
      rascunhos.set(chave, texto);
    });
  }

  /** É sobre a plataforma: o que ela já escreveu vai para o campo do Suporte, e não fica esperando também aqui. */
  protected aoSuporte(): void {
    if (this.suporte.levarTexto(this.modelo().texto))
      this.modelo.update((m) => ({ ...m, texto: '' }));
  }

  /** Tira o "Pergunta enviada" (a tela chama quando a pergunta sai da lista). */
  esconderRecado(): void {
    this.enviada.set(false);
  }

  protected async enviar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.enviando()) return;
    const { texto, marcarPonto } = this.modelo();
    const limpo = texto.trim();
    if (!limpo) {
      this.tentou.set(true);
      this.campo()?.nativeElement.focus();
      return;
    }
    const chave = this.chave();
    this.enviando.set(true);
    this.falha.set(null);
    const falha = await this.perguntas.perguntar({
      conteudo: this.conteudo(),
      aula: this.aula(),
      texto: limpo,
      noVideo: marcarPonto && this.ponto() ? Math.floor(this.tempo()) : null,
      quemVeONome: this.quemVe(),
    });
    this.enviando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    // Enviada: o rascunho daquela aula sai (a pessoa pode ter trocado de aula enquanto ela ia).
    rascunhos.delete(chave);
    if (this.chave() === chave) {
      this.modelo.set({ texto: '', marcarPonto: true });
      this.tentou.set(false);
      this.quemVe.set('NINGUEM');
      this.enviada.set(true);
    }
    this.enviou.emit();
  }
}
