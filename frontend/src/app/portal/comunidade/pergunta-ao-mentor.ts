import { NgOptimizedImage } from '@angular/common';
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
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { iniciais, Mentor } from '../catalogo';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { quando } from './dados-da-comunidade';
import { PerguntaAoMentor, PerguntasDoPortal } from './perguntas-do-portal';

/** "02:14" (ou "1:02:14" numa aula de mais de uma hora): o ponto do vídeo onde a dúvida surgiu. */
export function pontoDoVideo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const DIA_MES_E_ANO = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** Quando o mentor respondeu, para "respondeu hoje", "respondeu ontem" e "respondeu em 8 de dezembro". */
export function diaDaResposta(iso: string, agora: number = Date.now()): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  const hoje = new Date(agora);
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  const dias = dia(hoje) - dia(data);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return `em ${data.getFullYear() === hoje.getFullYear() ? DIA_E_MES.format(data) : DIA_MES_E_ANO.format(data)}`;
}

/**
 * Uma pergunta ao mentor, sem o nome de quem perguntou: o texto, o ponto do vídeo (leva o vídeo até ali), o "Eu também"
 * de quem tem a mesma dúvida (não aparece na sua) e a resposta do mentor, ou a espera pela resposta. A sua pergunta tem a
 * linha "só você sabe que é sua" e, enquanto o mentor não respondeu, o "Excluir" (com a confirmação no próprio cartão).
 */
