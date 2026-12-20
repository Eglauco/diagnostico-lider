import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { AvaliacoesDaJornada, ModuloAvaliado, textoDaNota } from './contas-da-jornada';

/** Quem vê as notas: você e a equipe da plataforma (que também vê as respostas). Nenhuma empresa vê. */
export function quemVeAsNotas(empresas: string[]): string {
  const empresa = empresas[0];
  return empresa
    ? `Você e a equipe da plataforma, que também vê as respostas. ${empresa} não vê as suas notas.`
    : 'Você e a equipe da plataforma, que também vê as respostas.';
}

/** Suas avaliações na Minha jornada: quantos módulos passaram e os três mais recentes, da 1ª à melhor nota. */
@Component({
  selector: 'app-cartao-das-avaliacoes',
  imports: [RouterLink, Icone],
  template: `
    @let a = avaliacoes();
    <section class="j-cartao" aria-labelledby="avaliacoes-titulo">
      <h2 id="avaliacoes-titulo" class="j-sobre">Suas avaliações</h2>
      @if (a.modulos.length) {
        <p class="j-titulo">
          {{ a.passaram }} de {{ a.modulos.length }}
          {{ a.modulos.length === 1 ? 'módulo' : 'módulos' }} com 7,0 ou mais
        </p>
        <ul class="lista">
          @for (m of recentes(); track m.titulo.id + m.modulo.numero) {
            <li>
              <span class="nome">
                <span class="conteudo">{{ m.titulo.nome }}</span>
                <span class="modulo">Módulo {{ m.modulo.numero }} · {{ m.modulo.nome }}</span>
              </span>
              <span class="notas">
                <span class="sr-only">{{ textoParaLeitor(m) }}</span>
                @if (m.tentativas.length > 1) {
                  <span class="primeira" aria-hidden="true"
                    >1ª {{ textoDaNota(m.primeira) }} →</span
                  >
                }
                <span class="melhor" [class.abaixo]="!m.passou" aria-hidden="true">{{
                  textoDaNota(m.melhor)
                }}</span>
              </span>
            </li>
          }
        </ul>
        @if (a.paraRever.length || a.semNota.length) {
          <p class="j-texto">{{ pendencias() }}</p>
        }
      } @else {
        <p class="j-titulo">Sua primeira nota vem no fim de um módulo</p>
        <p class="j-texto">
          Você vê a sua nota, de 0 a 10, e pode refazer quando quiser. A melhor fica em destaque.
        </p>
      }
      <a class="j-link" routerLink="/portal-lider/minha-jornada/avaliacoes"
        >Ver suas avaliações <app-icone nome="seta-direita" [tamanho]="18"
      /></a>
      <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    </section>
  `,
  styleUrls: ['./jornada-base.css'],
  styles: `
    .lista {
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
    }
    .lista li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--pl-linha);
    }
    .nome {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .conteudo {
      overflow: hidden;
      font-size: 15px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .modulo {
      overflow: hidden;
      color: var(--pl-texto-3);
      font-size: 13px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .notas {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 6px;
      font-variant-numeric: tabular-nums;
    }
    .primeira {
      color: var(--pl-texto-3);
      font-size: 14px;
    }
    .notas app-icone {
      color: var(--pl-texto-3);
    }
    .melhor {
      min-width: 44px;
      padding: 5px 8px;
      border-radius: 8px;
      background: rgba(47, 203, 107, 0.16);
      color: var(--pl-destaque);
      font-family: var(--pl-fonte-titulo);
      font-size: 17px;
      font-weight: 700;
      text-align: center;
    }
    .melhor.abaixo {
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
    }
  `,
})
export class CartaoDasAvaliacoes {
  readonly avaliacoes = input.required<AvaliacoesDaJornada>();
  readonly empresas = input<string[]>([]);

  protected readonly textoDaNota = textoDaNota;
  protected readonly recentes = computed(() => this.avaliacoes().modulos.slice(0, 3));
  protected readonly pendencias = computed(() => {
    const a = this.avaliacoes();
    const partes: string[] = [];
    if (a.paraRever.length) partes.push(`${a.paraRever.length} para rever`);
    if (a.semNota.length)
      partes.push(
        `${a.semNota.length} ${a.semNota.length === 1 ? 'avaliação' : 'avaliações'} por fazer`,
      );
    return `${partes.join(' e ')}: cada uma leva poucos minutos.`;
  });
  protected readonly quemVe = computed(() => quemVeAsNotas(this.empresas()));

  /** O que o leitor de tela ouve no lugar de "1ª 6,7 → 10,0". */
  protected textoParaLeitor(m: ModuloAvaliado): string {
    const melhor = `melhor nota ${textoDaNota(m.melhor)}${m.passou ? '' : ', vale rever'}`;
    return m.tentativas.length > 1
      ? `Primeira nota ${textoDaNota(m.primeira)}, ${melhor}`
      : `Nota ${textoDaNota(m.melhor)}${m.passou ? '' : ', vale rever'}`;
  }
}
