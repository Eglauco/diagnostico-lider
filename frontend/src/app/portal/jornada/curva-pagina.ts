import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { emAlta } from '../catalogo';
import { PortalFileira } from '../fileira/portal-fileira';
import { Icone } from '../icone';
import { QUEM_VE_O_DIAGNOSTICO } from './cartao-da-curva';
import {
  dataDe,
  dataPorExtenso,
  DIAS_PARA_MEDIR_DE_NOVO,
  diasAtras,
  FAIXA_NO_ESCURO,
} from './contas-da-jornada';
import { CurvaEscura } from './curva-escura';
import { VisaoDaJornada } from './visao-da-jornada';

/**
 * Sua curva da carreira: onde a pessoa está (a fase e o índice), as dimensões com o foco de agora, os
 * conteúdos para esse foco, a evolução entre os diagnósticos e como o resultado é calculado.
 */
@Component({
  selector: 'app-curva-pagina',
  imports: [RouterLink, Icone, CurvaEscura, PortalFileira],
  template: `
    <a class="voltar" routerLink="/portal-lider/minha-jornada"
      ><app-icone nome="seta-esquerda" [tamanho]="20" />Minha jornada</a
    >
    <header class="cabeca">
      <h1>Sua curva da carreira</h1>
      @if (v.jornada()?.diagnostico; as d) {
        <p>
          Do seu diagnóstico de {{ dataPorExtenso(dataDe(d.concluidoEm), v.hoje()) }}. Um retrato do
          momento, não um rótulo: ele muda conforme você se desenvolve.
        </p>
      }
    </header>

    @if (v.jornada(); as j) {
      @if (j.diagnostico; as d) {
        @let f = faixa();
        <div class="grade">
          <section class="j-cartao largo onde" aria-labelledby="onde-titulo">
            <h2 id="onde-titulo" class="sr-only">Onde você está</h2>
            <div class="onde-corpo">
              <app-curva-escura
                [indice]="d.pontuacao"
                [rotulo]="rotulo()"
                [proporcao]="0.42"
                [alturaMaxima]="300"
              />
              <div class="onde-texto">
                <p class="fase">
                  Sua fase: <strong [style.color]="f.cor">{{ f.nome }}</strong>
                </p>
                <p class="indice">
                  Índice {{ d.pontuacao }} de 100 · a fase {{ f.nome }} vai de {{ d.faixaMinima }} a
                  {{ d.faixaMaxima }}.
                </p>
                @if (d.faixaResumo) {
                  <p class="j-texto">{{ d.faixaResumo }}</p>
                }
              </div>
            </div>
          </section>

          @if (d.dimensoes.length) {
            <section class="j-cartao" aria-labelledby="dimensoes-titulo">
              <h2 id="dimensoes-titulo" class="j-sobre">Suas dimensões</h2>
              <ul class="dimensoes">
                @for (dim of d.dimensoes; track dim.codigo) {
                  <li [class.foco]="dim.codigo === foco()?.codigo">
                    <div class="dim-topo">
                      <strong>{{ dim.nome }}</strong>
                      @if (dim.codigo === foco()?.codigo) {
                        <span class="etiqueta">Seu foco agora</span>
                      }
                      <span class="dim-valor"
                        >{{ dim.pontuacao }}<span class="sr-only"> de 100</span></span
                      >
                    </div>
                    <span class="dim-barra" aria-hidden="true"
                      ><span [style.width.%]="dim.pontuacao"></span
                    ></span>
                    @if (dim.descricao) {
                      <span class="dim-texto">{{ dim.descricao }}</span>
                    }
                  </li>
                }
              </ul>
            </section>
          }

          <section class="j-cartao" aria-labelledby="evolucao-titulo">
            @if (medidas().length > 1) {
              <h2 id="evolucao-titulo" class="j-sobre">Sua evolução</h2>
              <p class="j-titulo">{{ fraseDaEvolucao() }}</p>
              <ol class="medidas">
                @for (m of medidas(); track m.em) {
                  <li>
                    <span class="medida-data">{{ dataPorExtenso(dataDe(m.em), v.hoje()) }}</span>
                    <span class="medida-faixa" [style.color]="corDa(m.faixa)">{{
                      nomeDa(m.faixa)
                    }}</span>
                    <span class="medida-indice">{{ m.pontuacao }}</span>
                  </li>
                }
              </ol>
            } @else {
              <h2 id="evolucao-titulo" class="j-sobre">Meça de novo</h2>
              <p class="j-titulo">
                {{
                  diasDesde() >= diasParaMedir
                    ? 'Já faz ' + mesesDesde() + ' meses do seu diagnóstico'
                    : 'O próximo diagnóstico mostra o quanto você andou'
                }}
              </p>
              <p class="j-texto">
                O convite para refazer sai alguns meses depois do primeiro. Quando ele chegar,
                responda: a sua curva nova aparece aqui, ao lado desta.
              </p>
            }
          </section>
        </div>

        @if (conteudos().length && foco(); as fo) {
          <!-- Em fileira, como no resto do portal: qualquer quantidade cabe, sem sobrar um sozinho na linha. -->
          <app-portal-fileira
            [nome]="'Para o seu foco: ' + fo.nome"
            [frase]="'Conteúdos dos temas ligados a ' + fo.nome + ', os mais vistos primeiro.'"
            [itens]="conteudos()"
          />
        }

        <section class="secao" aria-labelledby="como-titulo">
          <div class="grade">
            <details class="j-cartao largo como">
              <summary><h2 id="como-titulo" class="j-titulo">Como calculamos</h2></summary>
              <ul>
                <li>
                  Cada resposta do questionário vale pontos. O índice, de 0 a 100, mostra onde a sua
                  soma ficou entre a menor e a maior soma possíveis.
                </li>
                <li>
                  Cada dimensão usa só as perguntas dela, na mesma escala de 0 a 100. O seu foco é a
                  dimensão com o número mais baixo.
                </li>
                <li>
                  A fase vem do índice: a sua, {{ f.nome }}, vai de {{ d.faixaMinima }} a
                  {{ d.faixaMaxima }}.
                </li>
                <li>
                  O resultado é calculado pelas suas respostas, sem ninguém escolher por você. Se
                  algo não parecer certo,
                  <a class="j-link" routerLink="/portal-lider/suporte">fale com o Suporte</a>.
                </li>
              </ul>
            </details>
          </div>
        </section>

        <div class="j-acoes fim">
          <a class="j-botao j-botao-cinza" [routerLink]="['/resultado', d.id]"
            >Ver o resultado completo</a
          >
        </div>
        <p class="quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe }}</p>
      } @else {
        <div class="grade">
          <section class="j-cartao largo" aria-labelledby="sem-titulo">
            <h2 id="sem-titulo" class="j-titulo">Você ainda não tem um diagnóstico</h2>
            <p class="j-texto">
              O diagnóstico mostra em que ponto da curva da carreira você está e a dimensão que pede
              mais atenção agora. Leva 2 minutos, e o resultado chega na hora e no seu e-mail. O
              diagnóstico feito pelo link de uma empresa fica com ela e não aparece aqui.
            </p>
            <div class="j-acoes">
              <a class="j-botao j-botao-verde" routerLink="/diagnostico">Fazer o meu diagnóstico</a>
            </div>
          </section>
        </div>
      }
    } @else if (v.erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar a sua curva agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="v.atualizar()">
          Tentar de novo
        </button>
      </div>
    } @else {
      <div class="grade" aria-busy="true">
        <p class="sr-only" role="status">Carregando a sua curva</p>
        <div class="esqueleto largo" aria-hidden="true"></div>
      </div>
    }
  `,
  styleUrls: [
    './jornada-base.css',
    './pagina-de-detalhe.css',
    './avaliacoes-pagina.css',
    './curva-pagina.css',
  ],
})
export class CurvaPagina {
  protected readonly v = inject(VisaoDaJornada);
  protected readonly dataDe = dataDe;
  protected readonly dataPorExtenso = dataPorExtenso;
  protected readonly diasParaMedir = DIAS_PARA_MEDIR_DE_NOVO;

