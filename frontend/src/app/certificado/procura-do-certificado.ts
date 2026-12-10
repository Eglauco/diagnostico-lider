import { Component, computed, ElementRef, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { form, FormField, validate } from '@angular/forms/signals';
import { Router } from '@angular/router';

/** As 12 letras e números do código, sem traços nem espaços (o servidor também aceita assim). */
export function codigoLimpo(valor: string): string {
  return valor.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** O código como ele sai no certificado: 7KQ9-M2XD-4TBW. */
export function codigoFormatado(limpo: string): string {
  return limpo.match(/.{1,4}/g)?.join('-') ?? limpo;
}

/**
 * O campo para conferir um certificado pelo código impresso no PDF, embaixo do QR. Na página de
 * "não encontramos", ele já vem com o código procurado, para corrigir só a letra errada.
 */
@Component({
  selector: 'app-procura-do-certificado',
  imports: [FormField],
  template: `
    <form novalidate (submit)="conferir($event)">
      <label class="rotulo" for="procura-codigo">Código do certificado</label>
      <div class="linha">
        <input
          #campo
          id="procura-codigo"
          class="campo"
          type="text"
          autocomplete="off"
          autocapitalize="characters"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="go"
          [formField]="formulario.codigo"
          [attr.aria-invalid]="!!erro()"
          aria-describedby="procura-ajuda"
          (input)="repetido.set(false)"
        />
        <p id="procura-ajuda" class="ajuda" [class.erro]="!!erro()" aria-live="polite">
          @if (erro(); as mensagem) {
            {{ mensagem }}
          } @else {
            São 12 letras e números, como <span class="exemplo">7KQ9-M2XD-4TBW</span>.
          }
        </p>
        <button type="submit" class="botao">Conferir</button>
      </div>
    </form>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 20px;
      container-type: inline-size;
    }
    .rotulo {
      display: block;
      margin-bottom: 8px;
      color: var(--marinho-2);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    /* No celular: o campo, a ajuda (ou o erro) logo embaixo dele e o botão. Com espaço, o botão vai
       para o lado do campo. */
    .linha {
      display: grid;
      grid-template-areas: 'campo' 'ajuda' 'botao';
      gap: 8px 10px;
    }
    .campo {
      grid-area: campo;
      min-width: 0;
      min-height: 52px;
      padding: 0 14px;
      border: 1.5px solid var(--linha-botao);
      border-radius: 12px;
      background: #fff;
      color: var(--marinho);
      font: 600 18px/1 var(--font-sans);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      font-variant-numeric: tabular-nums;
    }
    .campo:focus-visible {
      border-color: var(--marinho);
      outline: 2px solid var(--marinho);
      outline-offset: 2px;
    }
    .campo[aria-invalid='true'] {
      border-color: #b42318;
    }
    .botao {
      grid-area: botao;
      margin-top: 6px;
      min-height: 52px;
      padding: 0 24px;
      border: 0;
      border-radius: 999px;
      background: var(--marinho);
      color: #fff;
      font: 600 16px/1 var(--font-sans);
      cursor: pointer;
      transition: background-color 150ms;
    }
    .botao:hover {
      background: #163a6e;
    }
    .botao:focus-visible {
      outline: 2px solid var(--marinho);
      outline-offset: 2px;
    }
    .ajuda {
      grid-area: ajuda;
      margin: 0;
      color: var(--marinho-2);
      font-size: 14px;
      line-height: 1.45;
    }
    .ajuda.erro {
      color: #b42318;
      font-weight: 600;
    }
    .exemplo {
      white-space: nowrap;
    }
    @container (min-width: 24rem) {
      .linha {
        grid-template-columns: minmax(0, 1fr) auto;
        grid-template-areas: 'campo botao' 'ajuda ajuda';
      }
      .botao {
        margin-top: 0;
      }
    }
  `,
})
export class ProcuraDoCertificado {
  /** O código que a página procurou (vazio na página de conferir). */
  readonly inicial = input('');
  /** Avisa a página que vai trocar o resultado, para o foco seguir para ele. */
  readonly procurou = output();

  private readonly router = inject(Router);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  protected readonly modelo = linkedSignal(() => ({ codigo: this.inicial() }));
  protected readonly tentou = signal(false);
  /** O código enviado é o mesmo que acabou de não ser encontrado. */
  protected readonly repetido = signal(false);
  protected readonly formulario = form(this.modelo, (campo) => {
    validate(campo.codigo, ({ value }) => {
      const limpo = codigoLimpo(value());
      if (!limpo) return { kind: 'obrigatorio', message: 'Digite o código do certificado.' };
      return limpo.length === 12
        ? null
        : {
            kind: 'tamanho',
            message: `O código tem 12 letras e números, e este tem ${limpo.length}.`,
          };
    });
  });
  protected readonly erro = computed(() => {
    if (this.tentou()) {
      const mensagem = this.formulario.codigo().errors()[0]?.message;
      if (mensagem) return mensagem;
    }
    return this.repetido()
      ? 'Não há certificado com este código. Confira letra a letra no PDF.'
      : null;
  });

  protected conferir(evento: Event): void {
    evento.preventDefault();
    this.tentou.set(true);
    const limpo = codigoLimpo(this.modelo().codigo);
    this.repetido.set(!!this.inicial() && limpo === codigoLimpo(this.inicial()));
    if (this.erro()) {
      this.campo().nativeElement.focus();
      return;
    }
    this.procurou.emit();
    void this.router.navigate(['/certificado', codigoFormatado(limpo)], {
      state: { procurou: true },
    });
  }
}
