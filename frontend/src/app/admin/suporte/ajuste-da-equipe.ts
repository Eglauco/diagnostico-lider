import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { NOME_DA_SITUACAO } from './contas-do-suporte';
import type { NaEquipe } from './dados-do-suporte';
import { Rosto } from './rosto';
import { SuporteApi } from './suporte-api';

/** Quem atende. O cadastro é o de sempre, em Usuários: uma pessoa, um cadastro. */
@Component({
  selector: 'app-ajuste-da-equipe',
  imports: [Rosto, RouterLink],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  template: `
    <section class="quadro" aria-labelledby="ajuste-equipe">
      <div class="cabeca">
        <div>
          <h3 id="ajuste-equipe">Quem atende</h3>
          <p class="explica">
            Você escolhe quem atende em Usuários, junto com o nome, a foto e a saudação que o líder
            vê.
          </p>
        </div>
        <a class="botao-mesa forte" routerLink="/administrador/usuarios">Abrir Usuários</a>
      </div>
      @if (falha(); as f) {
        <p class="falha" role="alert">{{ f }}</p>
        <button type="button" class="botao-mesa mt-3" (click)="ler()">Tentar de novo</button>
      } @else {
        <ul class="itens" [attr.aria-busy]="equipe() === null">
          @for (p of atendem(); track p.id) {
            <li>
              <app-rosto
                [nome]="p.nomeNoPainel"
                [foto]="p.foto"
                [lado]="44"
                [equipe]="true"
                [situacao]="p.situacao"
              />
              <div class="sobre">
                <strong>{{ p.nomeNoPainel }}</strong>
                <small>O líder vê “{{ p.nome }}” · {{ situacoes[p.situacao] }}</small>
              </div>
              <a
                class="botao-mesa"
                routerLink="/administrador/usuarios"
                [queryParams]="{ editar: p.id }"
                [attr.aria-label]="'Mudar ' + p.nomeNoPainel"
                >Mudar</a
              >
            </li>
          } @empty {
            <li class="sobre">
              {{
                equipe() === null
                  ? 'Abrindo…'
                  : 'Ninguém atende ainda. Escolha a primeira pessoa em Usuários.'
              }}
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class AjusteDaEquipe {
  private readonly api = inject(SuporteApi);

  protected readonly situacoes = NOME_DA_SITUACAO;
  protected readonly equipe = signal<NaEquipe[] | null>(null);
  protected readonly falha = signal<string | null>(null);
  /** Quem foi desativado em Usuários já não entra no painel: o cadastro dele espera, e aqui ele não aparece. */
  protected readonly atendem = computed(() =>
    (this.equipe() ?? []).filter((p) => p.ativo && p.atende),
  );

  constructor() {
    void this.ler();
  }

  protected async ler(): Promise<void> {
    this.falha.set(null);
    try {
      this.equipe.set(await this.api.equipe());
    } catch (e) {
      this.falha.set(falhaDe(e, 'Não deu para abrir a lista. Confira a internet.'));
    }
  }
}
