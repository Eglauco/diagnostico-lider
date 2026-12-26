import { Component, inject, output, signal, viewChild } from '@angular/core';

import { EscolherAula, O_QUE_FALTA_NA_AULA } from './escolher-aula';
import { Janela } from './janela';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { LIMITE_DA_MENSAGEM } from './regras-das-mensagens';
import type { Trecho } from './tipos-das-mensagens';

/** Mandar uma aula ou um conteúdo, no minuto certo, com uma frase se a pessoa quiser. */
@Component({
  selector: 'app-mandar-aula',
  imports: [Janela, EscolherAula],
  template: `
    <app-janela titulo="Uma aula ou um conteúdo" (fechou)="fechou.emit()">
      <app-escolher-aula [(trecho)]="trecho" />
      @if (trecho()) {
        <label class="etiqueta" for="texto-da-aula">Escreva algo<span>, se quiser</span></label>
        <div class="campo">
          <textarea
            #campo
            id="texto-da-aula"
            rows="2"
            autocapitalize="sentences"
            placeholder="Por que você lembrou de {{ mesa.nome() }}?"
            [attr.maxlength]="limite"
            [value]="texto()"
            (input)="texto.set(campo.value)"
          ></textarea>
        </div>
      }
      <button
        pe
        type="button"
        class="m-botao m-verde pe-largo"
        [attr.aria-disabled]="!trecho() || null"
        (click)="mandar()"
      >
        Mandar para {{ mesa.nome() }}
      </button>
    </app-janela>
  `,
  styleUrls: ['./mensagens-base.css', './campos-das-janelas.css'],
})
export class MandarAula {
  readonly fechou = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly janela = viewChild.required(Janela);
  protected readonly limite = LIMITE_DA_MENSAGEM;
  protected readonly trecho = signal<Trecho | null>(null);
  protected readonly texto = signal('');

  protected mandar(): void {
    const t = this.trecho();
    if (!t) {
      this.janela().irPara(O_QUE_FALTA_NA_AULA);
      return;
    }
    const texto = this.texto().trim();
    this.mensagens.enviar(
      this.mesa.codigo(),
      {
        tipo: 'trecho',
        conteudo: t.conteudo,
        ...(t.aula ? { aula: t.aula } : {}),
        ...(t.segundos ? { segundos: t.segundos } : {}),
        ...(texto ? { texto } : {}),
      },
      { trecho: t },
    );
    this.janela().fechar();
  }
}
