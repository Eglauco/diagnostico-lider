import { Component, computed, input, linkedSignal, signal } from '@angular/core';

import {
  BLOCOS,
  DIAS,
  Horarios,
  LETRAS_DOS_DIAS,
  NIVEIS_DO_MAPA,
  nivelDoHorario,
  tempo,
  tempoPorExtenso,
  textoDoBloco,
} from './contas-da-jornada';

/**
 * O mapa de quando a pessoa estuda: os dias da semana nas colunas e os blocos do dia nas linhas (os
 * mesmos do mapa que a empresa vê), um verde em cinco tons e a célula vazia com contorno. É uma
 * tabela: o leitor de tela lê dia, bloco e tempo; as setas andam pelas células e a linha de baixo diz
 * o valor da célula tocada. "Mostrar os minutos" troca as cores pelos números.
 */
@Component({
  selector: 'app-mapa-de-horarios',
  template: `
    @let h = horarios();
    <table
      class="mapa"
      role="grid"
      [attr.aria-label]="titulo()"
      [class.numeros]="comNumeros()"
      (keydown)="mover($event)"
    >
      <thead>
        <tr>
          <td></td>
          @for (l of letras; track $index) {
            <th scope="col">
              <abbr [title]="dias[$index]">{{ l }}</abbr>
            </th>
          }
        </tr>
      </thead>
      <tbody>
        @for (linha of h.minutos; track $index; let b = $index) {
          <tr>
            <th scope="row">{{ blocos[b] }}</th>
            @for (m of linha; track $index; let d = $index) {
              <td
                [class]="'n' + nivel(m)"
                [class.ativa]="ativa() === b * 7 + d"
                [attr.tabindex]="ativa() === b * 7 + d ? 0 : -1"
                [attr.aria-label]="
                  dias[d] + ', das ' + blocos[b].replace('–', ' às ') + ': ' + tempoPorExtenso(m)
                "
                (click)="ativa.set(b * 7 + d)"
                (focus)="ativa.set(b * 7 + d)"
              >
                @if (comNumeros() && m >= 0.5) {
                  <span aria-hidden="true">{{ tempo(m) }}</span>
                }
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
    <p class="leitura" aria-hidden="true">{{ leitura() }}</p>
    <div class="rodape">
      <p class="legenda" aria-hidden="true">
        @for (n of niveis; track $index) {
          <span class="item"><span [class]="'amostra n' + $index"></span>{{ n }}</span>
        }
      </p>
      <button
        type="button"
        class="alternar"
        [attr.aria-pressed]="comNumeros()"
        (click)="comNumeros.update((v) => !v)"
      >
        Mostrar os minutos
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .mapa {
      width: 100%;
      border-collapse: separate;
      border-spacing: 4px;
      margin: 12px -4px 0;
      table-layout: fixed;
    }
    .mapa thead td,
    .mapa tbody th {
      width: 62px;
    }
    .mapa th {
      color: var(--pl-texto-3);
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
    }
    .mapa thead th {
      padding-bottom: 2px;
    }
    .mapa abbr {
      text-decoration: none;
    }
    .mapa tbody th {
      padding-right: 4px;
      text-align: left;
    }
    .mapa td {
      height: 32px;
      border-radius: 6px;
      color: #07101f;
      font-size: 11px;
      font-weight: 700;
      text-align: center;
      cursor: pointer;
    }
    .n0 {
      background: transparent;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
    }
    .n1 {
      background: #1e5135;
      color: #fff !important;
    }
    .n2 {
      background: #25804c;
      color: #fff !important;
    }
    .n3 {
      background: #2aa65d;
    }
    .n4 {
      background: #2fcb6b;
    }
    .mapa td.ativa {
      outline: 2px solid #fff;
      outline-offset: 1px;
    }
    .mapa td:focus-visible {
      outline: 3px solid #fff;
      outline-offset: 1px;
    }
    @media (min-width: 64rem) {
      .mapa td {
        height: 40px;
      }
      .mapa thead td,
      .mapa tbody th {
        width: 76px;
      }
    }
    .leitura {
      min-height: 22px;
      margin: 8px 0 0;
      font-size: 14px;
      font-weight: 600;
    }
    .rodape {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 16px;
      margin-top: 6px;
    }
    .legenda {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
      margin: 0;
      color: var(--pl-texto-3);
      font-size: 12px;
    }
    .item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .amostra {
      display: inline-block;
      width: 14px;
      height: 14px;
      border-radius: 4px;
    }
    .alternar {
      min-height: 48px;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: 600 14px var(--pl-fonte);
      text-decoration: underline;
      text-underline-offset: 4px;
      cursor: pointer;
    }
    .alternar[aria-pressed='true'] {
      color: var(--pl-destaque);
    }
    .alternar:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class MapaDeHorarios {
  readonly horarios = input.required<Horarios>();
  readonly titulo = input('Quando você estuda');

  protected readonly letras = LETRAS_DOS_DIAS;
  protected readonly dias = DIAS;
  protected readonly blocos = BLOCOS;
  protected readonly niveis = NIVEIS_DO_MAPA;
  protected readonly tempo = tempo;
  protected readonly tempoPorExtenso = tempoPorExtenso;
  protected readonly nivel = nivelDoHorario;
  protected readonly comNumeros = signal(false);

  /** A célula com o foco (bloco × 7 + dia): começa no horário em que mais estuda. */
  protected readonly ativa = linkedSignal(() => {
    const p = this.horarios().pico;
    return p ? p.bloco * 7 + p.dia : 0;
  });

  protected readonly leitura = computed(() => {
    const i = this.ativa();
    const bloco = Math.floor(i / 7);
    const dia = i % 7;
    const m = this.horarios().minutos[bloco]?.[dia] ?? 0;
    const texto = textoDoBloco(dia, bloco);
    return `${texto.charAt(0).toLocaleUpperCase('pt-BR')}${texto.slice(1)}: ${m >= 0.5 ? tempo(m) : 'nada'}`;
  });

  /** As setas andam pelas células (como no gráfico de contribuições do GitHub); Home e End vão às pontas da linha. */
  protected mover(evento: KeyboardEvent): void {
    const i = this.ativa();
    let bloco = Math.floor(i / 7);
    let dia = i % 7;
    switch (evento.key) {
      case 'ArrowRight':
        dia = Math.min(6, dia + 1);
        break;
      case 'ArrowLeft':
        dia = Math.max(0, dia - 1);
        break;
      case 'ArrowDown':
        bloco = Math.min(BLOCOS.length - 1, bloco + 1);
        break;
      case 'ArrowUp':
        bloco = Math.max(0, bloco - 1);
        break;
      case 'Home':
        dia = 0;
        break;
      case 'End':
        dia = 6;
        break;
      default:
        return;
    }
    evento.preventDefault();
    this.ativa.set(bloco * 7 + dia);
    const alvo = (evento.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('tbody td')[
      bloco * 7 + dia
    ];
    alvo?.focus();
  }
}
