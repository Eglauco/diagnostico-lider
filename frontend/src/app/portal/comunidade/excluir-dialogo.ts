import { DOCUMENT } from '@angular/common';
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

/**
 * A confirmação de excluir o seu post ou a sua resposta, no molde das janelas do portal (a do cancelamento de um pedido
 * da Store): o que vai acontecer, o botão de excluir e o de manter. Não tem "Desfazer": por isso a pergunta vem antes.
 * Abre sozinha ao entrar na tela; quem usa passa a ação (`excluir`), que devolve nulo ou o que deu errado, e a janela
 * fica aberta com a mensagem até dar certo ou a pessoa desistir.
 */
@Component({
  selector: 'app-excluir-dialogo',
  imports: [Icone],
  template: `
    <dialog
      #dialogo
      aria-labelledby="excluir-titulo"
      aria-describedby="excluir-texto"
      (click)="fecharPeloFundo($event)"
      (close)="fechou.emit()"
    >
      <div class="d-corpo">
        <div class="d-topo">
          <h2 id="excluir-titulo" class="d-titulo">{{ titulo() }}</h2>
          <button type="button" class="d-fechar" aria-label="Fechar sem excluir" (click)="fechar()">
            <app-icone nome="fechar" [tamanho]="22" />
          </button>
        </div>
        <p id="excluir-texto" class="j-texto">{{ texto() }}</p>
        @if (falha(); as f) {
          <p class="falha" role="alert">
            <app-icone nome="alerta" [tamanho]="18" /><span>{{ f }}</span>
          </p>
        }
        <div class="j-acoes acoes">
          <button
            type="button"
            class="j-botao perigo"
            [attr.aria-disabled]="excluindo()"
            (click)="confirmar()"
          >
            <app-icone nome="lixeira" [tamanho]="20" />
            {{
              excluindo()
                ? 'Excluindo…'
                : oQue() === 'post'
                  ? 'Excluir a conversa'
                  : 'Excluir a resposta'
            }}
          </button>
          <button type="button" class="j-botao j-botao-cinza" (click)="fechar()">
            {{ oQue() === 'post' ? 'Manter a conversa' : 'Manter a resposta' }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styleUrls: ['../jornada/jornada-base.css', '../jornada/dialogo-da-jornada.css'],
  styles: `
    .acoes {
      flex-direction: column;
      align-items: stretch;
      margin-top: 22px;
    }
    .acoes .j-botao {
      width: 100%;
    }
    .perigo {
      background: rgba(255, 143, 133, 0.16);
      color: #ffb3ab;
    }
    .perigo:hover {
      background: rgba(255, 143, 133, 0.26);
    }
    .j-botao:focus-visible,
    .d-fechar:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .falha {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin: 14px 0 0;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(255, 107, 107, 0.12);
      color: #ffd2d2;
      font-size: 15px;
      line-height: 1.45;
    }
    .falha app-icone {
      flex: none;
      margin-top: 2px;
      color: #ff8a8a;
    }
  `,
})
export class ExcluirDialogo {
  /** O que vai ser excluído: a sua conversa (o post) ou a sua resposta. */
  readonly oQue = input<'post' | 'resposta'>('post');
  /** Exclui de fato: nulo quando deu certo, ou o que deu errado. */
  readonly excluir = input.required<() => Promise<string | null>>();
  /** Excluiu (a janela já fechou). */
  readonly excluiu = output<void>();
  /** Fechou, com ou sem excluir. */
  readonly fechou = output<void>();

  protected readonly excluindo = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly titulo = computed(() =>
    this.oQue() === 'post' ? 'Excluir a sua conversa?' : 'Excluir a sua resposta?',
  );
  protected readonly texto = computed(() =>
    this.oQue() === 'post'
      ? 'Ela some do mural e das páginas dos conteúdos para todos, com as respostas dos colegas. Não dá para desfazer.'
      : 'Ela some da conversa para todos. Não dá para desfazer.',
  );

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly foco = inject(DOCUMENT).activeElement;
  private readonly origem = this.foco instanceof HTMLElement ? this.foco : null;

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected async confirmar(): Promise<void> {
    if (this.excluindo()) return;
    this.excluindo.set(true);
    this.falha.set(null);
    const falha = await this.excluir()();
    this.excluindo.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.excluiu.emit();
    this.dialogo().nativeElement.close();
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
    if (this.origem?.isConnected) this.origem.focus();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement && !this.excluindo()) this.fechar();
  }
}
