import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';

import { numero } from '../../compartilhado/formatos';
import { Aula, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { CartaoDaPergunta, pontoDoVideo } from './pergunta-ao-mentor';
import { PerguntaAoMentor, PerguntasDoPortal } from './perguntas-do-portal';

const LIMITE = 500;

/**
 * As perguntas de uma aula na ordem da gaveta: as suas primeiro (a mais nova no topo) e, depois, as dos colegas na ordem
 * do servidor (as mais marcadas e as respondidas antes, depois as mais novas).
 */
export function perguntasNaOrdem(perguntas: readonly PerguntaAoMentor[]): PerguntaAoMentor[] {
  return [
    ...perguntas.filter((p) => p.sua).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)),
    ...perguntas.filter((p) => !p.sua),
  ];
}

/** O que a pessoa começou a escrever em cada aula: fechar a gaveta (ou o Esc) não apaga. */
const rascunhos = new Map<string, string>();

/**
 * As perguntas ao mentor dentro do player: o campo para perguntar (sem o seu nome, com o ponto do vídeo) e as perguntas
 * guardadas na aula, com as respostas (GET /api/portal/comunidade/perguntas). A equipe do painel só lê. Quem a abre decide
 * onde ela fica (gaveta ou tela inteira); ela recebe o foco ao abrir.
 */
@Component({
  selector: 'app-perguntas-da-aula',
  imports: [FormField, Icone, CartaoDaPergunta],
  styleUrl: './perguntas-da-aula.css',
  host: { role: 'dialog', 'aria-labelledby': 'pda-titulo', tabindex: '-1' },
  template: `
    <header class="topo">
      <div class="cabeca">
        <h2 id="pda-titulo">
          Perguntas desta aula
          @if (total(); as n) {
            <span class="conta">{{ n }}</span>
          }
        </h2>
        <p class="aula">{{ aula().nome }}</p>
      </div>
      <button type="button" class="fechar" (click)="fechar.emit()" aria-label="Fechar as perguntas">
        <app-icone nome="fechar" [tamanho]="22" />
      </button>
    </header>

    <div class="corpo">
      @if (perguntas.podeEscrever()) {
        <form class="perguntar" (submit)="enviar($event)" novalidate>
          <label class="rotulo" for="pda-duvida">Sua dúvida sobre esta aula</label>
          <textarea
            #campo
            id="pda-duvida"
            class="campo"
            rows="3"
            autocapitalize="sentences"
            [formField]="formulario.texto"
            [attr.aria-invalid]="faltaTexto()"
            [attr.aria-describedby]="
              faltaTexto()
                ? 'pda-erro pda-contador pda-privacidade'
                : 'pda-contador pda-privacidade'
            "
            (input)="enviada.set(false)"
          ></textarea>
          <div class="sob-campo">
            @if (faltaTexto()) {
              <p id="pda-erro" class="erro">Escreva a sua dúvida antes de enviar.</p>
            }
            <span id="pda-contador" class="contador"
              >{{ tamanho() }} de {{ limite }}<span class="sr-only"> caracteres</span></span
            >
          </div>
          @if (ponto(); as p) {
            <label class="marcar">
              <input type="checkbox" [formField]="formulario.marcarPonto" />
              Marcar o ponto do vídeo ({{ p }})
            </label>
          }
          <button type="submit" class="enviar" [attr.aria-disabled]="enviando() || null">
            {{ enviando() ? 'Enviando…' : 'Enviar ao mentor' }}
          </button>
          @if (falhaAoEnviar(); as f) {
            <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="18" />{{ f }}</p>
          }
          <p id="pda-privacidade" class="privacidade">
            <app-icone nome="cadeado" [tamanho]="16" />Seu nome não aparece para ninguém. A resposta
            do mentor fica guardada nesta aula.
          </p>
        </form>

        <p class="confirmacao" role="status">
          @if (enviada()) {
            <app-icone nome="ok" [tamanho]="18" />Pergunta enviada. Quando o mentor responder, a
            resposta aparece aqui.
          }
        </p>
      } @else if (perguntas.somenteLeitura()) {
        <p class="so-leitura">
          <app-icone nome="olho" [tamanho]="18" /> Contas da equipe só leem a comunidade.
        </p>
      } @else {
        <p class="so-leitura">
          <app-icone nome="olho" [tamanho]="18" /> As perguntas ao mentor são dos líderes que
          fizeram o diagnóstico.
        </p>
      }

      @switch (leitura()?.estado) {
        @case ('pronta') {
          @if (lista().length) {
            <ul class="lista">
              @for (p of lista(); track p.id) {
                <li>
                  <app-pergunta-ao-mentor
                    [pergunta]="p"
                    [conteudo]="titulo().id"
                    [aula]="aula().id"
                    [mentor]="mentor()"
                    (irPara)="irPara.emit($event)"
                    (excluiu)="excluiu()"
                  />
                </li>
              }
            </ul>
          } @else {
            <p class="vazio">
              {{
                perguntas.podeEscrever()
                  ? 'Ainda não há perguntas nesta aula. A primeira pode ser a sua.'
                  : 'Ainda não há perguntas nesta aula.'
              }}
            </p>
          }
        }
        @case ('falhou') {
          <div class="erro-da-lista" role="alert">
            <p><app-icone nome="alerta" [tamanho]="18" /> {{ erroDaLista() }}</p>
            <button type="button" class="tentar" (click)="tentarDeNovo()">Tentar de novo</button>
          </div>
        }
        @default {
          <p class="carregando" role="status">
            <span class="girando" aria-hidden="true"></span> Abrindo as perguntas desta aula…
          </p>
        }
      }
      <p class="sr-only" role="status">{{ anuncio() }}</p>
    </div>
  `,
})
export class PerguntasDaAula {
  readonly titulo = input.required<Titulo>();
  readonly aula = input.required<Aula>();
  /** Onde o vídeo está, em segundos (o ponto que a pergunta marca). */
  readonly tempo = input(0);
  /** O ponto do vídeo, em segundos, de um "aos 02:14". */
  readonly irPara = output<number>();
  readonly fechar = output<void>();

