import { Component, inject, output } from '@angular/core';

import { Icone } from '../icone';
import { SuporteDoPortal } from './suporte-do-portal';

/** A luz de quem atende: "Atendendo agora · Hoje, até as 18h." Tocar mostra os horários da semana. */
@Component({
  selector: 'app-horario-de-agora',
  imports: [Icone],
  template: `
    @if (suporte.inicio()?.funcionamento; as f) {
      <button type="button" (click)="abrir.emit()">
        <i [class.acesa]="f.aberto" aria-hidden="true"></i>
        <span
          ><b>{{ f.titulo }}</b
          ><span class="frase">{{ f.frase }}</span></span
        >
        <app-icone nome="info" [tamanho]="18" [espessura]="1.8" />
        <span class="sr-only">Ver os horários e como funciona</span>
      </button>
    }
  `,
  styleUrls: ['../mensagens/mensagens-base.css'],
  styles: `
    button {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      padding: 7px 16px;
      border: 0;
      border-radius: 24px;
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.72);
      font: 400 14.5px/1.35 var(--pl-fonte);
      text-align: left;
      cursor: pointer;
    }
    button:hover {
      background: rgba(255, 255, 255, 0.1);
    }
    i {
      flex: none;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #8b8f97;
    }
    .acesa {
      background: var(--pl-destaque);
      box-shadow: 0 0 0 4px rgba(47, 203, 107, 0.2);
    }
    b {
      color: #fff;
      font-weight: 600;
    }
    .frase {
      display: block;
    }
    app-icone {
      flex: none;
      color: rgba(255, 255, 255, 0.55);
    }
  `,
})
export class HorarioDeAgora {
  protected readonly suporte = inject(SuporteDoPortal);
  readonly abrir = output();
}
