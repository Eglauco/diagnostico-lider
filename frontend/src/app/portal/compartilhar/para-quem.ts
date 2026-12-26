import {
  Component,
  computed,
  type ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { normalizar } from '../catalogo';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { Icone } from '../icone';
import { nomesCurtos } from '../mensagens/regras-das-mensagens';
import type { Item } from '../mensagens/tipos-das-mensagens';

/** Com mais conversas que isto, aparece a busca pelo nome. */
const SEM_BUSCA = 8;

/**
 * Os rostos de quem já conversa com a pessoa: um clique escolhe, outro desfaz. No computador, lado a lado; no celular, numa
 * fileira de ponta a ponta, com o quinto rosto pela metade (dá para ver que há mais gente ali).
 */
@Component({
  selector: 'app-para-quem',
  imports: [AvatarDaComunidade, Icone],
  host: { '[class.enxuta]': 'enxuta()' },
  template: `
    <h3 id="nas-suas-conversas">Nas suas conversas</h3>
    @if (pessoas(); as todas) {
      @if (todas.length > semBusca) {
        <div class="busca">
          <app-icone nome="busca" [tamanho]="20" [espessura]="1.8" />
          <input
            #busca
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            spellcheck="false"
            aria-label="Procurar nas suas conversas"
            placeholder="Procurar pelo nome"
            [value]="procurado()"
            (input)="procurado.set(busca.value)"
            (focus)="procurando.emit(true); busca.select()"
            (blur)="procurando.emit(false)"
            (keydown.enter)="busca.blur()"
          />
        </div>
      }
      @if (achadas().length) {
        <div class="rostos" role="group" aria-labelledby="nas-suas-conversas">
          @for (i of achadas(); track i.codigo) {
            <label (mousedown)="enxuta() && $event.preventDefault()">
              <input
                type="checkbox"
                [attr.aria-label]="i.nome"
                [checked]="escolhidas().includes(i.codigo)"
                [disabled]="desligado()"
                (change)="tocou(i.codigo, $any($event.target))"
              />
              <span class="retrato">
                <app-avatar-da-comunidade
                  [nome]="i.nome"
                  [cor]="i.pessoa!.cor"
                  [foto]="i.pessoa!.foto"
                  [foco]="i.pessoa!.foco"
                  [tamanho]="60"
                />
                <span class="certo"><app-icone nome="ok" [tamanho]="15" [espessura]="3" /></span>
              </span>
              <span class="nome" aria-hidden="true">{{ nomes().get(i.codigo) }}</span>
            </label>
          }
        </div>
      } @else {
        <p class="ninguem" role="status">Nenhuma conversa com esse nome.</p>
      }
    } @else {
      <p class="sr-only" role="status">Abrindo as suas conversas…</p>
      <div class="rostos esperando" aria-hidden="true">
        @for (n of [1, 2, 3, 4, 5]; track n) {
          <span class="espera"><span class="bola"></span><span class="traco"></span></span>
        }
      </div>
    }
  `,
  styleUrls: ['../mensagens/mensagens-base.css'],
  styles: `
    :host {
      display: block;
    }
    h3 {
      margin: 0;
      font: 600 15.5px/1.35 var(--pl-fonte);
    }
    .busca {
      position: relative;
      margin-top: 10px;
    }
    .busca app-icone {
      position: absolute;
      top: 14px;
      left: 16px;
      color: rgba(255, 255, 255, 0.6);
      pointer-events: none;
    }
    .busca input {
      box-sizing: border-box;
      width: 100%;
      height: 48px;
      padding: 0 16px 0 46px;
      border: 0;
      border-radius: 999px;
      background: #26282c;
      color: #fff;
      font: 400 16px/1.2 var(--pl-fonte);
    }
    .busca input::placeholder {
      color: rgba(255, 255, 255, 0.56);
    }
    .busca input:focus-visible {
      outline: none;
      box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.6);
    }

    .rostos {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
      gap: 4px;
      margin: 6px -8px 0;
    }
    label,
    .espera {
      position: relative;
      display: grid;
      justify-items: center;
      align-content: start;
      gap: 8px;
      padding: 10px 4px;
      border-radius: 14px;
      text-align: center;
    }
    label {
      cursor: pointer;
    }
    @media (hover: hover) {
      label:hover {
        background: rgba(255, 255, 255, 0.05);
      }
    }
    label:has(input:focus-visible) {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
    label:has(input:disabled) {
      cursor: default;
    }
    label input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: inherit;
    }
    .retrato {
      position: relative;
      display: grid;
      border-radius: 50%;
      transition: box-shadow 150ms;
    }
    label:active .retrato {
      transform: scale(0.96);
    }
    .certo {
      position: absolute;
      right: -4px;
      bottom: -4px;
      display: none;
      place-items: center;
      width: 26px;
      height: 26px;
      border: 3px solid #1b1c1f;
      border-radius: 50%;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
    }
    label:has(input:checked) .retrato {
      box-shadow:
        0 0 0 3px #1b1c1f,
        0 0 0 5px var(--pl-destaque);
    }
    label:has(input:checked) .certo {
      display: grid;
    }
    /* Uma palavra por linha: numa só, "Carlos Mota" e "Carlos Mendes" seriam cortados iguais. */
    .nome {
      width: min-content;
      max-width: 100%;
      overflow: hidden;
      color: rgba(255, 255, 255, 0.8);
      font-size: 14px;
      line-height: 18px;
      text-overflow: ellipsis;
    }
    label:has(input:checked) .nome {
      color: #fff;
      font-weight: 600;
    }
    /* A altura de uma fileira: a janela não encolhe quando a busca não acha ninguém. */
    .ninguem {
      min-height: 112px;
      margin: 0;
      padding-top: 18px;
      box-sizing: border-box;
      color: rgba(255, 255, 255, 0.74);
      font-size: 15px;
      line-height: 1.5;
    }

    .bola,
    .traco {
      background: #33363c;
    }
    .bola {
      width: 60px;
      height: 60px;
      border-radius: 50%;
    }
    .traco {
      width: 46px;
      height: 10px;
      margin: 4px 0;
      border-radius: 5px;
    }
    @media (prefers-reduced-motion: no-preference) {
      .esperando {
        animation: esperar 900ms ease-in-out infinite alternate;
      }
    }
    @keyframes esperar {
      from {
        opacity: 0.45;
      }
    }

    @media (max-width: 599px) {
      .rostos {
        display: flex;
        gap: 0;
        margin: 6px -20px 0;
        padding: 0 10px;
        overflow-x: auto;
        overscroll-behavior-x: contain;
        scrollbar-width: none;
      }
      label,
      .espera {
        flex: 0 0 calc((100vw - 10px) / 4.5);
        box-sizing: border-box;
      }
      .esperando {
        overflow: hidden;
      }
    }
    :host(.enxuta) h3 {
      display: none;
    }
    :host(.enxuta) .busca {
      margin-top: 2px;
    }
  `,
})
export class ParaQuem {
  /** Com quem a pessoa já conversa, na ordem em que aparecem (nulo: a lista ainda está chegando). */
  readonly pessoas = input.required<Item[] | null>();
  /** Os códigos das conversas escolhidas: quem decide é quem abriu a janela. */
  readonly escolhidas = input.required<readonly string[]>();
  readonly desligado = input(false);
  /** Só a busca e os rostos: o teclado do celular tomou o resto da tela. */
  readonly enxuta = input(false);
  readonly escolheu = output<string>();
  /** Entrou na busca (verdadeiro) ou saiu dela. */
  readonly procurando = output<boolean>();

  private readonly busca = viewChild<ElementRef<HTMLInputElement>>('busca');
  protected readonly semBusca = SEM_BUSCA;
  protected readonly procurado = signal('');
  protected readonly nomes = computed(() => nomesCurtos(this.pessoas() ?? []));
  protected readonly achadas = computed(() => {
    const termo = normalizar(this.procurado());
    return (this.pessoas() ?? []).filter((i) => normalizar(i.nome).includes(termo));
  });

  /**
   * A caixa volta para onde estava e só muda se a escolha valer (a sexta pessoa, por exemplo, não vale). Quem achou a pessoa
   * pela busca já pode mandar: o teclado se fecha.
   */
  protected tocou(codigo: string, caixa: HTMLInputElement): void {
    caixa.checked = !caixa.checked;
    this.busca()?.nativeElement.blur();
    this.escolheu.emit(codigo);
  }
}