  private readonly diagnostico = computed(() => this.v.jornada()?.diagnostico ?? null);
  protected readonly faixa = computed(() => {
    const d = this.diagnostico();
    return (d && FAIXA_NO_ESCURO[d.faixa]) ?? { cor: '#fff', nome: d?.faixaTitulo ?? '' };
  });
  protected readonly foco = computed(() => {
    const dims = this.diagnostico()?.dimensoes ?? [];
    return dims.length ? dims.reduce((a, b) => (b.pontuacao < a.pontuacao ? b : a)) : null;
  });
  protected readonly conteudos = computed(() => emAlta(this.v.daDimensao(), 12));
  protected readonly medidas = computed(() => this.v.jornada()?.medidas ?? []);
  protected readonly diasDesde = computed(() => {
    const d = this.diagnostico();
    return d ? diasAtras(d.concluidoEm, this.v.hoje()) : 0;
  });
  protected readonly mesesDesde = computed(() => Math.max(3, Math.floor(this.diasDesde() / 30)));
  protected readonly fraseDaEvolucao = computed(() => {
    const m = this.medidas();
    const primeira = m[0];
    const ultima = m[m.length - 1];
    const diferenca = ultima.pontuacao - primeira.pontuacao;
    if (diferenca > 0)
      return `Você subiu ${diferenca} ${diferenca === 1 ? 'ponto' : 'pontos'} desde o primeiro diagnóstico`;
    if (diferenca === 0) return 'Seu índice se manteve desde o primeiro diagnóstico';
    return `Seu índice foi de ${primeira.pontuacao} para ${ultima.pontuacao}: o seu foco mostra por onde retomar`;
  });
  protected readonly rotulo = computed(() => {
    const d = this.diagnostico();
    return d
      ? `Curva da carreira: subida, platô e queda. Você está na fase ${this.faixa().nome}, com índice ${d.pontuacao} de 100.`
      : '';
  });
  protected readonly quemVe = QUEM_VE_O_DIAGNOSTICO;

  protected corDa(faixa: string): string {
    return FAIXA_NO_ESCURO[faixa]?.cor ?? '#fff';
  }

  protected nomeDa(faixa: string): string {
    return FAIXA_NO_ESCURO[faixa]?.nome ?? faixa;
  }

  constructor() {
    this.v.atualizar();
  }
}
