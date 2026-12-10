import { Component, computed, input } from '@angular/core';

import { Icone } from '../icone';

/**
 * Quem vê o quê: o que fica só com a pessoa, o que a empresa acompanha e o que a equipe da plataforma
 * vê. É a verdade do que cada um recebe (o painel do gestor e o do administrador), dita antes de a
 * pessoa precisar perguntar.
 */
@Component({
  selector: 'app-quem-ve',
  imports: [Icone],
  template: `
    @let empresa = empresas()[0];
    <section class="quem-ve" aria-labelledby="quem-ve-titulo">
      <h2 id="quem-ve-titulo" class="titulo">Quem vê o quê</h2>
      <p class="intro">
        Sua jornada é sua.
        @if (empresa) {
          {{ empresa }} acompanha parte dela para apoiar o seu desenvolvimento. Veja o que cada um
          vê.
        } @else {
          Veja o que fica só com você e o que a equipe da plataforma vê.
        }
      </p>
      <div class="colunas">
        <div class="coluna">
          <h3><app-icone nome="cadeado" [tamanho]="20" />Só você</h3>
          <ul>
            <li>Sua meta da semana e suas pausas</li>
            <li>Seu horário de estudo</li>
            <li>A sua Minha lista</li>
            <li>Seus avisos e o resumo semanal por e-mail</li>
          </ul>
        </div>
        @if (empresa) {
          <div class="coluna">
            <h3><app-icone nome="olho" [tamanho]="20" />Você e {{ empresa }}</h3>
            <ul>
              <li>Seu tempo assistindo às aulas, com os dias e os horários</li>
              <li>Os conteúdos que você começou e concluiu</li>
              <li>O que você curtiu</li>
              <li>A nota de cada tentativa das avaliações</li>
            </ul>
          </div>
        }
        <div class="coluna">
          <h3><app-icone nome="globo" [tamanho]="20" />Você e a equipe da plataforma</h3>
          <ul>
            <li>
              {{
                empresa
                  ? 'Tudo o que ' + empresa + ' vê'
                  : 'O seu uso do portal e as notas das avaliações'
              }}
            </li>
            <li>O resultado do seu diagnóstico</li>
            <li>As respostas das avaliações</li>
          </ul>
        </div>
      </div>
      @if (empresa) {
        <p class="nunca">
          <app-icone nome="cadeado" [tamanho]="18" />
          <span
            ><strong>{{ empresa }} não vê o resultado do seu diagnóstico.</strong> Ela vê só o do
            grupo, somado.</span
          >
        </p>
      }
      @if (outras().length) {
        <p class="outras">Também acompanham o seu uso: {{ outras().join(', ') }}.</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .quem-ve {
      margin: 0 var(--pl-margem);
      padding: 22px 20px;
      border: 1px solid var(--pl-linha);
      border-radius: 20px;
    }
    @media (min-width: 64rem) {
      .quem-ve {
        padding: 28px 30px;
      }
    }
    .titulo {
      margin: 0;
      font-family: var(--pl-fonte-titulo);
      font-size: 22px;
      font-weight: 600;
    }
    .intro {
      max-width: 44em;
      margin: 8px 0 0;
      color: var(--pl-texto-2);
      font-size: 15px;
      line-height: 1.5;
    }
    .colunas {
      display: grid;
      gap: 18px;
      margin-top: 18px;
    }
    @media (min-width: 48rem) {
      .colunas {
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        gap: 24px;
      }
    }
    .coluna h3 {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font-size: 16px;
      font-weight: 700;
    }
    .coluna ul {
      display: grid;
      gap: 6px;
      margin: 10px 0 0;
      padding: 0 0 0 28px;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.45;
    }
    .nunca {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin: 20px 0 0;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.06);
      font-size: 14px;
      line-height: 1.45;
    }
    .nunca app-icone {
      margin-top: 1px;
      color: var(--pl-destaque);
    }
    .outras {
      margin: 12px 0 0;
      color: var(--pl-texto-3);
      font-size: 13px;
    }
  `,
})
export class QuemVe {
  readonly empresas = input<string[]>([]);
  protected readonly outras = computed(() => this.empresas().slice(1));
}
