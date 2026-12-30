import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SITE } from './compartilhado/enderecos';
import { Marca } from './compartilhado/marca';
import { MarcaDaLideranca } from './compartilhado/marca-da-lideranca';
import { DIAGNOSTICO_INDIVIDUAL } from './compartilhado/nomes';

@Component({
  selector: 'app-nao-encontrado',
  imports: [Marca, MarcaDaLideranca, RouterLink],
  host: { class: 'mx-auto flex min-h-dvh max-w-xl flex-col px-5 pt-5 pb-10 sm:px-8 sm:pt-8' },
  template: `
    <header class="flex">
      @if (destino() === 'inicio') {
        <app-marca-da-lideranca />
      } @else {
        <app-marca />
      }
    </header>
    <main class="flex flex-1 flex-col justify-center">
      <p class="rotulo text-brasa-escura">{{ sobretitulo() }}</p>
      <h1 class="display mt-3 text-[40px] leading-[1.02] font-bold">{{ titulo() }}</h1>
      <p class="mt-4 text-[18px] text-abeto-2">{{ mensagem() }}</p>
      @if (mostrarAcao()) {
        @if (destino() === 'inicio' || !comDiagnostico) {
          <a [href]="inicio" class="botao-primario mt-8 self-start"
            >Ir para o início <span class="seta" aria-hidden="true">→</span></a
          >
        } @else {
          <a routerLink="/diagnostico" class="botao-primario mt-8 self-start"
            >Ir para o diagnóstico <span class="seta" aria-hidden="true">→</span></a
          >
        }
      }
    </main>
  `,
})
export class NaoEncontrado {
  readonly titulo = input('Não encontramos esta página');
  readonly mensagem = input('O endereço pode estar incompleto. Confira o link que você recebeu.');
  /** Link pessoal fechado ou cancelado: mandar para o link geral não ajuda. */
  readonly mostrarAcao = input(true);
  /**
   * De onde é o link: do diagnóstico (a marca é a dele, e a ação leva ao geral) ou de qualquer outra página. Com o diagnóstico
   * individual desligado, a ação leva sempre à página inicial.
   */
  readonly destino = input<'diagnostico' | 'inicio'>('diagnostico');
  readonly sobretitulo = input('Fora da curva');

  protected readonly inicio = SITE + '/';
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
}

/**
 * Um endereço que não existe. Aqui a página não pode ser a própria rota: o roteador põe vazio em toda entrada que não vem
 * do endereço, por cima dos textos padrão, e a tela ficaria só com a marca.
 */
@Component({
  selector: 'app-endereco-errado',
  imports: [NaoEncontrado],
  host: { class: 'block' },
  template: '<app-nao-encontrado destino="inicio" />',
})
export class EnderecoErrado {}
