import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { Aula, Titulo } from '../catalogo';
import { Icone } from '../icone';
import { FormularioDaPergunta } from './formulario-da-pergunta';
import { CartaoDaPergunta } from './pergunta-ao-mentor';
import { PerguntaAoMentor, PerguntasDoPortal } from './perguntas-do-portal';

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

/**
 * As perguntas da aula dentro do player: o campo para perguntar ao mentor (formulario-da-pergunta.ts) e as perguntas
 * guardadas na aula, com as respostas. Quem ensina o conteúdo vê, no lugar do campo, o caminho para responder. A
 * equipe do painel só lê. Quem a abre decide onde ela fica (gaveta ou tela inteira); ela recebe o foco ao abrir.
 */
@Component({
  selector: 'app-perguntas-da-aula',
  imports: [RouterLink, Icone, FormularioDaPergunta, CartaoDaPergunta],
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
      @if (suaAula()) {
        <div class="sua-aula">
          <p><b>Você ensina este conteúdo.</b> As perguntas dos líderes chegam na sua tela.</p>
          <a
            class="tentar"
            routerLink="/portal-lider/mentor"
            [queryParams]="{ conteudo: titulo().id }"
            >Responder as perguntas</a
          >
        </div>
      } @else if (perguntas.podeEscrever()) {
        <app-formulario-da-pergunta
          [conteudo]="titulo().id"
          [aula]="aula().id"
          [tempo]="tempo()"
          [mentorResponde]="mentorResponde()"
        />
        <a class="minhas" routerLink="/portal-lider/minhas-perguntas"
          >Ver todas as minhas perguntas<app-icone nome="seta-direita" [tamanho]="16"
        /></a>
      } @else if (perguntas.somenteLeitura()) {
        <p class="so-leitura">
          <app-icone nome="olho" [tamanho]="18" /> Contas da equipe só leem a comunidade.
        </p>
      } @else {
        <p class="so-leitura">
          <app-icone nome="olho" [tamanho]="18" /> As perguntas ao mentor são dos líderes.
        </p>
      }

      @switch (leitura()?.estado) {
        @case ('pronta') {
          @if (lista().length) {
            <ul class="lista">
              @for (p of lista(); track p.id) {
                <li [id]="'pda-pergunta-' + p.id" tabindex="-1" [class.pedida]="p.id === pedida()">
                  <app-pergunta-ao-mentor
                    [pergunta]="p"
                    [conteudo]="titulo().id"
                    [mentorResponde]="mentorResponde()"
                    [suaAula]="suaAula()"
                    (irPara)="irPara.emit($event)"
                    (excluiu)="excluiu()"
                  />
                </li>
              }
            </ul>
          } @else {
            <p class="vazio">
              {{
                perguntas.podeEscrever() && !suaAula()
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
  /** A pergunta para abrir à vista (o aviso da resposta leva até ela, e não ao campo de perguntar). */
  readonly pedida = input<string | undefined>();
  /** O ponto do vídeo, em segundos, de um "aos 02:14". */
  readonly irPara = output<number>();
  readonly fechar = output<void>();

  protected readonly perguntas = inject(PerguntasDoPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly formulario = viewChild(FormularioDaPergunta);

  /** O que o leitor de tela ouve depois de excluir uma pergunta (o cartão sai da tela). */
  protected readonly anuncio = signal('');

  protected readonly leitura = computed(() =>
    this.perguntas.leitura(this.titulo().id, this.aula().id),
  );
  protected readonly lista = computed(() => {
    const l = this.leitura();
    return l?.estado === 'pronta' ? perguntasNaOrdem(l.perguntas) : [];
  });
  /** Enquanto a leitura não chega, conta com o mentor (o caso de quase todas as aulas). */
  protected readonly mentorResponde = computed(() => {
    const l = this.leitura();
    return l?.estado === 'pronta' ? l.mentorResponde : true;
  });
  protected readonly suaAula = computed(() => {
    const l = this.leitura();
    return l?.estado === 'pronta' && l.suaAula;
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
    // As perguntas da aula (de novo a cada aula; o player já pode ter pedido para a contagem do botão).
    effect(() => {
      const conteudo = this.titulo().id;
      const aula = this.aula().id;
      untracked(() => void this.perguntas.carregar(conteudo, aula));
    });
    afterNextRender(() => this.host.nativeElement.focus({ preventScroll: true }));
    // Uma vez, quando a lista chega: a gaveta rola até a pergunta do aviso (só ela rola, o player fica no lugar).
    let levou = false;
    effect(() => {
      const pedida = this.pedida();
      if (levou || !pedida || !this.lista().some((p) => p.id === pedida)) return;
      levou = true;
      afterNextRender(() => this.levarAte(pedida), { injector: this.injector });
    });
  }

  private levarAte(id: string): void {
    const alvo = document.getElementById(`pda-pergunta-${id}`);
    const corpo = this.host.nativeElement.querySelector('.corpo');
    if (!alvo || !corpo) return;
    corpo.scrollTop += alvo.getBoundingClientRect().top - corpo.getBoundingClientRect().top - 16;
    alvo.focus({ preventScroll: true });
  }

  protected tentarDeNovo(): void {
    void this.perguntas.carregar(this.titulo().id, this.aula().id, true);
  }

  /** Excluiu a sua pergunta: o cartão saiu, o foco volta para a gaveta e o leitor de tela ouve o que aconteceu. */
  protected excluiu(): void {
    this.formulario()?.esconderRecado();
    this.anuncio.set('Sua pergunta foi excluída.');
    this.host.nativeElement.focus({ preventScroll: true });
  }
}
