import { Component } from '@angular/core';

/** O selo "Mentor" ao lado do nome de quem ensina: só os mentores com acesso têm. */
@Component({
  selector: 'app-selo-do-mentor',
  template: `Mentor`,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      margin-left: 6px;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(47, 203, 107, 0.16);
      color: var(--pl-destaque, #2fcb6b);
      font: 700 12px/1.1 var(--pl-fonte, var(--font-sans));
      letter-spacing: 0;
      vertical-align: middle;
      white-space: nowrap;
    }
  `,
})
export class SeloDoMentor {}
