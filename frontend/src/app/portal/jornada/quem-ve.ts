import { Component, input } from '@angular/core';

import { Icone } from '../icone';

/**
 * Quem vê o quê: o que fica só com a pessoa, o que os outros líderes veem (a comunidade e o ranking, que são de
 * todos) e o que a equipe da plataforma vê. Desde 19/12/2026 nenhuma empresa vê o uso do portal: o gestor vê só
 * o resultado do grupo no diagnóstico, somado. É a verdade do que cada um recebe, dita antes de a pessoa precisar
 * perguntar.
 */
@Component({
  selector: 'app-quem-ve',
  imports: [Icone],
  template: `
    @let empresa = empresas()[0];
    <section class="quem-ve" aria-labelledby="quem-ve-titulo">
      <h2 id="quem-ve-titulo" class="titulo">Quem vê o quê</h2>
      <p class="intro">
        Sua jornada é sua: nenhuma empresa vê o seu uso do portal. Veja o que fica só com você, o
        que os outros líderes veem e o que a equipe da plataforma vê.
      </p>
      <div class="colunas">
        <div class="coluna">
          <h3><app-icone nome="cadeado" [tamanho]="20" />Só você</h3>
          <ul>
            <li>Seu horário de estudo</li>
            <li>A sua Minha lista</li>
            <li>Seus avisos e o resumo semanal por e-mail</li>
          </ul>
        </div>
        <div class="coluna">
          <h3><app-icone nome="pessoas" [tamanho]="20" />Os outros líderes</h3>
          <ul>
            <li>O que você escreve na comunidade e o seu perfil de lá</li>
            <li>Seu nome no Top 10 do ranking, se você escolher mostrar</li>
            @if (empresa) {
              <li>
                Sua empresa ({{ empresa }}) ao lado do seu nome, se você não esconder no Meu perfil
              </li>
            }
          </ul>
        </div>
        <div class="coluna">
          <h3><app-icone nome="globo" [tamanho]="20" />Você e a equipe da plataforma</h3>
          <ul>
            <li>O seu uso do portal: conteúdos, tempo, dias e horários</li>
            <li>O resultado do seu diagnóstico</li>
            <li>As notas e as respostas das avaliações</li>
          </ul>
        </div>
      </div>
      @if (empresa) {
        <p class="nunca">
          <app-icone nome="cadeado" [tamanho]="18" />
          <span
            ><strong
              >{{ empresa }} não vê o seu uso do portal nem o resultado do seu diagnóstico.</strong
            >
            Ela vê só o resultado do grupo no diagnóstico, somado.</span
          >
        </p>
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
  /** As empresas dos diagnósticos da pessoa (a mais recente primeiro): de onde ela veio. */
  readonly empresas = input<string[]>([]);
}
