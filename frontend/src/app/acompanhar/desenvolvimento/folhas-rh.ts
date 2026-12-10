import { Component, computed, inject, output } from '@angular/core';

import { Titulo } from '../../portal/catalogo';
import { AvisoDaAba } from './aviso-da-aba';
import { ConteudoPortalRh } from './conteudo-portal-rh';
import { DadosDaAba } from './dados-da-aba';
import { EvolucaoDoLider } from './dados-exemplo';
import { IndicarRh } from './indicar-rh';
import { LiderPortalRh } from './lider-portal-rh';
import { MensagemPortalRh } from './mensagem-portal-rh';
import { ObrigatoriaRh } from './obrigatoria-rh';
import { PautaRh } from './pauta-rh';
import { ResumoSemanalRh } from './resumo-semanal-rh';

/**
 * As folhas da aba Desenvolvimento, por cima de qualquer seção: o painel de um conteúdo, o do líder, a
 * mensagem pronta, indicar conteúdo, a pauta do 1:1, o conteúdo obrigatório novo e o resumo semanal.
 * Também o aviso do que acabou de acontecer (com "Desfazer"). O PDF da lista de líderes sai pelo menu da
 * seção (SecaoLideres).
 */
@Component({
  selector: 'app-folhas-rh',
  imports: [AvisoDaAba, ConteudoPortalRh, IndicarRh, LiderPortalRh, MensagemPortalRh, ObrigatoriaRh, PautaRh, ResumoSemanalRh],
  template: `
    <!--
      O painel do conteúdo vem antes do do líder: a folha aberta por último fica por cima (showModal), e um
      líder aberto de dentro do conteúdo aparece sobre ele; ao fechar o líder, o conteúdo continua ali.
    -->
    @if (dados.tituloAberto(); as t) {
      <app-conteudo-portal-rh
        [titulo]="t"
        [posicao]="posicaoDoConteudo()"
        [temAnterior]="dados.indiceDoConteudo() > 0"
        [temProximo]="dados.indiceDoConteudo() >= 0 && dados.indiceDoConteudo() < dados.sequenciaDeConteudos().length - 1"
        (fechar)="fecharConteudo.emit()"
        (anterior)="passarConteudo(-1)"
        (proximo)="passarConteudo(1)"
      />
    }
    @if (dados.aberto(); as l) {
      <app-lider-portal-rh
        [evolucao]="l.e"
        [indicacoes]="indicacoesAbertas()"
        [posicao]="posicao()"
        [temAnterior]="dados.indiceAberto() > 0"
        [temProximo]="dados.indiceAberto() >= 0 && dados.indiceAberto() < dados.sequencia().length - 1"
        (fechar)="fecharLider.emit()"
        (anterior)="passar(-1)"
        (proximo)="passar(1)"
        (acao)="dados.escrever($event, [l.e])"
        (removerIndicacao)="tirarIndicacao(l.e, $event)"
      />
    }
    @if (dados.indicando(); as i) {
      <app-indicar-rh
        [lideres]="i.lideres"
        [dimensao]="dados.dimensaoFraca()"
        [foco]="i.foco"
        [indicacoes]="i.lideres.length === 1 ? dados.indicacoes.de(i.lideres[0].lider.id) : []"
        (indicou)="indicou(i.lideres, $event)"
        (fechar)="dados.indicando.set(null)"
      />
    }
    @if (dados.pauta(); as l) {
      <app-pauta-rh [lider]="l" (fechar)="dados.fecharPauta()" />
    }
    @if (dados.novaObrigatoria()) {
      <app-obrigatoria-rh (fechar)="dados.novaObrigatoria.set(false)" />
    }
    @if (dados.resumoSemanal()) {
      <app-resumo-semanal-rh (fechar)="dados.resumoSemanal.set(false)" />
    }
    @if (dados.pedido(); as p) {
      <app-mensagem-portal-rh [pedido]="p" (fechar)="dados.pedido.set(null)" />
    }

    <!-- O que acabou de acontecer, com "Desfazer": aqui sem folha aberta; com uma aberta, dentro dela. -->
    <app-aviso-da-aba onde="pagina" />
  `,
})
export class FolhasRh {
  readonly fecharLider = output<void>();
  readonly trocarLider = output<number>();
  readonly fecharConteudo = output<void>();
  readonly trocarConteudo = output<string>();

  protected readonly dados = inject(DadosDaAba);

  protected readonly indicacoesAbertas = computed(() => {
    const l = this.dados.aberto();
    return l ? this.dados.indicacoes.de(l.e.lider.id) : [];
  });
  protected readonly posicao = computed(() => {
    const i = this.dados.indiceAberto();
    return i >= 0 ? `${i + 1} de ${this.dados.sequencia().length}` : '';
  });

  protected readonly posicaoDoConteudo = computed(() => {
    const i = this.dados.indiceDoConteudo();
    const total = this.dados.sequenciaDeConteudos().length;
    return i >= 0 && total > 1 ? `${i + 1} de ${total}` : '';
  });

  protected passarConteudo(passo: number): void {
    const alvo = this.dados.sequenciaDeConteudos()[this.dados.indiceDoConteudo() + passo];
    if (alvo) this.trocarConteudo.emit(alvo);
  }

  protected passar(passo: number): void {
    const alvo = this.dados.sequencia()[this.dados.indiceAberto() + passo];
    if (alvo) this.trocarLider.emit(alvo.e.lider.id);
  }

  /**
   * Indicou: o líder já vê no topo do portal ("Indicados pelo seu gestor") e a página oferece avisar
   * com a mensagem pronta. Se o servidor recusar, a indicação volta atrás e o aviso diz.
   */
  protected indicou(lideres: EvolucaoDoLider[], titulo: Titulo): void {
    this.dados.indicando.set(null);
    this.dados.pedido.set({ tipo: 'indicar', lideres, titulo });
    this.dados.indicacoes
      .indicar(
        lideres.map((e) => e.lider.id),
        titulo.id,
      )
      .catch(() => this.dados.avisar(`Não deu para indicar ${titulo.nome} agora. Confira a conexão e tente de novo.`));
  }

  protected tirarIndicacao(e: EvolucaoDoLider, tituloId: string): void {
    const nome = this.dados.tituloPorId(tituloId)?.nome ?? 'o conteúdo';
    this.dados.indicacoes
      .remover(e.lider.id, tituloId)
      .then(() => this.dados.avisar(`Indicação de ${nome} retirada. Some do portal de ${e.lider.nome.split(' ')[0]}.`))
      .catch(() => this.dados.avisar(`Não deu para tirar a indicação de ${nome} agora. Tente de novo.`));
  }
}
