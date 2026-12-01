import { Location, NgOptimizedImage } from '@angular/common';
import { Component, computed, DOCUMENT, effect, ElementRef, inject, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, NavigationStart, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento } from '../../compartilhado/util';
import { PortalAvaliacao } from '../avaliacao/portal-avaliacao';
import { PortalCapa } from '../capa/portal-capa';
import {
  Aula,
  duracao,
  fotoDaAula,
  indicadoPara,
  NIVEIS,
  NOME_DA_FAIXA,
  semelhantes,
  titulo,
  Titulo,
  urlDoVideo,
} from '../catalogo';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { andamentoDe } from '../previa/portal-previa';
import { PortalEstado } from '../portal-estado';
import { Sobreposicoes } from '../sobreposicoes';

/**
 * A janela de detalhes de um título, aberta por ?t= em qualquer página do portal (o link pode ser
 * compartilhado, e o voltar do navegador fecha a janela). Por cima: o vídeo, o nome e os botões;
 * depois, as informações, as aulas por módulo, os títulos semelhantes e o "Sobre".
 */
@Component({
  selector: 'app-janela-detalhes',
  imports: [NgOptimizedImage, RouterLink, Icone, PortalAvaliacao, PortalCapa],
  templateUrl: './janela-detalhes.html',
  styleUrls: ['../portal-base.css', './janela-detalhes.css', './janela-detalhes-listas.css'],
})
export class JanelaDetalhes {
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly local = inject(Location);
  private readonly raiz = inject(DOCUMENT).documentElement;
  private readonly sobreposicoes = inject(Sobreposicoes);
  protected readonly estado = inject(PortalEstado);
  private readonly conta = inject(ContaPortal);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly manter = MANTER_ROLAGEM;
  protected readonly niveis = NIVEIS;
  protected readonly duracao = duracao;
  protected readonly fotoDaAula = fotoDaAula;
  protected readonly urlDoVideo = urlDoVideo;

  private readonly id = toSignal(this.rota.queryParamMap.pipe(map((p) => p.get('t'))), { initialValue: null });
  protected readonly titulo = computed(() => titulo(this.id()));
  protected readonly andamento = computed(() => {
    const t = this.titulo();
    return t ? andamentoDe(t, this.estado) : null;
  });
  /** A faixa do diagnóstico de quem assiste, quando o título foi pensado para ela ("Indicado para você"). */
  protected readonly faixaIndicada = computed(() => {
    const t = this.titulo();
    const faixa = this.conta.pessoa()?.faixa;
    return t && faixa && indicadoPara(t, faixa) ? NOME_DA_FAIXA[faixa] : null;
  });
  protected readonly semelhantes = computed(() => {
    const t = this.titulo();
    return t ? semelhantes(t) : [];
  });

  /** O módulo à mostra: o da aula em que a pessoa parou, ou o primeiro. */
  protected readonly modulo = linkedSignal(() => {
    const t = this.titulo();
    const aula = this.andamento()?.aulaId;
    return t?.modulos?.find((m) => m.aulas.some((a) => a.id === aula))?.numero ?? 1;
  });
  protected readonly moduloAtual = computed(() => this.titulo()?.modulos?.find((m) => m.numero === this.modulo()) ?? null);
  protected readonly escolhendoModulo = signal(false);
  protected readonly todosSemelhantes = linkedSignal({ source: this.titulo, computation: () => false });

  protected readonly tocando = signal(false);
  protected readonly comSom = signal(false);

  /**
   * Fechar a janela volta no histórico só quando foi o próprio portal que acrescentou o ?t= à
   * página (a entrada de antes é a mesma página, sem a janela). Chegando por um link ou pelo
   * voltar do navegador, fechar troca o endereço pelo mesmo sem o ?t=.
   */
  private podeVoltar = false;
  private aberta = false;
  private gatilho = 'imperative';
  private urlAtual: string | null = null;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof NavigationStart) this.gatilho = e.navigationTrigger ?? 'imperative';
      if (!(e instanceof NavigationEnd)) return;
      const anterior = this.urlAtual;
      this.urlAtual = e.urlAfterRedirects;
      const tinha = !!anterior && this.temJanela(anterior);
      if (!this.temJanela(this.urlAtual)) this.podeVoltar = false;
      else if (!tinha) this.podeVoltar = this.gatilho === 'imperative' && !!anterior;
      else if (this.gatilho !== 'imperative') this.podeVoltar = false;
    });

    effect((aoLimpar) => {
      const t = this.titulo();
      const dialogo = this.dialogo().nativeElement;
      untracked(() => {
        this.tocando.set(false);
        this.escolhendoModulo.set(false);
        if (t && !dialogo.open) {
          dialogo.showModal();
          this.aberta = true;
          this.raiz.classList.add('portal-janela');
          this.sobreposicoes.janelaAberta.set(true);
          this.sobreposicoes.fecharPrevia();
        } else if (!t && this.aberta) {
          // O ?t= saiu da URL (voltar do navegador ou outra página): só fecha, sem navegar de novo.
          if (dialogo.open) dialogo.close();
          this.aoFechar();
        }
        if (t) dialogo.scrollTop = 0;
      });
      if (t?.video && !semMovimento()) {
        const espera = setTimeout(() => this.tocando.set(true), 1200);
        aoLimpar(() => clearTimeout(espera));
      }
    });
  }

  /**
   * A janela fechou (Esc, X, clique fora ou o voltar do navegador). Roda uma vez por abertura: o
   * Esc chega pelos eventos do próprio diálogo (cancel e close), e o X e o clique fora chamam direto,
   * sem depender do evento close (que alguns navegadores atrasam ou nem disparam).
   */
  protected aoFechar(): void {
    if (!this.aberta) return;
    this.aberta = false;
    this.raiz.classList.remove('portal-janela');
    this.sobreposicoes.janelaAberta.set(false);
    this.comSom.set(false);
    if (!this.id()) return;
    if (this.podeVoltar) {
      this.podeVoltar = false;
      this.local.back();
    } else {
      void this.router.navigate([], {
        relativeTo: this.rota,
        queryParams: { t: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
        state: MANTER_ROLAGEM,
      });
    }
  }

  protected fechar(): void {
    const dialogo = this.dialogo().nativeElement;
    if (dialogo.open) dialogo.close();
    this.aoFechar();
  }

  /** Clique no escuro em volta do painel fecha a janela. */
  protected cliqueNoFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  private temJanela(url: string): boolean {
    return !!this.router.parseUrl(url).queryParams['t'];
  }

  protected escolherModulo(numero: number): void {
    this.modulo.set(numero);
    this.escolhendoModulo.set(false);
  }

  protected fracaoDaAula(t: Titulo, aula: Aula): number | null {
    const p = this.estado.progressoDe(t.id);
    if (!p) return null;
    if (p.concluido) return 1;
    const aulas = t.modulos?.flatMap((m) => m.aulas) ?? [];
    const indiceAtual = aulas.findIndex((a) => a.id === p.aula);
    const indice = aulas.findIndex((a) => a.id === aula.id);
    if (indice < indiceAtual) return 1;
    if (indice === indiceAtual) return this.estado.fracao(t.id);
    return null;
  }
}
