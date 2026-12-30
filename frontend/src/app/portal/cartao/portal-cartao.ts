import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { PortalCapa } from '../capa/portal-capa';
import { duracao, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { PortalEstado } from '../portal-estado';
import { Sobreposicoes, Variante } from '../sobreposicoes';

/**
 * Um cartão de fileira ou de grade: o clique abre os detalhes (?t= na URL, sem rolar a página) e o
 * mouse parado sobre ele abre a prévia que cresce por cima.
 */
@Component({
  selector: 'app-portal-cartao',
  imports: [RouterLink, PortalCapa],
  template: `
    <a
      class="pl-cartao"
      [routerLink]="[]"
      [queryParams]="{ t: titulo().id }"
      queryParamsHandling="merge"
      [state]="manter"
      [attr.aria-label]="rotulo()"
      (mouseenter)="sobreposicoes.agendarPrevia(titulo(), $any($event.currentTarget), variante())"
      (mouseleave)="sobreposicoes.cancelarPrevia()"
    >
      <app-portal-capa [titulo]="titulo()" [progresso]="progresso()" [top]="top()" [tamanhos]="tamanhos()" />
    </a>
  `,
  styles: `
    :host {
      display: block;
    }
    .pl-cartao {
      display: block;
      border-radius: 10px;
    }
    .pl-cartao:focus-visible {
      outline: 3px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class PortalCartao {
  readonly titulo = input.required<Titulo>();
  readonly variante = input<Variante>('padrao');
  readonly tamanhos = input('(min-width: 1800px) 15vw, (min-width: 1100px) 20vw, (min-width: 800px) 25vw, 45vw');

  /** A parte já vista do conteúdo inteiro (0 a 1), quando quem usa mostra o que falta dele; sem ela, a da aula atual. */
  readonly vista = input<number | null>(null);

  protected readonly sobreposicoes = inject(Sobreposicoes);
  private readonly estado = inject(PortalEstado);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly planos = inject(PlanosDoPortal);
  protected readonly manter = MANTER_ROLAGEM;

  protected readonly progresso = computed(() =>
    this.variante() === 'continuar'
      ? (this.vista() ?? this.estado.fracao(this.titulo().id))
      : null,
  );
  protected readonly top = computed(() => this.variante() !== 'continuar' && this.catalogo.top10().has(this.titulo().id));
  protected readonly rotulo = computed(() => {
    const t = this.titulo();
    // Primeiro o que está escrito na capa (nome, plano, Top 10, selo), na mesma ordem: quem usa comando de
    // voz diz o que vê (WCAG 2.5.3); depois a categoria e a duração.
    const partes = [t.nome];
    const sinal = this.planos.sinalDe(t);
    if (sinal) partes.push(sinal.falado);
    if (this.top()) partes.push('Top 10');
    if (t.selo) partes.push(t.selo);
    partes.push(this.catalogo.nomeDaCategoria(t), duracao(t));
    if (this.progresso() !== null) partes.push(this.estado.progressoDe(t.id)?.concluido ? 'revendo' : 'em andamento');
    return partes.join(', ');
  });
}
