import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  effect,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';

import { dataCompleta, numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { fimDaPausa } from '../mensagens/regras-das-mensagens';
import {
  AlvoDaModeracao,
  ComunidadeDoPortal,
  ContestacaoDoAutor,
  DecisaoDaModeracao,
  falhaDe,
} from './comunidade-do-portal';
import { MolduraDaComunidade } from './moldura-da-comunidade';
import { motivoDe } from './motivos-da-denuncia';

/** Até onde vai a contestação (a mesma conta do servidor). */
const LIMITE = 1000;

type Leitura = 'lendo' | 'pronta' | 'nao-existe' | 'falhou';

interface Palavras {
  uma: string;
  a: string;
  ela: string;
  /** Onde ela estava, depois de "voltou para" e, com "n", de "continua": "a comunidade", "a aula". */
  onde: string;
  texto: string;
}

/** As palavras de cada alvo: "uma conversa sua", "A sua conversa", "ela". */
const PALAVRAS: Record<AlvoDaModeracao, Palavras> = {
  post: {
    uma: 'uma conversa sua',
    a: 'A sua conversa',
    ela: 'ela',
    onde: 'a comunidade',
    texto: 'O que estava escrito',
  },
  resposta: {
    uma: 'uma resposta sua',
    a: 'A sua resposta',
    ela: 'ela',
    onde: 'a comunidade',
    texto: 'O que estava escrito',
  },
  pergunta: {
    uma: 'uma pergunta sua',
    a: 'A sua pergunta',
    ela: 'ela',
    onde: 'a aula',
    texto: 'O que estava escrito',
  },
  perfil: {
    uma: 'o seu perfil',
    a: 'O seu perfil',
    ela: 'ele',
    onde: 'a comunidade',
    texto: 'O que estava no perfil',
  },
  mensagens: {
    uma: 'as suas mensagens',
    a: 'As suas mensagens',
    ela: 'elas',
    onde: 'a comunidade',
    texto: '',
  },
};

/**
 * As mensagens não saem do ar: a pessoa fica um tempo sem poder escrever. O texto delas não se repete aqui. No fim da
 * pausa, {resto} diz se ela já pode conversar ou se outra decisão ainda vale (e aí o título é o de comOutra).
 */
const DAS_MENSAGENS = {
  restaurado: {
    titulo: 'As suas mensagens voltaram',
    comOutra: 'Desfizemos esta decisão',
    texto: 'Revimos a sua contestação. {resto}',
    decisao: 'Desfeita depois da contestação',
  },
  liberado: {
    titulo: 'As suas mensagens voltaram',
    comOutra: 'Esta pausa acabou',
    texto: 'A equipe encerrou a pausa em {data}. {resto}',
    decisao: 'Pausa encerrada',
  },
  acabou: {
    titulo: 'A pausa das suas mensagens acabou',
    comOutra: 'Esta pausa acabou',
    texto: 'A pausa acabou em {data}. {resto}',
    decisao: 'Mensagens pausadas',
  },
  removido: {
    titulo: 'Pausamos as suas mensagens',
    texto:
      'Alguém da plataforma analisou uma denúncia e viu que mensagens suas não seguem as regras da comunidade. As mensagens denunciadas foram apagadas; o resto das conversas continua com você.',
    decisao: 'Mensagens pausadas',
  },
  /** Sem pausa, não há o que contar: o servidor nem abre a página de uma denúncia em análise ou sem problema. */
  mantido: {
    titulo: 'As suas mensagens continuam',
    texto: 'Você não precisa fazer nada.',
    decisao: 'Sem mudança',
  },
} as const;

/**
 * /portal-lider/comunidade/moderacao/<id>: o que a moderação decidiu sobre algo seu (o aviso do sino leva até aqui). O
 * trecho do que foi denunciado, o motivo, a decisão e a data e, até o prazo (30 dias depois da remoção), o "Contestar a
 * decisão". Depois de contestar, a página mostra como está a contestação. Só a pessoa que escreveu vê (o servidor devolve
 * 404 para os outros). O aplicativo a abre no navegador (?no-app), sem o resto do portal em volta.
 */
@Component({
  selector: 'app-moderacao-pagina',
  imports: [RouterLink, FormField, Icone, MolduraDaComunidade],
  styleUrls: [
    '../jornada/jornada-base.css',
    './comunidade-base.css',
    './estados-da-comunidade.css',
  ],
  styles: `
    .cartao {
      margin-top: 8px;
      padding: 22px 20px;
      border-radius: 20px;
      background: var(--pl-superficie);
    }
    @media (min-width: 64rem) {
      .cartao {
        padding: 28px 32px;
      }
    }
    .c-titulo {
      margin-top: 6px;
    }
    .c-titulo:focus,
    .contestada:focus {
      outline: none;
    }
    .fatos {
      display: grid;
      gap: 12px;
      margin: 20px 0 0;
    }
    @media (min-width: 40rem) {
      .fatos {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    .fatos div {
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.05);
    }
    .fatos dt {
      color: var(--pl-texto-3);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .fatos dd {
      margin: 4px 0 0;
      font-size: 15px;
      font-weight: 600;
      line-height: 1.4;
    }
    .trecho {
      margin: 20px 0 0;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(0, 0, 0, 0.25);
      box-shadow: inset 3px 0 0 rgba(255, 255, 255, 0.28);
    }
    .trecho figcaption {
      color: var(--pl-texto-2);
      font-size: 13px;
      font-weight: 600;
    }
    .trecho blockquote {
      margin: 6px 0 0;
      font-size: 16px;
      line-height: 1.5;
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    .secao {
      margin-top: 28px;
      padding-top: 24px;
      border-top: 1px solid var(--pl-linha);
    }
    .contador-linha {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-top: 6px;
      color: var(--pl-texto-2);
      font-size: 13px;
      line-height: 1.4;
    }
    .contador {
      margin-left: auto;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .erro-campo {
      color: #ffb3b3;
    }
    .c-campo[aria-invalid='true'] {
      border-color: #ff9a9a;
    }
    .c-campo:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .j-botao[aria-disabled='true'] {
      cursor: progress;
      opacity: 0.7;
    }
    .estado {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin-top: 14px;
      padding: 14px 16px;
      border-radius: 14px;
      font-size: 15px;
      line-height: 1.45;
    }
    .estado app-icone {
      flex: none;
      margin-top: 2px;
    }
    .estado[data-tom='espera'] {
      background: rgba(255, 255, 255, 0.06);
      color: var(--pl-texto-2);
    }
    .estado[data-tom='bom'] {
      background: rgba(47, 203, 107, 0.12);
      color: #c9f5da;
    }
    .estado[data-tom='bom'] app-icone {
      color: var(--pl-destaque);
    }
    .estado[data-tom='mantido'] {
      background: rgba(255, 255, 255, 0.06);
      color: var(--pl-texto-2);
    }
    .enviada {
      margin-top: 10px;
      color: var(--pl-texto-3);
      font-size: 13px;
    }
    .leitura-prazo {
      margin: 24px 0 0;
    }
    .esqueleto-topo {
      height: 120px;
    }
    .esqueleto-trecho {
      height: 180px;
    }
    .abrindo {
      display: grid;
      gap: 16px;
      margin-top: 8px;
    }
  `,
  template: `
    <app-moldura-da-comunidade [cabeca]="false" [trilho]="false">
      <a class="voltar so-no-site" [routerLink]="volta().link">
        <app-icone nome="seta-esquerda" [tamanho]="20" /> {{ volta().nome }}
      </a>

      @switch (leitura()) {
        @case ('lendo') {
          <div class="abrindo" role="status">
            <h1 class="sr-only">Abrindo a decisão…</h1>
            <span class="c-esqueleto esqueleto-topo" aria-hidden="true"></span>
            <span class="c-esqueleto esqueleto-trecho" aria-hidden="true"></span>
          </div>
        }
        @case ('nao-existe') {
          <section class="cartao" aria-labelledby="moderacao-nao-existe">
            <h1 id="moderacao-nao-existe" class="c-titulo">
              Esta decisão não existe ou não é sua.
            </h1>
            <p class="c-texto">
              Confira se você abriu o link do aviso no sino com a mesma conta. As decisões da
              moderação só aparecem para quem escreveu.
            </p>
            <div class="j-acoes so-no-site">
              <a class="j-botao j-botao-verde" routerLink="/portal-lider/comunidade"
                >Ir para o mural</a
              >
            </div>
          </section>
        }
        @case ('falhou') {
          <section class="cartao" aria-labelledby="moderacao-falhou">
            <h1 id="moderacao-falhou" class="c-titulo">A decisão não abriu</h1>
            <div class="c-erro" role="alert">
              <p><app-icone nome="alerta" [tamanho]="18" /> {{ falha() }}</p>
              <button type="button" class="j-botao j-botao-cinza" (click)="ler()">
                Tentar de novo
              </button>
            </div>
          </section>
        }
        @default {
          @if (decisao(); as d) {
            <article class="cartao" aria-labelledby="moderacao-titulo">
              <p class="c-sobre">Moderação da comunidade</p>
              <h1 id="moderacao-titulo" class="c-titulo">{{ titulo() }}</h1>
              <p class="c-texto">{{ explicacao() }}</p>

              <dl class="fatos">
                <div>
                  <dt>Motivo</dt>
                  <dd>{{ motivo() }}</dd>
                </div>
                <div>
                  <dt>Decisão</dt>
                  <dd>{{ nomeDaDecisao() }}</dd>
                </div>
                <div>
                  <dt>Data</dt>
                  <dd>{{ d.decididaEm ? dataCompleta(d.decididaEm) : 'Ainda em revisão' }}</dd>
                </div>
              </dl>

              @if (daEquipe(); as texto) {
                <figure class="trecho">
                  <figcaption>O que a equipe explicou</figcaption>
                  <blockquote>{{ texto }}</blockquote>
                </figure>
              }

              @if (d.trecho && d.alvo !== 'mensagens') {
                <figure class="trecho">
                  <figcaption>{{ palavras().texto }}</figcaption>
                  <blockquote>{{ d.trecho }}</blockquote>
                </figure>
              }

              @if (contestacao(); as c) {
                <section class="secao" aria-labelledby="moderacao-contestacao">
                  <h2 id="moderacao-contestacao" class="c-titulo-pequeno contestada" tabindex="-1">
                    Sua contestação
                  </h2>
                  <figure class="trecho">
                    <figcaption>O que você escreveu</figcaption>
                    <blockquote>{{ c.argumento }}</blockquote>
                  </figure>
                  <p class="enviada">Enviada em {{ dataCompleta(c.criadaEm) }}</p>
                  @switch (situacaoDa(c)) {
                    @case ('restaurado') {
                      <p class="estado" data-tom="bom">
                        <app-icone nome="ok" [tamanho]="18" />
                        <span
                          >Revimos e você tem razão:
                          {{
                            d.alvo !== 'mensagens'
                              ? palavras().ela + ' voltou para ' + palavras().onde
                              : outraPausa()
                                ? 'esta decisão foi desfeita'
                                : 'as suas mensagens voltaram'
                          }}{{ c.decididaEm ? ' em ' + dataCompleta(c.decididaEm) : '' }}.</span
                        >
                      </p>
                    }
                    @case ('mantido') {
                      <p class="estado" data-tom="mantido">
                        <app-icone nome="info" [tamanho]="18" />
                        <span
                          >Revimos a sua contestação e a decisão foi mantida{{
                            c.decididaEm ? ' em ' + dataCompleta(c.decididaEm) : ''
                          }}. Obrigado por explicar o seu lado.</span
                        >
                      </p>
                    }
                    @default {
                      @if (!d.liberadaEm) {
                        <p class="estado" data-tom="espera">
                          <app-icone nome="relogio" [tamanho]="18" />
                          <span
                            >Em revisão. Alguém da plataforma lê a sua contestação em até 24 horas,
                            e a resposta chega no sino.</span
                          >
                        </p>
                      }
                    }
                  }
                </section>
              } @else if (podeContestar()) {
                <section class="secao" aria-labelledby="moderacao-contestar">
                  <h2 id="moderacao-contestar" class="c-titulo-pequeno">Contestar a decisão</h2>
                  <p class="c-texto">
                    Se você acha que foi um engano, conte por quê. Alguém da plataforma revê em até
                    24 horas e a resposta chega no sino.
                  </p>
                  <form (submit)="contestar($event)" novalidate>
                    <label class="c-rotulo" for="moderacao-argumento"
                      >Por que você acha que foi um engano?</label
                    >
                    <textarea
                      #campo
                      id="moderacao-argumento"
                      class="c-campo"
                      rows="5"
                      autocapitalize="sentences"
                      [formField]="formulario.argumento"
                      [attr.aria-invalid]="faltaTexto() || null"
                      [attr.aria-describedby]="
                        faltaTexto()
                          ? 'moderacao-erro moderacao-prazo moderacao-contador'
                          : 'moderacao-prazo moderacao-contador'
                      "
                    ></textarea>
                    <div class="contador-linha">
                      @if (faltaTexto()) {
                        <span id="moderacao-erro" class="erro-campo"
                          >Escreva por que você acha que a decisão foi um engano.</span
                        >
                      } @else {
                        <span id="moderacao-prazo">Você pode contestar até {{ prazo() }}.</span>
                      }
                      <span id="moderacao-contador" class="contador"
                        >{{ tamanho() }} de {{ limite
                        }}<span class="sr-only"> caracteres</span></span
                      >
                    </div>
                    @if (falhaAoEnviar(); as f) {
                      <div class="c-erro" role="alert">
                        <p><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
                      </div>
                    }
                    <div class="j-acoes">
                      <button
                        type="submit"
                        class="j-botao j-botao-verde"
                        [attr.aria-disabled]="enviando() || null"
                      >
                        {{ enviando() ? 'Enviando…' : 'Enviar a contestação' }}
                      </button>
                    </div>
                  </form>
                </section>
              } @else if (removido() && d.contestavelAte && !d.liberadaEm) {
                <p class="c-so-leitura leitura-prazo">
                  <app-icone nome="relogio" [tamanho]="18" /> O prazo para contestar terminou em
                  {{ dataCompleta(d.contestavelAte) }}.
                </p>
              }

              <p class="c-aviso">
                <app-icone nome="cadeado" [tamanho]="16" /> Só você vê esta página. Não contamos a
                ninguém quem denunciou.
              </p>
            </article>
          }
        }
      }
      <p class="sr-only" role="status">{{ anuncio() }}</p>
    </app-moldura-da-comunidade>
  `,
})
export class ModeracaoPagina {
  /** A denúncia (o :id do endereço do aviso). */
  readonly id = input<string>();

  private readonly estado = inject(ComunidadeDoPortal);
  private readonly injector = inject(Injector);
  private readonly documento = inject(DOCUMENT);
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');

  protected readonly limite = numero(LIMITE);
  protected readonly dataCompleta = dataCompleta;

  protected readonly leitura = signal<Leitura>('lendo');
  protected readonly falha = signal<string | null>(null);
  protected readonly decisao = signal<DecisaoDaModeracao | null>(null);
  /** O relógio da página: o prazo de contestar pode acabar com ela aberta. */
  private readonly agora = signal(Date.now());

  private readonly modelo = signal({ argumento: '' });
  protected readonly formulario = form(this.modelo, (c) => maxLength(c.argumento, LIMITE));
  protected readonly tamanho = computed(() => numero(this.modelo().argumento.length));
  private readonly tentou = signal(false);
  protected readonly faltaTexto = computed(() => this.tentou() && !this.modelo().argumento.trim());
  protected readonly enviando = signal(false);
  protected readonly falhaAoEnviar = signal<string | null>(null);
  protected readonly anuncio = signal('');

  protected readonly palavras = computed(() => PALAVRAS[this.decisao()?.alvo ?? 'post']);
  /** Quem teve uma pergunta removida pode nem ter entrado na comunidade: volta para as perguntas dele. */
  protected readonly volta = computed(() =>
    this.decisao()?.alvo === 'pergunta'
      ? { nome: 'Minhas perguntas', link: '/portal-lider/minhas-perguntas' }
      : { nome: 'Voltar ao mural', link: '/portal-lider/comunidade' },
  );
  private readonly situacao = computed(() => (this.decisao()?.situacao ?? '').toLowerCase());
  protected readonly removido = computed(() => this.situacao() === 'removido');
  protected readonly contestacao = computed(() => this.decisao()?.contestacao ?? null);
  private readonly restaurado = computed(() => {
    const c = this.contestacao();
    return !!c && this.situacaoDa(c) === 'restaurado';
  });

  protected readonly motivo = computed(() => {
    const d = this.decisao();
    return d?.motivoNome || motivoDe(d?.motivo)?.rotulo || 'Outro motivo';
  });
  /** Quando a pausa das mensagens acabou: a equipe liberou antes, ou o prazo passou (nula: ainda vale, ou não houve). */
  private readonly fimDela = computed(() => {
    const d = this.decisao();
    if (d?.liberadaEm) return d.liberadaEm;
    return d?.pausadaAte && Date.parse(d.pausadaAte) <= this.agora() ? d.pausadaAte : null;
  });
  /** Até quando outra decisão ainda segura as mensagens: "até 30 de dezembro, às 14h" (nula: nenhuma). */
  protected readonly outraPausa = computed(() => {
    const ate = this.decisao()?.outraPausaAte;
    return ate && Date.parse(ate) > this.agora() ? fimDaPausa(ate, this.agora()) : null;
  });
  /** A decisão sobre as mensagens, com as palavras dela (nula nos outros alvos). */
  private readonly dasMensagens = computed(() => {
    if (this.decisao()?.alvo !== 'mensagens') return null;
    if (this.restaurado()) return DAS_MENSAGENS.restaurado;
    if (this.fimDela()) return DAS_MENSAGENS[this.decisao()?.liberadaEm ? 'liberado' : 'acabou'];
    return this.removido() ? DAS_MENSAGENS.removido : DAS_MENSAGENS.mantido;
  });
  protected readonly nomeDaDecisao = computed(() => {
    const m = this.dasMensagens();
    if (m) return m.decisao;
    if (this.restaurado()) return 'Restaurado depois da contestação';
    if (this.removido()) return 'Removido';
    return this.situacao() === 'mantido' ? 'Mantido' : 'Em revisão';
  });
  protected readonly titulo = computed(() => {
    const m = this.dasMensagens();
    if (m) return this.outraPausa() && 'comOutra' in m ? m.comOutra : m.titulo;
    const p = this.palavras();
    if (this.restaurado()) return `${p.a} voltou para ${p.onde}`;
    if (this.removido()) {
      return this.decisao()?.alvo === 'perfil'
        ? 'Removemos o seu perfil da comunidade'
        : `Removemos ${p.uma}`;
    }
    return this.situacao() === 'mantido' ? `${p.a} continua n${p.onde}` : `${p.a} está em revisão`;
  });
  protected readonly explicacao = computed(() => {
    const m = this.dasMensagens();
    const pausa = this.decisao()?.pausadaAte;
    const outra = this.outraPausa();
    if (m === DAS_MENSAGENS.removido && pausa) {
      const alem = outra ? ` Outra decisão vale por mais tempo: ${outra}.` : '';
      return `${m.texto} A pausa vale ${fimDaPausa(pausa, this.agora())}.${alem}`;
    }
    if (m) {
      const resto = outra
        ? `Outra decisão ainda vale: as suas mensagens ficam pausadas ${outra}.`
        : 'Você já pode conversar de novo.';
      return m.texto.replace('{data}', dataCompleta(this.fimDela())).replace('{resto}', resto);
    }
    const p = this.palavras();
    if (this.restaurado())
      return this.decisao()?.alvo === 'pergunta'
        ? `Revimos a sua contestação e ${p.ela} está de novo n${p.onde}.`
        : `Revimos a sua contestação e ${p.ela} aparece de novo para todos.`;
    if (this.removido()) {
      return `Alguém da plataforma reviu uma denúncia e viu que ${p.ela} não segue as regras da comunidade. Por isso, ${p.ela} não aparece mais para ninguém.`;
    }
    return this.situacao() === 'mantido'
      ? `Alguém da plataforma reviu uma denúncia e ${p.ela} continua n${p.onde}. Você não precisa fazer nada.`
      : 'Recebemos uma denúncia e alguém da plataforma vai rever. Você recebe um aviso no sino quando houver uma decisão.';
  });
  /** A explicação de quem decidiu, além do motivo. Se a contestação desfez a decisão, ela não vale mais. */
  protected readonly daEquipe = computed(() =>
    this.removido() && !this.restaurado() ? this.decisao()?.explicacao?.trim() || null : null,
  );
  /** Removido, sem contestação e dentro do prazo (30 dias depois da decisão). */
  protected readonly podeContestar = computed(() => {
    const d = this.decisao();
    if (!d || !this.removido() || d.contestacao || !d.contestavelAte || d.liberadaEm) return false;
    const ate = Date.parse(d.contestavelAte);
    return Number.isFinite(ate) && ate > this.agora();
  });
  protected readonly prazo = computed(() => dataCompleta(this.decisao()?.contestavelAte));

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => void this.ler(id));
    });
    const relogio = setInterval(() => this.agora.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
  }

  protected situacaoDa(c: ContestacaoDoAutor): string {
    return (c.situacao ?? '').toLowerCase();
  }

  protected async ler(id = this.id()): Promise<void> {
    if (!id) {
      this.leitura.set('nao-existe');
      return;
    }
    if (this.decisao()?.id !== id) this.decisao.set(null);
    this.leitura.set('lendo');
    this.falha.set(null);
    try {
      const d = await this.estado.lerModeracao(id);
      if (id !== this.id()) return;
      this.agora.set(Date.now());
      this.decisao.set(d);
      this.leitura.set(d ? 'pronta' : 'nao-existe');
    } catch (e) {
      if (id !== this.id()) return;
      this.leitura.set('falhou');
      this.falha.set(
        falhaDe(e, 'Não deu para abrir esta decisão agora. Confira a internet e tente de novo.'),
      );
    }
  }

  protected async contestar(evento: Event): Promise<void> {
    evento.preventDefault();
    const d = this.decisao();
    if (!d || this.enviando()) return;
    const argumento = this.modelo().argumento.trim();
    if (!argumento) {
      this.tentou.set(true);
      this.campo()?.nativeElement.focus();
      return;
    }
    this.enviando.set(true);
    this.falhaAoEnviar.set(null);
    const falha = await this.estado.contestar(d.id, argumento);
    this.enviando.set(false);
    if (falha) {
      this.falhaAoEnviar.set(falha);
      return;
    }
    // Enviada: a página mostra a contestação em revisão na hora (e lê de novo do servidor, sem tirar nada da tela).
    this.decisao.set({
      ...d,
      contestacao: {
        argumento,
        criadaEm: new Date().toISOString(),
        situacao: 'aberta',
        decididaEm: null,
      },
    });
    this.modelo.set({ argumento: '' });
    this.tentou.set(false);
    this.anuncio.set('Contestação enviada. A resposta chega no sino em até 24 horas.');
    afterNextRender(() => this.documento.getElementById('moderacao-contestacao')?.focus(), {
      injector: this.injector,
    });
    void this.estado.lerModeracao(d.id).then(
      (nova) => {
        if (nova?.contestacao && nova.id === this.id()) this.decisao.set(nova);
      },
      () => undefined,
    );
  }
}
