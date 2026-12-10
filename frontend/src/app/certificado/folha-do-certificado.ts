import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import {
  CAMINHO_DA_CURVA,
  cargaHoraria,
  CertificadoPublico,
  dataPorExtenso,
  juntarNomes,
  PONTO_DA_CURVA,
} from './certificado-publico';

/**
 * O certificado como papel, o mesmo texto do PDF: quem, a curva verde subindo até o ponto, o quê e os
 * detalhes. Na tela ele se rearruma pela largura do próprio papel (container queries): no celular, um
 * cartão em pé; no computador, a folha deitada. A curva se desenha ao abrir (sem animação para quem
 * pediu menos movimento).
 */
@Component({
  selector: 'app-folha-do-certificado',
  imports: [NgOptimizedImage],
  template: `
    @let c = certificado();
    <article class="papel" aria-labelledby="folha-nome">
      <header class="topo">
        <img
          class="logo"
          ngSrc="marca/ale-prates-horizontal.png"
          width="720"
          height="219"
          priority
          disableOptimizedSrcset
          alt="Alê Prates · Liderança & Gestão"
        />
        <p class="tipo">Certificado de conclusão</p>
      </header>
      <p class="abre">Certificamos que</p>
      <h1 id="folha-nome" class="nome"><span class="sr-only">Certificado de </span>{{ c.nome }}</h1>
      <div class="curva" aria-hidden="true">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
          <path [attr.d]="caminho" />
        </svg>
        <i [style.left.%]="ponto.x" [style.top.%]="ponto.y"></i>
      </div>
      <p class="concluiu">concluiu</p>
      <p class="conteudo">{{ c.conteudoNome }}</p>
      <dl class="detalhes">
        <div>
          <dt>Categoria</dt>
          <dd>{{ c.categoria }}</dd>
        </div>
        @if (carga(); as carga) {
          <div>
            <dt>Carga horária</dt>
            <dd>{{ carga }}</dd>
          </div>
        }
        @if (mentores(); as mentores) {
          <div>
            <dt>Mentoria</dt>
            <dd>{{ mentores }}</dd>
          </div>
        }
        <div>
          <dt>Concluído em</dt>
          <dd>{{ data() }}</dd>
        </div>
      </dl>
      @if (c.avaliado) {
        <p class="aprovacao">Com aprovação nas avaliações dos módulos (nota mínima 7,0).</p>
      }
    </article>
  `,
  styleUrl: './folha-do-certificado.css',
})
export class FolhaDoCertificado {
  readonly certificado = input.required<CertificadoPublico>();

  protected readonly caminho = CAMINHO_DA_CURVA;
  protected readonly ponto = PONTO_DA_CURVA;
  protected readonly carga = computed(() => cargaHoraria(this.certificado().minutos));
  protected readonly mentores = computed(() => juntarNomes(this.certificado().mentores) || null);
  protected readonly data = computed(() => dataPorExtenso(this.certificado().concluidoEm));
}
