import { Component, inject, signal } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { AvisosDoPortal, Categoria, Preferencias } from './avisos-do-portal';

interface OpcaoDoSino {
  id: Categoria;
  nome: string;
  descricao: string;
  /** As essenciais aparecem sempre. */
  opcional: boolean;
  /** Como a mensagem de salvo fala dela ("As revisões não aparecem mais no sino."). */
  naFrase: string;
}

const CATEGORIAS: OpcaoDoSino[] = [
  {
    id: 'ESSENCIAIS',
    nome: 'Essenciais',
    descricao:
      'Seu certificado pronto, as respostas das suas perguntas nas aulas, o dia do que você combinou com um colega, os conteúdos indicados para você e as estreias que você pediu para lembrar.',
    opcional: false,
    naFrase: 'Os avisos essenciais',
  },
  {
    id: 'REVISOES',
    nome: 'Revisões',
    descricao:
      'A sugestão de rever um módulo uns dias depois de uma avaliação com erros: rever depois de um intervalo ajuda a fixar.',
    opcional: true,
    naFrase: 'As revisões',
  },
  {
    id: 'RITMO',
    nome: 'Seu ritmo',
    descricao: 'O resumo da semana às segundas e a hora de medir a sua curva de novo.',
    opcional: true,
    naFrase: 'Os avisos do seu ritmo',
  },
  {
    id: 'COMUNIDADE',
    nome: 'Comunidade',
    descricao:
      'Respostas às suas conversas e às que você segue, e conversas novas nos conteúdos que você segue.',
    opcional: true,
    naFrase: 'Os avisos da comunidade',
  },
  {
    id: 'NOVIDADES',
    nome: 'Novidades do portal',
    descricao: 'Conteúdos e módulos novos e o que estreia em breve.',
    opcional: true,
    naFrase: 'As novidades do portal',
  },
];

/**
 * Avisos e e-mails (/portal-lider/avisos/preferencias): o resumo semanal por e-mail (com a prévia de
 * como ele chega) e o que aparece no sino. Cada escolha salva na hora; o que é essencial não desliga.
 */
