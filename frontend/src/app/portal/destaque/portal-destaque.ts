import { NgOptimizedImage } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento, telaQueCombina } from '../../compartilhado/util';
import { duracao, imagemDe, indicadoPara, NOME_DA_FAIXA, nomeEmPartes, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { PortalEstado } from '../portal-estado';
import { SeloOriginal } from '../selo-original';
import { Sobreposicoes } from '../sobreposicoes';
import { PortalVideo } from '../video/portal-video';

/** Quanto tempo a foto fica sozinha antes de o vídeo entrar. */
const ESPERA_DO_VIDEO = 2500;

/**
 * O destaque do topo da página: a foto, que dá lugar ao trailer sem som depois de alguns segundos, o
 * nome grande, a frase do painel (na home), um resumo e os dois botões. A foto é a do destaque largo ou, com
 * a tela em pé, a do destaque em pé, que no celular entra inteira, com o texto por cima da parte de baixo
 * dela. O trailer pausa enquanto a janela de detalhes está aberta.
 */
@Component({
  selector: 'app-portal-destaque',
  imports: [NgOptimizedImage, RouterLink, Icone, FocoDaFoto, PortalVideo, SeloOriginal],
  templateUrl: './portal-destaque.html',
  styleUrls: ['../portal-base.css', './portal-destaque.css'],
})
export class PortalDestaque {
  readonly titulo = input.required<Titulo>();
  /** A frase do painel, sobre o nome (só na home). */
  readonly frase = input('');

  protected readonly sobreposicoes = inject(Sobreposicoes);
  private readonly conta = inject(ContaPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly planos = inject(PlanosDoPortal);
  protected readonly manter = MANTER_ROLAGEM;

  /** O trailer está montado (depois da espera)… */
  protected readonly tocando = signal(false);
  /** …e já começou: só então a foto some. */
  protected readonly rodando = signal(false);
  protected readonly terminou = signal(false);
  protected readonly comSom = signal(false);

  private readonly emPe = telaQueCombina('(orientation: portrait)');
  protected readonly foto = computed(() =>
    imagemDe(this.titulo(), this.emPe() ? 'destaqueEmPe' : 'destaqueLargo'),
  );
  /** O espaço é 4:5 com a tela em pé; na tela deitada, é a largura que manda, e basta a da própria foto. */
  protected readonly fonte = computed(() => this.foto() + (this.emPe() ? '?ar=4:5' : ''));
  protected readonly nome = computed(() => nomeEmPartes(this.titulo().nome));
  protected readonly duracao = computed(() => duracao(this.titulo()));
  /** O nome de um conteúdo da categoria ("Trilha"). */
  protected readonly categoria = computed(() => this.catalogo.nomeDaCategoria(this.titulo()));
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
      this.rodando.set(false);
      this.terminou.set(false);
      if (!t.video || semMovimento()) return;
      const espera = setTimeout(() => this.tocando.set(true), ESPERA_DO_VIDEO);
      aoLimpar(() => clearTimeout(espera));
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
    this.rodando.set(false);
    this.terminou.set(true);
  }
}