@Component({
  selector: 'app-pergunta-ao-mentor',
  imports: [NgOptimizedImage, Icone, FocoDaFoto],
  host: { '[class.minha]': 'minha()' },
  template: `
    @let p = pergunta();
    @if (minha()) {
      <p class="sua">
        <app-icone nome="cadeado" [tamanho]="16" />Sua pergunta · só você sabe que é sua
      </p>
    }
    <p class="texto">{{ p.texto }}</p>
    <div class="acoes">
      @if (ponto(); as pt) {
        <button type="button" class="pilula" (click)="irPara.emit(pt.segundos)">
          <span
            ><app-icone nome="play" [tamanho]="14" /><span class="sr-only">Ver no vídeo, </span>aos
            {{ pt.texto }}</span
          >
        </button>
      }
      <span class="quando">{{ quandoFoi() }}</span>
      @if (!minha()) {
        <button
          type="button"
          class="pilula eu-tambem"
          [attr.aria-pressed]="perguntas.podeEscrever() ? p.marquei : null"
          [disabled]="!perguntas.podeEscrever()"
          (click)="marcar()"
        >
          <span>
            <app-icone [nome]="p.marquei ? 'ok' : 'mais'" [tamanho]="16" />Eu também
            @if (contagem(); as n) {
              <b>{{ n }}</b>
            }
          </span>
        </button>
      } @else if (podeExcluir() && !confirmando()) {
        <button type="button" class="pilula excluir" (click)="pedirExclusao()">
          <span><app-icone nome="lixeira" [tamanho]="16" />Excluir</span>
        </button>
      }
    </div>
    @if (confirmando()) {
      <div class="confirmar" role="group" [attr.aria-labelledby]="'pam-confirmar-' + p.id">
        <p [id]="'pam-confirmar-' + p.id" class="confirmar-texto">
          Excluir a sua pergunta? Ela some desta aula e não dá para desfazer.
        </p>
        <div class="confirmar-botoes">
          <button
            type="button"
            class="botao perigo"
            [attr.aria-disabled]="excluindo() || null"
            (click)="excluir()"
          >
            {{ excluindo() ? 'Excluindo…' : 'Excluir a pergunta' }}
          </button>
          <button type="button" class="botao" (click)="cancelar()">Manter</button>
        </div>
      </div>
    }
    @if (falha(); as f) {
      <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="16" />{{ f }}</p>
    }
    @if (p.resposta; as r) {
      <div class="resposta">
        <div class="quem">
          <span class="rosto" aria-hidden="true">
            @if (mentor()?.foto; as foto) {
              <img [ngSrc]="foto" [focoDe]="foto" fill ngSrcset="240w" sizes="40px" alt="" />
            } @else if (mentor(); as m) {
              {{ letras(m) }}
            } @else {
              <app-icone nome="pessoa" [tamanho]="20" />
            }
          </span>
          <p>
            <b>{{ mentor()?.nome ?? 'O mentor' }}</b>
            <span>respondeu {{ diaDaResposta(r.respondidaEm) }}</span>
          </p>
        </div>
        <p class="texto-resposta">{{ r.texto }}</p>
      </div>
    } @else {
      <p class="fila"><app-icone nome="relogio" [tamanho]="16" />Esperando a resposta do mentor</p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 16px 16px 14px;
      border: 1px solid var(--pl-linha, rgba(255, 255, 255, 0.14));
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.04);
      color: #fff;
      font-family: var(--pl-fonte, var(--font-sans));
    }
    :host(.minha) {
      border-color: rgba(47, 203, 107, 0.55);
    }
    p {
      margin: 0;
    }
    .sua,
    .fila {
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--pl-texto-2, rgba(255, 255, 255, 0.74));
      font-size: 13px;
      line-height: 1.4;
    }
    .sua {
      margin-bottom: 8px;
    }
    .texto {
      font-size: 16px;
      font-weight: 600;
      line-height: 1.45;
      text-wrap: pretty;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 12px;
      margin: 2px 0 -4px;
    }
    .quando {
      color: var(--pl-texto-3, rgba(255, 255, 255, 0.52));
      font-size: 13px;
    }
    /* Alvo de toque de 48 px, com a pílula de 34 px por dentro. */
    .pilula {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: 600 14px/1 var(--pl-fonte, var(--font-sans));
      cursor: pointer;
    }
    .pilula > span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 34px;
      padding: 0 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      font-variant-numeric: tabular-nums;
      transition: background-color 150ms;
    }
    .pilula:hover:not(:disabled) > span {
      background: rgba(255, 255, 255, 0.17);
    }
    .pilula:disabled {
      cursor: default;
    }
    .eu-tambem,
    .excluir {
      margin-left: auto;
    }
    .excluir > span {
      background: none;
      color: #ffb3ab;
    }
    .excluir:hover > span {
      background: rgba(255, 143, 133, 0.16);
    }
    .eu-tambem b {
      padding-left: 6px;
      border-left: 1px solid rgba(255, 255, 255, 0.3);
    }
    .eu-tambem[aria-pressed='true'] > span {
      background: var(--pl-destaque, #2fcb6b);
      color: var(--pl-sobre-destaque, #07101f);
    }
    .eu-tambem[aria-pressed='true'] b {
      border-color: rgba(7, 16, 31, 0.35);
    }
    .pilula:focus-visible {
      outline: none;
    }
    .pilula:focus-visible > span {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .confirmar {
      margin-top: 12px;
      padding: 14px;
      border-radius: 12px;
      background: rgba(255, 143, 133, 0.1);
    }
    .confirmar-texto {
      font-size: 15px;
      line-height: 1.45;
    }
    .confirmar-botoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }
    .botao {
      min-height: 48px;
      padding: 0 18px;
      border: 0;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
      font: 700 15px/1.1 var(--pl-fonte, var(--font-sans));
      cursor: pointer;
    }
    .botao:hover {
      background: rgba(255, 255, 255, 0.17);
    }
    .botao.perigo {
      background: rgba(255, 143, 133, 0.2);
      color: #ffd2cd;
    }
    .botao.perigo:hover {
      background: rgba(255, 143, 133, 0.3);
    }
    .botao:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .falha {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-top: 10px;
      color: #ffd2d2;
      font-size: 14px;
      line-height: 1.45;
    }
    .falha app-icone {
      flex: none;
      margin-top: 1px;
      color: #ff8a8a;
    }
    .resposta {
      margin-top: 12px;
      padding: 14px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.06);
    }
    .quem {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .quem p {
      display: grid;
      min-width: 0;
      font-size: 15px;
      line-height: 1.3;
    }
    .quem span:not(.rosto) {
      color: var(--pl-texto-2, rgba(255, 255, 255, 0.74));
      font-size: 13px;
    }
    .rosto {
      position: relative;
      display: grid;
      place-items: center;
      flex: none;
      width: 40px;
      height: 40px;
      overflow: hidden;
      border-radius: 50%;
      background: #2f6e62;
      font-size: 14px;
      font-weight: 700;
    }
    .rosto img {
      object-fit: cover;
    }
    .texto-resposta {
      margin-top: 10px;
      color: rgba(255, 255, 255, 0.86);
      font-size: 15px;
      line-height: 1.55;
      text-wrap: pretty;
      white-space: pre-line;
    }
    .fila {
      margin-top: 10px;
      padding: 10px 12px;
      border: 1px dashed rgba(255, 255, 255, 0.24);
      border-radius: 10px;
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
export class CartaoDaPergunta {
  readonly pergunta = input.required<PerguntaAoMentor>();
  /** O conteúdo e a aula da pergunta (o "Eu também" e o "Excluir" vão ao servidor com eles). */
  readonly conteudo = input.required<string>();
  readonly aula = input.required<string>();
  readonly mentor = input<Mentor | null>(null);
  /** Mostra o "aos 02:14" que leva o vídeo até ali (só onde há um vídeo para levar). */
  readonly comPontoNoVideo = input(true);
  /** O ponto do vídeo, em segundos, quando a pessoa toca no "aos 02:14". */
  readonly irPara = output<number>();
  /** Você excluiu a sua pergunta (o cartão já saiu da lista). */
  readonly excluiu = output<void>();

  protected readonly perguntas = inject(PerguntasDoPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly diaDaResposta = diaDaResposta;

  /** A pergunta é sua: sem o "Eu também" e com a linha de que só você sabe. */
  protected readonly minha = computed(() => this.pergunta().sua);
  /** A sua, enquanto o mentor não respondeu (a equipe do painel só lê). */
  protected readonly podeExcluir = computed(
    () => this.minha() && !this.pergunta().resposta && this.perguntas.podeEscrever(),
  );
  protected readonly confirmando = signal(false);
  protected readonly excluindo = signal(false);
  /** O que deu errado no "Eu também" ou no "Excluir", até a próxima ação. */
  protected readonly falha = signal<string | null>(null);

  protected readonly quandoFoi = computed(() => quando(this.pergunta().criadoEm));
  /** Quantos têm a mesma dúvida (o servidor já conta você, quando marcou); nada quando ninguém marcou. */
  protected readonly contagem = computed(() => {
    const n = this.pergunta().euTambem;
    return n ? numero(n) : null;
  });
  protected readonly ponto = computed(() => {
    const segundos = this.pergunta().noVideo;
    return this.comPontoNoVideo() && segundos !== null && segundos !== undefined
      ? { segundos, texto: pontoDoVideo(segundos) }
      : null;
  });

  protected letras(m: Mentor): string {
    return iniciais(m.nome);
  }

  protected async marcar(): Promise<void> {
    this.falha.set(
      await this.perguntas.alternarEuTambem(this.conteudo(), this.aula(), this.pergunta().id),
    );
  }

  protected pedirExclusao(): void {
    this.falha.set(null);
    this.confirmando.set(true);
    this.focar('.confirmar .perigo');
  }

  protected cancelar(): void {
    this.confirmando.set(false);
    this.focar('.excluir');
  }

  protected async excluir(): Promise<void> {
    if (this.excluindo()) return;
    this.excluindo.set(true);
    this.falha.set(null);
    const falha = await this.perguntas.excluir(this.conteudo(), this.aula(), this.pergunta().id);
    this.excluindo.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.excluiu.emit();
  }

  private focar(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
