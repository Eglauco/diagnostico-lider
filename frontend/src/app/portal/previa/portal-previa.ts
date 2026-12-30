import { NgOptimizedImage } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento } from '../../compartilhado/util';
import { PortalAvaliacao } from '../avaliacao/portal-avaliacao';
import { aulasDe, duracao, indicadoPara, rotuloDaAula, Titulo, umVideoSo } from '../catalogo';
import { NomeDaCapa } from '../capa/nome-da-capa';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { SinalDoPlano } from '../planos/sinal-do-plano';
import { PortalEstado } from '../portal-estado';
import { Sobreposicoes } from '../sobreposicoes';
import { TelaDoPortal } from '../tela';
import { PortalVideo } from '../video/portal-video';

/** Onde a pessoa parou, do jeito que a prévia e os detalhes mostram. */
export interface Andamento {
  rotulo: string;
  nome: string;
  resumo: string;
  aulaId: string | null;
  fracao: number;
  vistos: number;
  total: number;
}

export function andamentoDe(t: Titulo, estado: PortalEstado): Andamento | null {
  const p = estado.progressoDe(t.id);
  const fracao = estado.fracao(t.id);
  if (!p || fracao === null) return null;
  const aula = aulasDe(t).find((a) => a.id === p.aula);
  if (aula && !umVideoSo(t)) {
    return {
      rotulo: rotuloDaAula(t, aula),
      nome: aula.nome,
      resumo: aula.resumo || t.resumo,
      aulaId: aula.id,
      fracao,
      vistos: Math.round(fracao * aula.minutos),
      total: aula.minutos,
    };
  }
  // O conteúdo de um vídeo só: mostra o conteúdo inteiro.
  const total = t.minutos ?? aula?.minutos ?? 0;
  return { rotulo: '', nome: t.nome, resumo: t.resumo, aulaId: aula?.id ?? null, fracao, vistos: Math.round(fracao * total), total };
}

/**
 * A prévia que cresce sobre o cartão parado sob o mouse: a imagem (e o vídeo, sem som), os botões
 * de assistir, Minha lista, avaliar e abrir os detalhes, e o resumo do título ou de onde parou.
 */
@Component({
  selector: 'app-portal-previa',
  imports: [NgOptimizedImage, RouterLink, Icone, PortalAvaliacao, FocoDaFoto, NomeDaCapa, PortalVideo, SinalDoPlano],
  templateUrl: './portal-previa.html',
  styleUrls: ['../portal-base.css', './portal-previa.css'],
  host: { '(document:keydown.escape)': 'sobreposicoes.fecharPrevia()' },
})
export class PortalPrevia {
  protected readonly sobreposicoes = inject(Sobreposicoes);
  protected readonly estado = inject(PortalEstado);
  protected readonly planos = inject(PlanosDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly tela = inject(TelaDoPortal);
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly comMovimento = !semMovimento();

  protected readonly comSom = signal(false);

  /** Uma vez e meia o cartão, centrada nele (encostada na margem quando o cartão está na beirada). */
  protected readonly caixa = computed(() => {
    const aberta = this.sobreposicoes.previa();
    if (!aberta) return null;
    const largura = Math.round(aberta.largura * (aberta.variante === 'top10' ? 1.15 : 1.5));
    const centroX = aberta.x + aberta.largura / 2;
    const margem = this.tela.margem();
    const limite = document.documentElement.clientWidth - margem - largura;
    const esquerda = Math.round(Math.min(Math.max(centroX - largura / 2, margem), limite));
    return {
      esquerda,
      centroY: Math.round(aberta.y + aberta.altura / 2),
      largura,
      origem: Math.round(centroX - esquerda),
      escala: Math.min(1, aberta.largura / largura),
    };
  });

  protected readonly andamento = computed(() => {
    const aberta = this.sobreposicoes.previa();
    return aberta ? andamentoDe(aberta.titulo, this.estado) : null;
  });

  protected readonly duracao = duracao;
  private readonly catalogo = inject(CatalogoDoPortal);
  /** O nome de um conteúdo da categoria ("Trilha"). */
  protected nomeDaCategoria(t: Titulo): string {
    return this.catalogo.nomeDaCategoria(t);
  }

  /** Pensado para a faixa do diagnóstico de quem está assistindo. */
  protected indicado(t: Titulo): boolean {
    return indicadoPara(t, this.conta.pessoa()?.faixa);
  }

  constructor() {
    // Trocar de página (ou abrir os detalhes) fecha a prévia.
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.sobreposicoes.fecharPrevia());
    effect(() => {
      this.sobreposicoes.previa();
      untracked(() => {
        this.comSom.set(false);
      });
    });
  }
}
