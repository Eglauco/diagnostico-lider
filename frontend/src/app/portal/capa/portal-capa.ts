import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { Titulo } from '../catalogo';
import { FocoDaFoto } from '../imagens';

/** A capa de um título: a foto, o nome desenhado por cima e os selos (Top 10, Novidade, progresso). */
@Component({
  selector: 'app-portal-capa',
  imports: [NgOptimizedImage, MarcaDaLideranca, FocoDaFoto],
  template: `
    <img
      [ngSrc]="fonte()"
      [focoDe]="titulo().foto"
      fill
      [sizes]="tamanhos()"
      [priority]="prioridade()"
      alt=""
      class="pl-capa-foto"
    />
    <span class="pl-capa-veu"></span>
    @if (titulo().original) {
      <app-marca-da-lideranca
        class="pl-capa-marca"
        aria-hidden="true"
        [altura]="24"
        [nome]="null"
      />
    }
    @if (mostrarNome()) {
      <span class="pl-nome pl-capa-nome">{{ titulo().nome }}</span>
    }
    <!-- O espaço no começo de cada selo não aparece (é início de linha), mas separa as palavras no
         texto da capa: sem ele, "carreiraTop 10" não bate com o nome do cartão (WCAG 2.5.3). -->
    @if (top()) {
      <span class="pl-capa-top"> Top 10</span>
    }
    @if (titulo().selo && progresso() === null) {
      <span class="pl-capa-selo"> {{ titulo().selo }}</span>
    }
    @if (progresso() !== null) {
      <span class="pl-capa-barra pl-barra"
        ><span [style.width.%]="(progresso() ?? 0) * 100"></span
      ></span>
    }
  `,
  styleUrls: ['../portal-base.css', './portal-capa.css'],
  host: {
    '[class.retrato]': "formato() === 'retrato'",
    '[class.com-selo]': '!!titulo().selo && progresso() === null',
    '[class.com-barra]': 'progresso() !== null',
  },
})
export class PortalCapa {
  readonly titulo = input.required<Titulo>();
  readonly formato = input<'paisagem' | 'retrato'>('paisagem');
  readonly progresso = input<number | null>(null);
  readonly top = input(false);
  readonly mostrarNome = input(true);
  /** A capa grande do topo da página (a maior imagem da tela): carrega primeiro. */
  readonly prioridade = input(false);
  readonly tamanhos = input(
    '(min-width: 1800px) 15vw, (min-width: 1100px) 20vw, (min-width: 800px) 25vw, 45vw',
  );

  protected readonly fonte = computed(() =>
    this.formato() === 'retrato'
      ? `${this.titulo().foto}?ar=7:10`
      : `${this.titulo().foto}?ar=16:9`,
  );
}
