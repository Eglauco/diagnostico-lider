import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  CAMINHO_DA_CURVA,
  cargaHoraria,
  dataPorExtenso,
  PONTO_DA_CURVA,
} from '../../certificado/certificado-publico';
import { Icone } from '../icone';
import { CertificadoDaPessoa, DadosDosCertificados } from './dados-dos-certificados';

/**
 * Um certificado em miniatura: o papel branco da marca sobre o fundo escuro do portal, com a
 * categoria, o conteúdo, a curva verde subindo até o ponto e a data. O papel inteiro abre o
 * certificado (o alvo de toque é ele todo). Sem código, o certificado nasce no clique.
 */
@Component({
  selector: 'app-mini-certificado',
  imports: [RouterLink, Icone],
  template: `
    @let c = certificado();
    <article class="papel" [attr.aria-labelledby]="'mini-' + c.conteudo">
      <p class="sobre">{{ c.categoria }}</p>
      <h3 class="nome" [id]="'mini-' + c.conteudo">{{ c.nome }}</h3>
      <div class="curva" aria-hidden="true">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
          <path [attr.d]="caminho" />
        </svg>
        <i [style.left.%]="ponto.x" [style.top.%]="ponto.y"></i>
      </div>
      <p class="quando">{{ quando() }}</p>
      @if (c.codigo) {
        <a class="abrir" [routerLink]="['/certificado', c.codigo]"
          >Ver certificado<span class="sr-only"> de {{ c.nome }}</span
          ><app-icone nome="seta-direita" [tamanho]="18" [espessura]="2.4"
        /></a>
      } @else {
        <button
          type="button"
          class="abrir"
          [attr.aria-busy]="abrindo()"
          [disabled]="!!dados.abrindo()"
          (click)="dados.abrir(c.conteudo)"
        >
          {{ abrindo() ? 'Abrindo…' : 'Ver certificado'
          }}<span class="sr-only"> de {{ c.nome }}</span
          ><app-icone nome="seta-direita" [tamanho]="18" [espessura]="2.4" />
        </button>
      }
    </article>
  `,
  styleUrl: './mini-certificado.css',
})
export class MiniCertificado {
  readonly certificado = input.required<CertificadoDaPessoa>();

  protected readonly dados = inject(DadosDosCertificados);
  protected readonly caminho = CAMINHO_DA_CURVA;
  protected readonly ponto = PONTO_DA_CURVA;
  protected readonly abrindo = computed(() => this.dados.abrindo() === this.certificado().conteudo);
  /** "8 de dezembro de 2026 · 2h30". */
  protected readonly quando = computed(() => {
    const c = this.certificado();
    const carga = cargaHoraria(c.minutos);
    return carga ? `${dataPorExtenso(c.concluidoEm)} · ${carga}` : dataPorExtenso(c.concluidoEm);
  });
}
