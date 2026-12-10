import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CAMINHO_DA_CURVA } from '../../certificado/certificado-publico';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { DadosDosCertificados, oQueFalta, quemVeOsCertificados } from './dados-dos-certificados';
import { MiniCertificado } from './mini-certificado';

/**
 * Seus certificados na Minha jornada: os mais recentes como papel (um no celular, dois no tablet, três
 * no computador), o que falta para o próximo e o caminho para todos. Sem nenhum ainda, o papel em
 * branco mostra o que vem.
 */
@Component({
  selector: 'app-cartao-dos-certificados',
  imports: [RouterLink, Icone, MiniCertificado],
  template: `
    <section class="j-cartao" aria-labelledby="certificados-titulo">
      <h2 id="certificados-titulo" class="j-sobre">Seus certificados</h2>
      @if (c.dados(); as d) {
        @if (d.certificados.length) {
          <p class="j-titulo">
            {{ numero(d.certificados.length) }}
            {{ d.certificados.length === 1 ? 'certificado conquistado' : 'certificados conquistados' }}
          </p>
          <ul class="papeis">
            @for (cert of recentes(); track cert.conteudo) {
              <li><app-mini-certificado [certificado]="cert" /></li>
            }
          </ul>
        } @else {
          <div class="vazio">
            <div class="fantasma" aria-hidden="true">
              <svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
                <path [attr.d]="caminho" />
              </svg>
            </div>
            <div>
              <p class="j-titulo">Seu primeiro certificado vem ao concluir um conteúdo</p>
              <p class="j-texto">
                Com o seu nome e um código para quem quiser conferir. Se o conteúdo tem avaliações,
                ele pede 7,0 em cada módulo.
              </p>
            </div>
          </div>
        }
        @if (c.erroAoAbrir(); as erro) {
          <p class="falha-abrir" role="alert">
            <app-icone nome="alerta" [tamanho]="18" />{{ erro }}
          </p>
        }
        @if (pendente(); as p) {
          <div class="pouco">
            <p class="j-texto">
              <strong>Falta pouco: {{ p.nome }}.</strong> {{ oQueFalta(p) }}
            </p>
            @if (p.faltam[0]; as f) {
              <a
                class="j-botao j-botao-cinza"
                [routerLink]="['/portal-lider/avaliacao', p.conteudo, f.modulo]"
              >
                {{ f.melhorEmDecimos === null ? 'Fazer a avaliação' : 'Refazer a avaliação'
                }}<span class="sr-only"> do módulo {{ f.modulo }} de {{ p.nome }}</span>
              </a>
            }
          </div>
        }
      } @else if (c.erro()) {
        <p class="j-texto">Não deu para carregar os seus certificados agora.</p>
        <div class="j-acoes">
          <button type="button" class="j-botao j-botao-cinza" (click)="c.atualizar(true)">
            Tentar de novo
          </button>
        </div>
      } @else {
        <p class="sr-only" role="status">Carregando os seus certificados</p>
        <div class="esqueleto" aria-hidden="true"></div>
      }
      <a class="j-link" routerLink="/portal-lider/minha-jornada/certificados"
        >Ver seus certificados <app-icone nome="seta-direita" [tamanho]="18"
      /></a>
      <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    </section>
  `,
  styleUrls: ['./jornada-base.css'],
  styles: `
    .papeis {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      margin: 16px 0 4px;
      padding: 0;
      list-style: none;
    }
    /* No celular, só o mais recente; no tablet, os dois mais recentes; no computador, três. */
    .papeis li:nth-child(n + 2) {
      display: none;
    }
    @media (min-width: 48rem) {
      .papeis {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .papeis li:nth-child(2) {
        display: block;
      }
    }
    @media (min-width: 80rem) {
      .papeis {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 20px;
      }
      .papeis li:nth-child(3) {
        display: block;
      }
    }
    .vazio {
      display: grid;
      align-items: center;
      gap: 20px;
    }
    .fantasma {
      display: none;
      position: relative;
      aspect-ratio: 297 / 210;
      border: 1.5px dashed rgba(255, 255, 255, 0.3);
      border-radius: 12px;
    }
    .fantasma svg {
      position: absolute;
      right: 18px;
      bottom: 34%;
      left: 0;
      width: calc(100% - 18px);
      height: 22%;
      overflow: visible;
    }
    .fantasma path {
      fill: none;
      stroke: rgba(47, 203, 107, 0.45);
      stroke-width: 4px;
      stroke-linecap: round;
      stroke-dasharray: 2 9;
      vector-effect: non-scaling-stroke;
    }
    @media (min-width: 48rem) {
      .vazio {
        grid-template-columns: 180px minmax(0, 1fr);
        margin-top: 12px;
      }
      .fantasma {
        display: block;
      }
      .vazio .j-titulo {
        margin-top: 0;
      }
    }
    .pouco {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 16px;
      margin-top: 12px;
      padding-top: 4px;
    }
    .pouco .j-texto {
      flex: 1 1 18rem;
      margin: 8px 0 0;
    }
    .pouco strong {
      color: #fff;
      font-weight: 600;
    }
    .pouco .j-botao {
      margin-top: 8px;
    }
    .falha-abrir {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 12px 0 0;
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(255, 143, 133, 0.12);
      color: #ffb3ab;
      font-size: 15px;
      line-height: 1.45;
    }
    .falha-abrir app-icone {
      margin-top: 2px;
    }
    .esqueleto {
      height: 120px;
      margin-top: 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.06);
    }
  `,
})
export class CartaoDosCertificados {
  readonly empresas = input<string[]>([]);

  protected readonly c = inject(DadosDosCertificados);
  protected readonly numero = numero;
  protected readonly caminho = CAMINHO_DA_CURVA;
  protected readonly oQueFalta = oQueFalta;
  protected readonly recentes = computed(() => this.c.dados()?.certificados.slice(0, 3) ?? []);
  protected readonly pendente = computed(() => this.c.dados()?.pendentes[0] ?? null);
  protected readonly quemVe = computed(() => quemVeOsCertificados(this.empresas()));

  constructor() {
    void this.c.atualizar();
  }
}
