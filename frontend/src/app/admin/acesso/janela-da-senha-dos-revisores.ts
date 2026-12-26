import { Component, computed, inject, output, signal, viewChild } from '@angular/core';

import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { campoRecusado } from '../campo-recusado';
import { JanelaDaCentral } from '../suporte/janela-da-central';
import { ContasDosRevisores } from './dados-dos-revisores';
import { RevisoresApi } from './revisores-api';
import { SenhaDosRevisores } from './senha-dos-revisores';

/** Trocar a senha das três contas dos revisores (PUT /api/admin/revisores/senha). */
@Component({
  selector: 'app-janela-da-senha-dos-revisores',
  imports: [JanelaDaCentral, SenhaDosRevisores],
  styleUrls: ['../suporte/suporte.css', '../suporte/formulario-da-central.css'],
  styles: `
    /* O que não é de um campo fica junto dos botões: no fim do conteúdo, passaria fora da vista. */
    [pe] > .falha {
      margin: 0 0 12px;
    }
  `,
  template: `
    <app-janela-da-central
      #janela
      titulo="Trocar a senha"
      [ocupada]="enviando()"
      [porSalvar]="porSalvar()"
      (fechou)="fechou.emit()"
    >
      <p class="vazio mb-5">
        Vale para as três contas, e quem estiver no app agora precisa entrar de novo. Troque também
        nas fichas das duas lojas: com a senha antiga, o revisor não entra.
      </p>
      <app-senha-dos-revisores idCampo="nova-senha-dos-revisores" rotulo="Nova senha" />
      <div pe>
        @if (falha(); as f) {
          <p class="falha" role="alert">{{ f }}</p>
        }
        <div class="botoes">
          <button
            type="button"
            class="botao-mesa forte grande"
            [attr.aria-busy]="enviando() || null"
            (click)="trocar()"
          >
            {{ enviando() ? 'Trocando…' : 'Trocar a senha' }}
          </button>
          <button
            type="button"
            class="botao-mesa grande"
            [disabled]="enviando()"
            (click)="janela.desistir($event)"
          >
            Cancelar
          </button>
        </div>
      </div>
    </app-janela-da-central>
  `,
})
export class JanelaDaSenhaDosRevisores {
  private readonly api = inject(RevisoresApi);
  private readonly aJanela = viewChild.required(JanelaDaCentral);
  private readonly campo = viewChild.required(SenhaDosRevisores);
  readonly trocou = output<ContasDosRevisores>();
  readonly fechou = output();

  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly porSalvar = computed(() => !!this.campo().senha());

  protected async trocar(): Promise<void> {
    if (this.enviando() || !this.campo().confere()) return;
    this.enviando.set(true);
    this.falha.set(null);
    try {
      this.trocou.emit(await this.api.trocarSenha(this.campo().senha()));
      this.aJanela().fechar();
    } catch (e) {
      const campo = campoRecusado(e) ?? undefined;
      const texto = falhaDe(
        e,
        'Não deu para trocar a senha. Confira a internet e tente de novo.',
        campo,
      );
      if (campo === 'senha') this.campo().recusar(texto);
      else this.falha.set(texto);
    } finally {
      this.enviando.set(false);
    }
  }
}
