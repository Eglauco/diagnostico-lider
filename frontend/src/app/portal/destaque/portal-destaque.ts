import { NgOptimizedImage } from '@angular/common';
import { Component, computed, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento } from '../../compartilhado/util';
import { duracao, indicadoPara, NOME_DA_FAIXA, nomeDoTipo, Titulo, urlDoVideo } from '../catalogo';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { Sobreposicoes } from '../sobreposicoes';

/** Quanto tempo a foto fica sozinha antes de o vídeo entrar. */
const ESPERA_DO_VIDEO = 2500;

/**
 * O destaque do topo da página: a foto, que dá lugar ao vídeo sem som depois de alguns segundos, o
 * nome grande, um resumo e os dois botões. O vídeo pausa enquanto a janela de detalhes está aberta.
 */
@Component({
  selector: 'app-portal-destaque',
  imports: [NgOptimizedImage, RouterLink, Icone],
  templateUrl: './portal-destaque.html',
  styleUrls: ['../portal-base.css', './portal-destaque.css'],
})
export class PortalDestaque {
  readonly titulo = input.required<Titulo>();

  private readonly sobreposicoes = inject(Sobreposicoes);
  private readonly conta = inject(ContaPortal);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected readonly manter = MANTER_ROLAGEM;

  protected readonly tocando = signal(false);
  protected readonly terminou = signal(false);
  protected readonly comSom = signal(false);

  protected readonly duracao = computed(() => duracao(this.titulo()));
  protected readonly tipo = computed(() => nomeDoTipo(this.titulo()));
  protected readonly urlDoVideo = urlDoVideo;
  protected readonly selos = computed(() => {
    const t = this.titulo();
    const faixa = this.conta.pessoa()?.faixa ?? null;
    // Os selos fixos falam do platô: só valem para quem está nele; os outros veem o da própria faixa.
    const selos = (t.premios ?? []).filter((s) => !/platô/i.test(s) || faixa === 'PLATO');
    if (faixa && indicadoPara(t, faixa) && !selos.some((s) => /indicad/i.test(s))) {
      selos.push(`Indicado para quem está ${NOME_DA_FAIXA[faixa]}`);
    }
    return selos;
  });

  constructor() {
    effect((aoLimpar) => {
      const t = this.titulo();
      this.tocando.set(false);
      this.terminou.set(false);
      if (!t.video || semMovimento()) return;
      const espera = setTimeout(() => this.tocando.set(true), ESPERA_DO_VIDEO);
      aoLimpar(() => clearTimeout(espera));
    });
    // Com a janela de detalhes aberta, o destaque fica parado (e calado).
    effect(() => {
      const elemento = this.video()?.nativeElement;
      if (!elemento) return;
      if (this.sobreposicoes.janelaAberta()) elemento.pause();
      else if (!this.terminou()) void elemento.play().catch(() => undefined);
    });
  }

  protected alternarSom(): void {
    if (this.terminou()) {
      this.terminou.set(false);
      this.tocando.set(true);
      return;
    }
    this.comSom.update((ligado) => !ligado);
  }

  protected acabou(): void {
    this.tocando.set(false);
    this.terminou.set(true);
  }
}