@Component({
  selector: 'app-preferencias-pagina',
  imports: [RouterLink, Icone],
  template: `
    <a class="voltar" routerLink="/portal-lider/avisos"
      ><app-icone nome="seta-esquerda" [tamanho]="20" />Avisos</a
    >
    <header class="cabeca">
      <h1>Avisos e e-mails</h1>
      <p>
        Escolha o que chega para você por e-mail e no sino. O essencial (seu certificado, os
        conteúdos indicados para você e as estreias que você pediu) aparece sempre.
      </p>
    </header>

    @if (conta.mentor()) {
      <p class="em-outra-tela">
        <app-icone nome="conversa" [tamanho]="20" />
        <span
          >Os e-mails das perguntas das suas aulas você escolhe em
          <a routerLink="/portal-lider/mentor" [queryParams]="{ avisos: 1 }">Perguntas das aulas</a
          >.</span
        >
      </p>
    }
    @if (mensagens.disponivel()) {
      <p class="em-outra-tela">
        <app-icone nome="mensagem" [tamanho]="20" />
        <span
          >O e-mail e o aviso das conversas com outros líderes você escolhe nos
          <a routerLink="/portal-lider/mensagens/ajustes">Ajustes das mensagens</a>.</span
        >
      </p>
    }
    @if (prefs(); as p) {
      <div class="grade">
        <section class="j-cartao" [class.largo]="mostrandoPrevia()" aria-labelledby="email-titulo">
          <h2 id="email-titulo" class="j-sobre">Por e-mail</h2>
          <div class="chave-linha">
            <div class="chave-textos">
              <p class="j-titulo" id="resumo-nome">Resumo semanal “Sua semana”</p>
              <p class="j-texto" id="resumo-descricao">
                Toda segunda de manhã: o seu tempo de estudo, o que você concluiu e o que chegou
                para você. Semana sem estudo e sem novidade não gera e-mail.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              class="chave"
              [attr.aria-checked]="p.resumoSemanal"
              aria-labelledby="resumo-nome"
              aria-describedby="resumo-descricao"
              [disabled]="salvando()"
              (click)="alternarResumo(p)"
            >
              <span class="chave-trilho" aria-hidden="true"><span class="chave-bola"></span></span>
            </button>
          </div>
          <!-- Ligado sem data: o envio ainda não começou no servidor (RESUMO_SEMANAL_ATIVO). Enquanto salva, a
               página ainda não sabe a data: fica só "Ligado." para não piscar um aviso que logo some. -->
          <p class="j-texto proximo">
            @if (!p.resumoSemanal) {
              Desligado: você não recebe o resumo por e-mail. Os avisos continuam no sino.
            } @else if (p.proximoResumo) {
              O próximo chega na {{ p.proximoResumo }}.
            } @else if (salvando()) {
              Ligado.
            } @else {
              Ligado. O envio do resumo ainda não começou: por enquanto, os avisos chegam no sino.
            }
          </p>
          <div class="j-acoes">
            <button
              type="button"
              class="j-botao j-botao-cinza"
              [attr.aria-expanded]="mostrandoPrevia()"
              aria-controls="previa-do-resumo"
              (click)="alternarPrevia()"
            >
              <app-icone nome="envelope" [tamanho]="20" />{{
                mostrandoPrevia() ? 'Esconder a prévia' : 'Ver como chega'
              }}
            </button>
          </div>
          @if (mostrandoPrevia()) {
            <div id="previa-do-resumo" class="previa">
              @if (previa(); as html) {
                <p class="previa-nota">
                  O e-mail desta semana, como ele sai. Na prévia, os links não abrem.
                </p>
                <iframe title="Prévia do e-mail Sua semana" [srcdoc]="html" sandbox=""></iframe>
              } @else if (erroDaPrevia()) {
                <p class="j-texto" role="alert">
                  Não deu para montar a prévia agora. Tente de novo em instantes.
                </p>
              } @else {
                <p class="j-texto" role="status">Montando a prévia…</p>
              }
            </div>
          }
          <p class="j-quem">
            <app-icone nome="cadeado" [tamanho]="16" />O resumo é só seu. Para parar de receber,
            desligue aqui ou use o link no fim de qualquer resumo.
          </p>
        </section>

        <section class="j-cartao" aria-labelledby="sino-titulo">
          <h2 id="sino-titulo" class="j-sobre">No sino</h2>
          <p class="j-titulo">O que aparece no sino</p>
          <fieldset class="categorias" [disabled]="salvando()">
            <legend class="sr-only">O que aparece no sino</legend>
            @for (c of categorias; track c.id) {
              <label class="categoria">
                <input
                  type="checkbox"
                  [checked]="!c.opcional || !p.sinoSem.includes(c.id)"
                  [disabled]="!c.opcional"
                  [attr.aria-describedby]="'desc-' + c.id"
                  (change)="alternarCategoria(p, c.id, $any($event.target).checked)"
                />
                <span class="categoria-textos">
                  <span class="categoria-nome">
                    {{ c.nome }}
                    @if (!c.opcional) {
                      <span class="sempre">sempre</span>
                    }
                  </span>
                  <span class="categoria-descricao" [id]="'desc-' + c.id">{{ c.descricao }}</span>
                </span>
              </label>
            }
          </fieldset>
          <p class="j-quem">
            <app-icone nome="cadeado" [tamanho]="16" />Seus avisos são só seus: nenhuma empresa vê o
            que chega para você.
          </p>
        </section>
      </div>
    } @else if (erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar as suas preferências agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="ler()">Tentar de novo</button>
      </div>
    } @else {
      <div class="grade" aria-busy="true">
        <p class="sr-only" role="status">Carregando as suas preferências</p>
        <div class="esqueleto" aria-hidden="true"></div>
        <div class="esqueleto" aria-hidden="true"></div>
      </div>
    }
    <p class="salvo" role="status">{{ status() }}</p>
  `,
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css'],
  styles: `
    .chave-linha {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-top: 6px;
    }
    .chave-textos .j-titulo {
      margin-top: 0;
    }
    .chave {
      display: grid;
      place-items: center;
      flex: none;
      width: 64px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: none;
      cursor: pointer;
    }
    .chave:disabled {
      cursor: progress;
    }
    .chave-trilho {
      position: relative;
      width: 52px;
      height: 32px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
      box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.5);
      transition: background-color 180ms;
    }
    .chave-bola {
      position: absolute;
      top: 4px;
      left: 4px;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: #fff;
      transition: transform 180ms var(--pl-curva);
    }
    .chave[aria-checked='true'] .chave-trilho {
      background: var(--pl-destaque);
      box-shadow: none;
    }
    .chave[aria-checked='true'] .chave-bola {
      transform: translateX(20px);
      background: var(--pl-sobre-destaque);
    }
    /* O que se escolhe em outra tela: as perguntas das aulas (o mentor) e as mensagens. */
    .em-outra-tela {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin: 0 var(--pl-margem) 16px;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(47, 203, 107, 0.14);
      font-size: 15px;
      line-height: 1.45;
    }
    .em-outra-tela app-icone {
      flex: none;
      color: var(--pl-destaque);
    }
    .em-outra-tela a {
      color: #fff;
      font-weight: 600;
      text-underline-offset: 4px;
    }
    .proximo {
      margin-top: 12px;
    }
    .previa {
      margin-top: 16px;
    }
    .previa-nota {
      margin: 0 0 8px;
      color: var(--pl-texto-3);
      font-size: 13px;
    }
    iframe {
      display: block;
      width: 100%;
      height: min(72vh, 760px);
      border: 0;
      border-radius: 14px;
      background: #eef1f6;
    }
    .categorias {
      margin: 14px 0 0;
      padding: 0;
      border: 0;
    }
    /* "categoria", não "opcao": .opcao é o cartão branco do questionário no CSS global. */
    .categoria {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      min-height: 48px;
      padding: 12px 0;
      border-top: 1px solid var(--pl-linha);
      cursor: pointer;
    }
    .categoria:first-of-type {
      border-top: 0;
    }
    .categoria input {
      flex: none;
      width: 22px;
      height: 22px;
      margin: 1px 0 0;
      accent-color: var(--pl-destaque);
      cursor: pointer;
    }
    .categoria input:disabled {
      cursor: not-allowed;
    }
    .categoria-textos {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .categoria-nome {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 16px;
      font-weight: 700;
    }
    .sempre {
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: var(--pl-texto-2);
      font-size: 12px;
      font-weight: 600;
    }
    .categoria-descricao {
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.45;
    }
    input:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 3px;
    }
    .salvo:not(:empty) {
      margin: 16px var(--pl-margem) 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.45;
    }
    @media (prefers-reduced-motion: reduce) {
      .chave-trilho,
      .chave-bola {
        transition: none;
      }
    }
  `,
})
export class PreferenciasPagina {
  protected readonly conta = inject(ContaPortal);
  protected readonly mensagens = inject(MensagensDoPortal);
  private readonly avisos = inject(AvisosDoPortal);
  private readonly sanitizador = inject(DomSanitizer);

