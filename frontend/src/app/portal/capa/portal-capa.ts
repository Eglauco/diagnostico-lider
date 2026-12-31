import { NgOptimizedImage } from '@angular/common';
import { booleanAttribute, Component, computed, inject, input } from '@angular/core';

import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { imagemDe, nomeEmPartes, Titulo } from '../catalogo';
import { FocoDaFoto } from '../imagens';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { SinalDoPlano } from '../planos/sinal-do-plano';
import { maiorPalavra } from './nome-da-capa';

/**
 * A capa de um título: a foto (deitada, a do cartão; em pé, a do pôster), o nome desenhado por cima e os selos (o do plano, Top 10,
 * Novidade, progresso). Com "Assinantes" escrito no canto, o "Novidade" de baixo sai: um selo por cartão.
 */
@Component({
  selector: 'app-portal-capa',
  imports: [NgOptimizedImage, MarcaDaLideranca, FocoDaFoto, SinalDoPlano],
  template: `
    <img
      [ngSrc]="fonte()"
      [focoDe]="foto()"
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
      <span class="pl-nome pl-capa-nome" [style.--maior-palavra]="palavra()">{{ nome() }}</span>
    }
    <!-- O espaço no começo de cada selo não aparece (é início de linha), mas separa as palavras no
         texto da capa: sem ele, "carreiraTop 10" não bate com o nome do cartão (WCAG 2.5.3). -->
    <span class="pl-capa-canto">
      @if (!semSinal()) {
        <app-sinal-do-plano [titulo]="titulo()" />
      }
      @if (top()) {
        <span class="pl-capa-top"> Top 10</span>
      }
    </span>
    @if (selo(); as s) {
      <span class="pl-capa-selo"> {{ s }}</span>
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
    '[class.com-selo]': '!!selo()',
    '[class.com-barra]': 'progresso() !== null',
  },
})
export class PortalCapa {
  readonly titulo = input.required<Titulo>();
  readonly formato = input<'paisagem' | 'retrato'>('paisagem');
  readonly progresso = input<number | null>(null);
  readonly top = input(false);
  readonly mostrarNome = input(true);
  /** Quem usa mostra o selo do plano em outro lugar, ou não precisa dele. */
  readonly semSinal = input(false, { transform: booleanAttribute });
  /** A capa grande do topo da página (a maior imagem da tela): carrega primeiro. */
  readonly prioridade = input(false);
  readonly tamanhos = input(
    '(min-width: 1800px) 15vw, (min-width: 1100px) 20vw, (min-width: 800px) 25vw, 45vw',
  );

  private readonly planos = inject(PlanosDoPortal);
  protected readonly nome = computed(() => nomeEmPartes(this.titulo().nome)[0]);
  protected readonly palavra = computed(() => maiorPalavra(this.nome()));
  protected readonly selo = computed(() => {
    const { selo } = this.titulo();
    if (!selo || this.progresso() !== null) return null;
    const sinal = this.semSinal() ? null : this.planos.sinalDe(this.titulo());
    return selo !== 'Em breve' && sinal?.escrita && !sinal.gratis ? null : selo;
  });

  protected readonly foto = computed(() =>
    this.formato() === 'retrato' ? imagemDe(this.titulo(), 'poster') : this.titulo().foto,
  );
  protected readonly fonte = computed(
    () => `${this.foto()}?ar=${this.formato() === 'retrato' ? '5:7' : '16:9'}`,
  );
}