  protected readonly perguntas = inject(PerguntasDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');

  protected readonly limite = LIMITE;

  private readonly chave = computed(() => `${this.titulo().id}|${this.aula().id}`);
  /** O texto e o "marcar o ponto"; trocar de aula traz o rascunho daquela aula. */
  protected readonly modelo = linkedSignal(() => ({
    texto: rascunhos.get(this.chave()) ?? '',
    marcarPonto: true,
  }));
  /** O limite vira o maxlength do campo (o navegador não deixa passar). */
  protected readonly formulario = form(this.modelo, (c) => maxLength(c.texto, LIMITE));
  private readonly tentou = signal(false);
  protected readonly enviada = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falhaAoEnviar = signal<string | null>(null);
  /** O que o leitor de tela ouve depois de excluir uma pergunta (o cartão sai da tela). */
  protected readonly anuncio = signal('');

  protected readonly tamanho = computed(() => this.modelo().texto.length);
  protected readonly faltaTexto = computed(() => this.tentou() && !this.modelo().texto.trim());
  /** O vídeo ainda no começo não tem ponto para marcar. */
  protected readonly ponto = computed(() =>
    this.tempo() >= 1 ? pontoDoVideo(this.tempo()) : null,
  );

  protected readonly mentor = computed(() => {
    const nome = this.titulo().mentores[0];
    return nome ? this.catalogo.mentor(nome) : null;
  });
  protected readonly leitura = computed(() =>
    this.perguntas.leitura(this.titulo().id, this.aula().id),
  );
  protected readonly lista = computed(() => {
    const l = this.leitura();
    return l?.estado === 'pronta' ? perguntasNaOrdem(l.perguntas) : [];
  });
  protected readonly erroDaLista = computed(() => {
    const l = this.leitura();
    return l?.estado === 'falhou' ? l.erro : '';
  });
  /** Quantas perguntas a aula guarda (nada enquanto elas chegam). */
  protected readonly total = computed(() =>
    this.leitura()?.estado === 'pronta' ? numero(this.lista().length) : null,
  );

  constructor() {
    effect(() => rascunhos.set(this.chave(), this.modelo().texto));
    // As perguntas da aula (de novo a cada aula; o player já pode ter pedido para a contagem do botão).
    effect(() => {
      const conteudo = this.titulo().id;
      const aula = this.aula().id;
      untracked(() => void this.perguntas.carregar(conteudo, aula));
    });
    afterNextRender(() => this.host.nativeElement.focus({ preventScroll: true }));
  }

  protected tentarDeNovo(): void {
    void this.perguntas.carregar(this.titulo().id, this.aula().id, true);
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
    const conteudo = this.titulo().id;
    const aula = this.aula().id;
    const chave = this.chave();
    const noVideo = marcarPonto && this.ponto() ? Math.floor(this.tempo()) : null;
    this.enviando.set(true);
    this.falhaAoEnviar.set(null);
    const r = await this.perguntas.perguntar(conteudo, aula, limpo, noVideo);
    this.enviando.set(false);
    if ('erro' in r) {
      this.falhaAoEnviar.set(r.erro);
      return;
    }
    // Enviada: o rascunho daquela aula sai (a pessoa pode ter trocado de aula enquanto ela ia).
    rascunhos.delete(chave);
    if (this.chave() === chave) {
      this.modelo.set({ texto: '', marcarPonto: true });
      this.tentou.set(false);
      this.enviada.set(true);
    }
  }

  /** Excluiu a sua pergunta: o cartão saiu, o foco volta para a gaveta e o leitor de tela ouve o que aconteceu. */
  protected excluiu(): void {
    this.anuncio.set('Sua pergunta foi excluída.');
    this.host.nativeElement.focus({ preventScroll: true });
  }
}