  protected readonly categorias = CATEGORIAS;
  protected readonly prefs = signal<Preferencias | null>(null);
  protected readonly erro = signal(false);
  protected readonly salvando = signal(false);
  protected readonly status = signal('');
  protected readonly mostrandoPrevia = signal(false);
  protected readonly previa = signal<SafeHtml | null>(null);
  protected readonly erroDaPrevia = signal(false);

  constructor() {
    this.ler();
  }

  protected ler(): void {
    this.erro.set(false);
    this.avisos.preferencias().then(
      (p) => this.prefs.set(p),
      () => this.erro.set(true),
    );
  }

  protected alternarResumo(p: Preferencias): void {
    const ligar = !p.resumoSemanal;
    void this.salvar(
      { ...p, resumoSemanal: ligar },
      ligar ? 'Resumo semanal ligado.' : 'Resumo semanal desligado: você não recebe mais o e-mail.',
    );
  }

  protected alternarCategoria(p: Preferencias, id: Categoria, ligada: boolean): void {
    const sem = ligada ? p.sinoSem.filter((c) => c !== id) : [...p.sinoSem, id];
    const quem = CATEGORIAS.find((c) => c.id === id)?.naFrase ?? 'Os avisos';
    void this.salvar(
      { ...p, sinoSem: sem },
      ligada ? `${quem} voltam a aparecer no sino.` : `${quem} não aparecem mais no sino.`,
    );
  }

  protected alternarPrevia(): void {
    const mostrar = !this.mostrandoPrevia();
    this.mostrandoPrevia.set(mostrar);
    if (mostrar && !this.previa()) this.lerPrevia();
  }

  private lerPrevia(): void {
    this.erroDaPrevia.set(false);
    this.avisos.previa().then(
      // O HTML é o do nosso servidor (o mesmo do e-mail) e a moldura não roda nada (sandbox vazio).
      (html) => this.previa.set(this.sanitizador.bypassSecurityTrustHtml(html)),
      () => this.erroDaPrevia.set(true),
    );
  }

  private async salvar(nova: Preferencias, mensagem: string): Promise<void> {
    const antes = this.prefs();
    this.prefs.set(nova);
    this.salvando.set(true);
    try {
      this.prefs.set(await this.avisos.salvar(nova.resumoSemanal, nova.sinoSem));
      this.status.set(mensagem);
      // A prévia muda com as escolhas (o resumo desligado avisa que não sai).
      if (this.previa()) {
        this.previa.set(null);
        if (this.mostrandoPrevia()) this.lerPrevia();
      }
    } catch {
      this.prefs.set(antes);
      this.status.set('Não deu para salvar agora. Confira a conexão e tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }
}
