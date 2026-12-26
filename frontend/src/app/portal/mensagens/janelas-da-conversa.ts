import { Component, computed, inject, output } from '@angular/core';

import { ComoFoiJanela } from './como-foi';
import { Confirmar } from './confirmar';
import { DenunciarConversa } from './denunciar-conversa';
import { MandarAula } from './mandar-aula';
import type { Falha } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { NovoCombinado } from './novo-combinado';
import { NovosOlhares } from './novos-olhares';
import { ResponderOlhares } from './responder-olhares';

/** As janelas que abrem por cima da conversa, uma por vez (a mesa diz qual). Só carregam quando a primeira abre. */
@Component({
  selector: 'app-janelas-da-conversa',
  imports: [
    NovoCombinado,
    ComoFoiJanela,
    MandarAula,
    NovosOlhares,
    ResponderOlhares,
    DenunciarConversa,
    Confirmar,
  ],
  template: `
    @if (mesa.janela(); as j) {
      @switch (j.qual) {
        @case ('combinado') {
          <app-novo-combinado [inicio]="j.texto" [trecho]="j.trecho" (fechou)="fechar()" />
        }
        @case ('como-foi') {
          <app-como-foi [combinado]="j.combinado" (fechou)="fechar()" />
        }
        @case ('aula') {
          <app-mandar-aula (fechou)="fechar()" />
        }
        @case ('olhares') {
          <app-novos-olhares (fechou)="fechar()" />
        }
        @case ('responder-olhares') {
          <app-responder-olhares [olhares]="j.olhares" (fechou)="fechar()" />
        }
        @case ('denunciar') {
          <app-denunciar-conversa
            [marcada]="j.marcada"
            (fechou)="fechar()"
            (saiu)="saiu.emit('pedido')"
          />
        }
        @case ('apagar') {
          <app-confirmar
            titulo="Apagar a mensagem?"
            [texto]="
              mesa.conversa()?.pessoa
                ? 'Some para você e para ' + mesa.nome() + ', que pode já ter lido.'
                : 'Some desta conversa. Não dá para desfazer.'
            "
            sim="Apagar"
            [acao]="apagar"
            (fechou)="fechar()"
          />
        }
        @case ('limpar') {
          <app-confirmar
            titulo="Limpar a conversa?"
            [texto]="
              mesa.conversa()?.pessoa
                ? 'Tudo o que vocês escreveram some só para você. ' +
                  mesa.nome() +
                  ' continua com a conversa. Não dá para desfazer.'
                : 'Tudo o que vocês escreveram some para você. Não dá para desfazer.'
            "
            sim="Limpar"
            [acao]="limpar"
            (feito)="saiu.emit('conversa')"
            (fechou)="fechar()"
          />
        }
        @case ('bloquear') {
          <app-confirmar
            [titulo]="'Bloquear ' + mesa.nome() + '?'"
            [texto]="aoBloquear()"
            sim="Bloquear"
            [acao]="bloquear"
            (feito)="bloqueou()"
            (fechou)="fechar()"
          />
        }
      }
    }
  `,
})
export class JanelasDaConversa {
  /** Não há mais o que fazer aqui: a conversa ficou limpa, ou o pedido foi bloqueado ou denunciado. */
  readonly saiu = output<'conversa' | 'pedido'>();

  protected readonly mesa = inject(MesaDaConversa);
  protected readonly aoBloquear = computed(
    () =>
      `Vocês deixam de se falar e de se ver na comunidade. ${
        this.mesa.conversa()?.situacao === 'pedido-recebido'
          ? 'O pedido sai daqui.'
          : 'O que já conversaram continua aqui para você ler.'
      } A equipe da comunidade fica sabendo do bloqueio; a pessoa, não.`,
  );

  protected fechar(): void {
    this.mesa.janela.set(null);
  }

  protected readonly apagar = async (): Promise<Falha> => {
    const j = this.mesa.janela();
    return j?.qual === 'apagar'
      ? this.mesa.mensagens.apagar(this.mesa.codigo(), j.mensagem.seq)
      : null;
  };
  protected readonly limpar = () => this.mesa.mensagens.limpar(this.mesa.codigo());
  protected readonly bloquear = () => {
    this.eraPedido = this.mesa.conversa()?.situacao === 'pedido-recebido';
    return this.mesa.mensagens.bloquear(this.mesa.codigo(), true);
  };
  private eraPedido = false;

  protected bloqueou(): void {
    this.mesa.mensagens.dizer(`Você bloqueou ${this.mesa.nome()}.`);
    if (this.eraPedido) this.saiu.emit('pedido');
  }
}
