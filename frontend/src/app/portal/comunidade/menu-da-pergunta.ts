import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';

import { Icone } from '../icone';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { DenunciaDialogo } from './denuncia-dialogo';
import { MotivoDaDenuncia } from './motivos-da-denuncia';

/**
 * O ⋯ da pergunta de outra pessoa, com o "Denunciar": na aula, nas dúvidas da página do mentor e na fila dele. Quem usa mostra
 * o que fica no lugar da pergunta e leva o foco até lá.
 */
@Component({
  selector: 'app-menu-da-pergunta',
  imports: [Icone, DenunciaDialogo],
  host: {
    '(document:click)': 'fecharFora($event)',
    '(keydown.escape)': 'fecharComEsc($event)',
  },
  template: `
    <button
      type="button"
      class="mais"
      [attr.aria-expanded]="aberto()"
      aria-label="Mais opções desta pergunta"
      (click)="aberto.set(!aberto())"
    >
      <app-icone nome="reticencias" [tamanho]="22" />
    </button>
    @if (aberto()) {
      <div class="painel">
        <button type="button" (click)="abrirDenuncia()">
          <app-icone nome="bandeira" [tamanho]="18" /> Denunciar
        </button>
      </div>
    }
    @if (denunciando()) {
      <app-denuncia-dialogo
        oQue="pergunta"
        [denunciar]="denunciar"
        (enviou)="denunciou.emit($event)"
        (fechou)="fechou()"
      />
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      flex: none;
    }
    .mais {
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--pl-texto-2);
      cursor: pointer;
    }
    .mais:hover {
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
    }
    .painel {
      position: absolute;
      top: 46px;
      right: 0;
      z-index: 5;
      min-width: 200px;
      padding: 6px;
      border-radius: 12px;
      background: #2a2c31;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
    }
    .painel button {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 48px;
      padding: 0 12px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: #fff;
      font: 500 15px/1.2 var(--pl-fonte);
      text-align: left;
      cursor: pointer;
    }
    .painel button:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class MenuDaPergunta {
  /** O id da pergunta. */
  readonly pergunta = input.required<string>();
  /** O servidor recebeu a denúncia, com este motivo: a pergunta some para você. */
  readonly denunciou = output<MotivoDaDenuncia>();

  private readonly comunidade = inject(ComunidadeDoPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly aberto = signal(false);
  protected readonly denunciando = signal(false);
  protected readonly denunciar = (motivo: MotivoDaDenuncia, nota: string) =>
    this.comunidade.denunciar('pergunta', this.pergunta(), motivo, nota);

  protected abrirDenuncia(): void {
    this.aberto.set(false);
    this.denunciando.set(true);
  }

  /** Desistiu: o foco volta para o ⋯. (Quem denunciou já não tem mais o ⋯ na tela.) */
  protected fechou(): void {
    this.denunciando.set(false);
    this.focarOMais();
  }

  protected fecharFora(evento: Event): void {
    if (this.aberto() && !this.host.nativeElement.contains(evento.target as Node)) {
      this.aberto.set(false);
    }
  }

  /** Só o menu fecha: no player, o Esc também fecharia as perguntas da aula. */
  protected fecharComEsc(evento: Event): void {
    if (!this.aberto()) return;
    evento.stopPropagation();
    this.aberto.set(false);
    this.focarOMais();
  }

  private focarOMais(): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.mais')?.focus(), {
      injector: this.injector,
    });
  }
}
