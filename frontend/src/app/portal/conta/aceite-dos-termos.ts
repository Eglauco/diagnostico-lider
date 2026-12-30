import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { SITE } from '../../compartilhado/enderecos';
import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { Icone } from '../icone';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { CaixaDosTermos } from './caixa-dos-termos';
import { ContaPortal } from './conta-portal';

const FALTA_MARCAR = 'Marque que você tem 18 anos ou mais e aceita os Termos de uso.';
const CAIXA = 'aceite-dos-termos';

/**
 * Quem já tinha conta e ainda não aceitou os Termos de uso (ou a versão nova deles) para aqui, no lugar de qualquer página do portal.
 * Quem não aceita continua com o que é seu: os certificados, a assinatura (para cancelar), o Suporte e a saída (portal.routes.ts,
 * data.semAceite).
 */
@Component({
  selector: 'app-aceite-dos-termos',
  imports: [CaixaDosTermos, Icone, MarcaDaLideranca, RouterLink],
  template: `
    <header><app-marca-da-lideranca [altura]="44" /></header>
    <main>
      <h1 #titulo tabindex="-1">Leia e aceite os Termos de uso</h1>
      <p class="texto">
        Em resumo: o portal é só para maiores de 18 anos, o que você publica continua sendo seu, e
        há regras de respeito na comunidade.
      </p>
      <a class="ler" [href]="termos" target="_blank" rel="noopener"
        >Ler os Termos de uso<span class="sr-only"> (abre em outra aba)</span
        ><app-icone nome="externo" [tamanho]="18"
      /></a>

      <form novalidate (submit)="continuar($event)">
        <app-caixa-dos-termos
          [nome]="caixa"
          [marcada]="marcada()"
          (marcadaChange)="marcou($event)"
          [erro]="faltou()"
        />
        @if (falha(); as f) {
          <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="20" />{{ f }}</p>
        }
        <button type="submit" class="continuar" [attr.aria-disabled]="enviando() || null">
          {{ enviando() ? 'Salvando…' : 'Continuar' }}
        </button>
      </form>

      <section class="sem-aceitar" aria-labelledby="sem-aceitar">
        <p id="sem-aceitar">
          Se preferir não aceitar, você ainda pode baixar os seus certificados,{{
            assina() ? ' cancelar a assinatura,' : ''
          }}
          falar com o Suporte ou excluir a conta.
        </p>
        <ul>
          @if (assina()) {
            <li>
              <a routerLink="/portal-lider/meu-plano"
                ><app-icone nome="cartao" [tamanho]="22" />Meu plano</a
              >
            </li>
          }
          <li>
            <a routerLink="/portal-lider/minha-jornada/certificados"
              ><app-icone nome="selo" [tamanho]="22" />Meus certificados</a
            >
          </li>
          <li>
            <a routerLink="/portal-lider/suporte"
              ><app-icone nome="suporte" [tamanho]="22" />Suporte</a
            >
          </li>
          <li>
            <a routerLink="/excluir-conta"
              ><app-icone nome="lixeira" [tamanho]="22" />Excluir a conta</a
            >
          </li>
          <li>
            <button type="button" [attr.aria-disabled]="saindo() || null" (click)="sair()">
              <app-icone nome="sair" [tamanho]="22" />{{ saindo() ? 'Saindo…' : 'Sair' }}
            </button>
          </li>
        </ul>
        @if (naoSaiu()) {
          <p class="falha" role="alert">
            <app-icone nome="alerta" [tamanho]="20" />A sua conta continua aberta: o servidor não
            respondeu. Confira a internet e tente sair de novo.
          </p>
        }
      </section>
    </main>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100dvh;
      padding: env(safe-area-inset-top) max(20px, env(safe-area-inset-right))
        calc(48px + env(safe-area-inset-bottom) + var(--pl-embaixo, 0px))
        max(20px, env(safe-area-inset-left));
    }
    header,
    main {
      width: 100%;
      max-width: 560px;
      margin: 0 auto;
    }
    header {
      display: flex;
      align-items: center;
      min-height: 72px;
    }
    main {
      padding-top: clamp(16px, 6vh, 72px);
    }
    h1 {
      margin: 0;
      font-family: var(--pl-fonte-titulo);
      font-size: clamp(30px, 8.4vw, 40px);
      font-weight: 700;
      line-height: 1.06;
      letter-spacing: -0.015em;
      text-wrap: balance;
    }
    h1:focus {
      outline: none;
    }
    .texto {
      margin: 16px 0 0;
      color: var(--pl-texto-2);
      font-size: 17px;
      line-height: 1.5;
      text-wrap: pretty;
    }
    .ler,
    .continuar {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-height: 54px;
      padding: 0 24px;
      border: 0;
      border-radius: 999px;
      font: 700 17px/1.1 var(--pl-fonte);
      text-align: center;
      text-decoration: none;
      cursor: pointer;
      transition: background-color 150ms;
    }
    .ler {
      margin-top: 24px;
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
    }
    .ler:hover {
      background: rgba(255, 255, 255, 0.2);
    }
    form {
      margin-top: 24px;
    }
    .continuar {
      width: 100%;
      margin-top: 22px;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
    }
    .continuar:hover {
      background: #4bdb82;
    }
    .continuar[aria-disabled] {
      cursor: progress;
    }
    .falha {
      display: flex;
      gap: 10px;
      margin: 18px 0 0;
      padding: 12px 14px;
      border: 1px solid rgba(255, 143, 133, 0.5);
      border-radius: 10px;
      background: rgba(255, 143, 133, 0.12);
      font-size: 15px;
      line-height: 1.45;
    }
    .falha app-icone {
      flex: none;
      margin-top: 1px;
      color: #ff8f85;
    }
    .sem-aceitar {
      margin-top: 40px;
      padding-top: 24px;
      border-top: 1px solid var(--pl-linha);
      color: var(--pl-texto-2);
      font-size: 15px;
      line-height: 1.5;
    }
    .sem-aceitar > p:first-child {
      margin: 0;
    }
    ul {
      display: grid;
      margin: 10px 0 0;
      padding: 0;
      list-style: none;
    }
    li + li {
      border-top: 1px solid var(--pl-linha);
    }
    li :is(a, button) {
      display: flex;
      align-items: center;
      gap: 12px;
      width: 100%;
      min-height: 52px;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: 600 16px/1.2 var(--pl-fonte);
      text-align: left;
      text-decoration: none;
      cursor: pointer;
    }
    li :is(a, button):hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    li app-icone {
      color: var(--pl-texto-2);
    }
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 3px;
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
export class AceiteDosTermos {
  private readonly conta = inject(ContaPortal);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly titulo = viewChild.required<ElementRef<HTMLElement>>('titulo');
  private readonly planos = inject(PlanosDoPortal);
  /** Tem uma assinatura: cancelar não pode depender do aceite. */
  protected readonly assina = computed(() => !!this.planos.plano()?.situacao);

  protected readonly termos = SITE + '/termos';
  protected readonly caixa = CAIXA;
  protected readonly marcada = signal(false);
  protected readonly faltou = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly saindo = signal(false);
  /** O servidor não respondeu ao Sair: a conta continua aberta neste navegador. */
  protected readonly naoSaiu = signal(false);

  constructor() {
    // Quem chega por um toque no menu do portal perde o foco, porque o menu sai da tela: ele recomeça no título.
    afterNextRender(() => {
      const comFoco = this.documento.activeElement;
      if (!comFoco || comFoco === this.documento.body) {
        this.titulo().nativeElement.focus({ preventScroll: true });
      }
    });
  }

  protected marcou(marcada: boolean): void {
    this.marcada.set(marcada);
    if (marcada) this.faltou.set(null);
  }

  protected async continuar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.enviando()) return;
    this.falha.set(null);
    this.naoSaiu.set(false);
    this.faltou.set(this.marcada() ? null : FALTA_MARCAR);
    if (!this.marcada()) {
      this.documento.getElementById(CAIXA)?.focus();
      return;
    }
    this.enviando.set(true);
    try {
      // Com o aceite, o layout troca esta tela pela página da vez. Quem vinha de uma aula ou de uma avaliação segue para ela.
      await this.conta.aceitarTermos();
      const destino = this.conta.depoisDoAceite;
      this.conta.depoisDoAceite = null;
      if (destino) void this.router.navigateByUrl(destino);
    } catch (e) {
      this.falha.set(
        problemaDe(e).detail ?? 'Não deu certo agora. Confira a internet e tente de novo.',
      );
      this.enviando.set(false);
    }
  }

  protected async sair(): Promise<void> {
    if (this.saindo()) return;
    this.saindo.set(true);
    this.falha.set(null);
    this.naoSaiu.set(false);
    try {
      await this.conta.sair();
    } catch {
      this.saindo.set(false);
      this.naoSaiu.set(true);
    }
  }
}
