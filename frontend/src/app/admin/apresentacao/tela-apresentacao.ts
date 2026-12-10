import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, ViewEncapsulation } from '@angular/core';

import { geometriaCurva, posicaoNaCurva } from '../../compartilhado/curva-carreira';
import { estiloFaixa, FAIXAS } from '../../compartilhado/faixas';
import { posicaoDaFoto } from '../../compartilhado/foto-fundo';
import { logoPedeNome, variaveisDoTema } from '../../compartilhado/tema-marca';
import { Contar } from './contar';
import { CurvaApresentacao } from './curva-apresentacao';
import { Roteiro, Tela } from './roteiro';

/** Onde a tela está em relação à que aparece: some para o lado de onde veio. */
export type PosicaoTela = 'antes' | 'agora' | 'depois';

/** A curva decorativa da abertura, dos capítulos e do encerramento (larga e baixa, ao pé da tela). */
const CURVA_ABERTURA = geometriaCurva(1600, 260);

/**
 * Uma tela da apresentação, no visual de sala de conselho: fundo escuro na tinta da empresa (mais
 * funda), números grandes e finos, legendas pequenas em caixa-alta e linhas finas no lugar de
 * etiquetas e cartões. O tamanho de tudo sai da largura do palco (--u, 1% dele), então a mesma
 * tela serve à TV da sala, ao notebook, ao celular deitado e às miniaturas. No celular em pé, o
 * palco ocupa a tela inteira e as colunas viram uma pilha.
 */
@Component({
  selector: 'app-tela-apresentacao',
  imports: [Contar, CurvaApresentacao, DecimalPipe, NgTemplateOutlet],
  encapsulation: ViewEncapsulation.None,
  // Em quatro arquivos (o limite de cada folha de estilo é 12 kB); a ordem importa: o celular sobrepõe.
  styleUrls: ['./tela-base.css', './tela-graficos.css', './tela-blocos.css', './tela-celular.css'],
  host: {
    class: 'ap-tela',
    role: 'group',
    'aria-roledescription': 'tela',
    '[attr.data-pos]': 'pos()',
    '[attr.data-tipo]': 'tela().tipo',
    '[class.ap-estatica]': 'estatico()',
    '[attr.aria-labelledby]': "estatico() ? null : 'ap-titulo-' + tela().id",
    '[attr.aria-label]': "estatico() ? 'Tela ' + numero() + ': ' + tela().titulo : null",
    '[attr.aria-hidden]': "pos() !== 'agora' || estatico() ? 'true' : null",
    '[attr.inert]': "pos() !== 'agora' || estatico() ? '' : null",
    // A paleta da empresa só nas telas (a página do painel em volta continua com a dela).
    '[style]': 'tema()',
  },
  template: `
    @let t = tela();
    @let r = roteiro();
    @let ativa = pos() === 'agora' && !estatico();

    <!-- O assunto: o número do capítulo (ou o ícone da curva, a assinatura) e o tema, em caixa-alta. -->
    <ng-template #rotulo let-texto let-capitulo="capitulo">
      <p class="ap-rotulo ap-entra">
        @if (capitulo) {
          <span class="ap-rotulo-capitulo">{{ capitulo }}</span><i class="ap-rotulo-traco" aria-hidden="true"></i>
        } @else {
          <svg viewBox="0 0 24 16" aria-hidden="true"><path d="M2 13.5C6 13.5 6.6 3 11.5 3S17 3 22 7.5" /></svg>
        }
        {{ texto }}
      </p>
    </ng-template>

    <!-- Uma logo sobre o escuro: branca (vazada, de uma cor) ou numa placa clara. -->
    <ng-template #marca let-logo let-modo="modo" let-nome="nome" let-classe="classe">
      <span class="ap-logo {{ classe }}" [class.ap-logo-branca]="modo === 'branca'" [class.ap-logo-placa]="modo !== 'branca'">
        <img [src]="logo.url" [attr.width]="logo.largura" [attr.height]="logo.altura" [alt]="nome" />
      </span>
    </ng-template>

    @switch (t.tipo) {
      @case ('abertura') {
        @if (t.foto; as f) {
          <img class="ap-foto ap-foto-cinema" [src]="f.url" alt="" [style.object-position]="posicaoDaFoto(f)" decoding="async" />
          <i class="ap-veu ap-veu-capa" aria-hidden="true"></i>
        }
        <ng-container *ngTemplateOutlet="curvaFundo; context: { $implicit: true }" />

        <header class="ap-capa-topo">
          <span class="ap-entra">
            @if (r.empresa.logo; as logo) {
              <ng-container *ngTemplateOutlet="marca; context: { $implicit: logo, modo: r.logos.empresa, nome: r.empresa.nome, classe: 'ap-logo-capa' }" />
            } @else {
              <span class="ap-capa-marca-texto"><b class="ap-sigla">{{ r.empresa.sigla }}</b>{{ r.empresa.nome }}</span>
            }
          </span>
          @if (r.apresentador; as a) {
            <p class="ap-por ap-entra" style="--d: 1">
              <span>Apresentado por</span>
              @if (a.logo; as l) {
                <ng-container *ngTemplateOutlet="marca; context: { $implicit: l, modo: r.logos.apresentador, nome: a.nome ?? 'Logo de quem apresenta', classe: 'ap-logo-por' }" />
              }
              @if (a.nome && (!a.logo || pedeNome(a.logo))) {
                <b>{{ a.nome }}</b>
              }
            </p>
          }
        </header>

        <div class="ap-capa-corpo">
          <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo }" />
          <h2 class="ap-titulo ap-titulo-capa ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
          <i class="ap-capa-traco ap-entra" style="--d: 2" aria-hidden="true"></i>
          <dl class="ap-dados ap-entra" style="--d: 3">
            <div>
              <dt>Preparado para</dt>
              <dd>A diretoria da {{ r.empresa.nome }}</dd>
            </div>
            <div>
              <dt>Data</dt>
              <dd>{{ r.data }}</dd>
            </div>
            <div>
              <dt>{{ r.final ? 'Resultado final' : 'Resultado parcial' }}</dt>
              <dd>{{ t.subtitulo }}</dd>
            </div>
          </dl>
        </div>
      }

      @case ('agenda') {
        <div class="ap-agenda">
          <div>
            <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo }" />
            <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
            <p class="ap-sub ap-entra" style="--d: 2">Cerca de 30 minutos. As perguntas, no fim.</p>
          </div>
          <ol class="ap-agenda-lista">
            @for (c of t.capitulos; track c.numero) {
              <li class="ap-entra" [style.--d]="2 + $index">
                <span class="ap-numero ap-agenda-numero" aria-hidden="true">{{ c.numero }}</span>
                <div>
                  <p class="ap-agenda-nome">{{ c.titulo }}</p>
                  <p class="ap-texto ap-suave">{{ c.frase }}</p>
                </div>
              </li>
            }
          </ol>
        </div>
      }

      @case ('capitulo') {
        <ng-container *ngTemplateOutlet="curvaFundo; context: { $implicit: false }" />
        <div class="ap-capitulo">
          <span class="ap-numero ap-capitulo-numero ap-entra" aria-hidden="true">{{ t.numero }}</span>
          <div class="ap-capitulo-textos">
            <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo }" />
            <h2 class="ap-titulo ap-titulo-capitulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
            <p class="ap-sub ap-entra" style="--d: 2">{{ t.frase }}</p>
          </div>
        </div>
      }

      @case ('participacao') {
        <div class="ap-duas ap-participacao">
          <div class="ap-coluna">
            <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo, capitulo: t.capitulo }" />
            <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
            <p class="ap-numero ap-numero-grande ap-entra" style="--d: 2">
              <span [apContar]="t.percentual" [apContarAtivo]="ativa" [apContarAtraso]="420"></span><span class="ap-unidade">%</span>
              <span class="sr-only">{{ t.percentual }}%</span>
            </p>
            <p class="ap-legenda-numero ap-entra" style="--d: 2">de participação</p>
            <ul class="ap-fatos ap-entra" style="--d: 3">
              @for (f of t.fatos; track f) {
                <li>{{ f }}</li>
              }
            </ul>
          </div>
          <div class="ap-coluna ap-pessoas-area ap-entra" style="--d: 2">
            @if (t.pontos.length) {
              <div class="ap-pessoas" [style.--tam]="tamanhoPessoa(t.total)" [style.--passo]="passoPessoas(t.total)" role="img" [attr.aria-label]="t.responderam + ' de ' + t.total + ' líderes responderam'">
                @for (s of t.pontos; track $index) {
                  <svg class="ap-pessoa" [attr.data-s]="s" [style.--i]="$index" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="7.2" r="4.3" />
                    <path d="M3.6 21.5c.7-4.9 4.1-7.6 8.4-7.6s7.7 2.7 8.4 7.6z" />
                  </svg>
                }
              </div>
            } @else {
              <svg class="ap-anel" viewBox="0 0 120 120" role="img" [attr.aria-label]="t.percentual + '% de participação'">
                <circle cx="60" cy="60" r="50" class="ap-anel-fundo" />
                <circle cx="60" cy="60" r="50" class="ap-anel-valor" pathLength="100" [style.--valor]="t.percentual" />
              </svg>
            }
            <ul class="ap-legenda">
              <li><i data-s="respondeu"></i>Responderam <b>{{ t.responderam | number }}</b></li>
              @if (t.comecaram) {
                <li><i data-s="comecou"></i>Começaram <b>{{ t.comecaram | number }}</b></li>
              }
              <li><i data-s="falta"></i>Ainda não <b>{{ (t.total - t.responderam - t.comecaram) | number }}</b></li>
            </ul>
          </div>
        </div>
        @if (t.nota) {
          <p class="ap-nota ap-entra" style="--d: 4">{{ t.nota }}</p>
        }
      }

      @case ('indice') {
        <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo, capitulo: t.capitulo }" />
        <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
        <div class="ap-indice-meio">
          <p class="ap-numero ap-numero-colossal ap-entra" style="--d: 2">
            <span [apContar]="t.media" [apContarAtivo]="ativa" [apContarAtraso]="420" [apContarDuracao]="1400"></span><span class="ap-unidade">/100</span>
            <span class="sr-only">{{ t.media }} de 100</span>
          </p>
          <div class="ap-indice-lado">
            <p class="ap-marcador ap-entra" style="--d: 3" [style.--cor]="faixa(t.faixa.codigo)?.cor"><i aria-hidden="true"></i>{{ t.faixa.titulo }}</p>
            @if (t.comparacao && t.referencia) {
              <p class="ap-sub ap-entra" style="--d: 4">
                <strong>{{ t.comparacao }}</strong>, que é {{ t.referencia.media }} ({{ t.referencia.lideres | number }} líderes de todas as empresas)
              </p>
            }
            <p class="ap-texto ap-suave ap-entra" style="--d: 4">Mediana {{ t.mediana }} · do menor ao maior, de {{ t.menor }} a {{ t.maior }}</p>
          </div>
        </div>
        <div class="ap-regua ap-entra" style="--d: 3" aria-hidden="true">
          <div class="ap-regua-faixas">
            @for (z of t.zonas; track z.codigo) {
              <div class="ap-regua-zona" [style.left.%]="z.minimo" [style.width.%]="larguraZona(z.minimo, z.maximo)" [style.--cor]="faixa(z.codigo)?.cor">
                <span>{{ z.rotulo }}</span>
                <span class="ap-regua-intervalo">{{ z.minimo }}–{{ z.maximo }}</span>
              </div>
            }
          </div>
          <div class="ap-regua-grupo" [style.left.%]="t.media">
            <span>Grupo <b>{{ t.media }}</b></span>
          </div>
          @if (t.referencia; as ref) {
            <div class="ap-regua-geral" [style.left.%]="ref.media">
              <span>Média geral {{ ref.media }}</span>
            </div>
          }
        </div>
      }

      @case ('curva') {
        <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo, capitulo: t.capitulo }" />
        <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
        @if (t.subtitulo) {
          <p class="ap-marcador ap-entra" style="--d: 2" [style.--cor]="faixas['TRAVADA'].cor"><i aria-hidden="true"></i>{{ t.subtitulo }}</p>
        }
        <figure class="ap-figura">
          <app-curva-apresentacao [pontos]="t.pontos" [faixas]="t.faixas" [retrato]="retrato()" />
          <figcaption class="sr-only">
            Cada bolinha mostra quantos líderes estão naquele trecho da curva, sem identificar ninguém.
            @for (f of t.faixas; track f.codigo) {
              {{ f.rotulo }}: {{ f.quantidade | number }}.
            }
          </figcaption>
        </figure>
      }

      @case ('faixas') {
        <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo, capitulo: t.capitulo }" />
        <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
        <div class="ap-barra-faixas ap-entra" style="--d: 2" aria-hidden="true">
          @for (f of t.faixas; track f.codigo) {
            @if (f.quantidade) {
              <span [style.flex-grow]="f.percentual" [style.background]="faixa(f.codigo)?.cor" [style.--i]="$index"></span>
            }
          }
        </div>
        <ul class="ap-faixas">
          @for (f of t.faixas; track f.codigo) {
            <li class="ap-entra" [style.--d]="3 + $index" [class.ap-vazia]="!f.quantidade" [style.--cor]="faixa(f.codigo)?.cor">
              <p class="ap-faixa-nome"><i aria-hidden="true"></i>{{ f.titulo }}</p>
              <p class="ap-faixa-numeros">
                <span class="ap-numero">{{ f.percentual }}<span class="ap-unidade">%</span></span>
                <span class="ap-texto ap-suave">{{ f.quantidade | number }} {{ f.quantidade === 1 ? 'líder' : 'líderes' }} · índice de {{ f.minimo }} a {{ f.maximo }}</span>
              </p>
              @if (f.leitura) {
                <p class="ap-texto ap-faixa-leitura">{{ f.leitura }}</p>
              }
            </li>
          }
        </ul>
      }

      @case ('dimensoes') {
        <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo, capitulo: t.capitulo }" />
        <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
        <div class="ap-dimensoes" [class.ap-com-acao]="!!t.acao">
          <ul class="ap-dimensoes-lista">
            @for (l of t.linhas; track l.codigo) {
              <li class="ap-entra" [style.--d]="2 + $index">
                <div class="ap-dimensao-topo">
                  <p class="ap-dimensao-nome">
                    {{ l.nome }}
                    @if (l.destaque) {
                      <span class="ap-etiqueta" [attr.data-destaque]="l.destaque">{{ l.destaque === 'forte' ? 'Ponto forte' : 'Pede atenção' }}</span>
                    }
                  </p>
                  <p class="ap-numero ap-dimensao-media">
                    <span [apContar]="l.media" [apContarAtivo]="ativa" [apContarAtraso]="500 + $index * 140"></span>
                    <span class="sr-only">{{ l.media }} de 100</span>
                  </p>
                </div>
                <div class="ap-dimensao-barra" aria-hidden="true">
                  <span [style.width.%]="l.media" [style.background]="l.cor" [style.--i]="$index"></span>
                  @if (l.referencia !== null) {
                    <i [style.left.%]="l.referencia"></i>
                  }
                </div>
                <p class="ap-pequeno ap-suave">
                  {{ l.emAlerta }}% abaixo de {{ t.limites.alerta }} · {{ l.fortes }}% com {{ t.limites.forte }} ou mais
                  @if (l.referencia !== null) {
                    · média geral {{ l.referencia }}
                  }
                </p>
              </li>
            }
          </ul>
          @if (t.acao; as a) {
            <aside class="ap-acao-dimensao ap-entra" style="--d: 5">
              <p class="ap-rotulo-pequeno">Para melhorar {{ a.nome }}</p>
              <p class="ap-texto">{{ a.texto }}</p>
            </aside>
          }
        </div>
      }

      @case ('cargos') {
        <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo, capitulo: t.capitulo }" />
        <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
        <div class="ap-cargos" [class.ap-com-tempos]="t.tempos.length > 0">
          <ul class="ap-escada">
            @for (g of t.degraus; track g.nome) {
              <li class="ap-entra" [style.--d]="2 + $index" [class.ap-mais-travado]="g.maisTravado">
                <div class="ap-degrau-nome">
                  <p>{{ g.nome }}</p>
                  <span class="ap-pequeno ap-suave">{{ g.lideres | number }} {{ g.lideres === 1 ? 'líder' : 'líderes' }}{{ g.maisTravado ? ' · o mais travado' : '' }}</span>
                </div>
                <div class="ap-degrau-barra" aria-hidden="true">
                  @for (parte of g.faixas; track parte.codigo) {
                    @if (parte.quantidade) {
                      <span [style.flex-grow]="parte.percentual" [style.background]="faixa(parte.codigo)?.cor"></span>
                    }
                  }
                </div>
                <p class="ap-numero ap-degrau-media">{{ g.media }}</p>
              </li>
            }
          </ul>
          @if (t.tempos.length) {
            <div class="ap-tempos ap-entra" style="--d: 4">
              <p class="ap-rotulo-pequeno">Tempo no cargo</p>
              <ul>
                @for (tp of t.tempos; track tp.rotulo) {
                  <li>
                    <span>{{ tp.rotulo }}</span>
                    @if (tp.oculto) {
                      <span class="ap-suave">menos de 3 líderes</span>
                    } @else {
                      <span><b class="ap-numero">{{ tp.media }}</b> <span class="ap-suave">· {{ tp.lideres | number }} líderes</span></span>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        </div>
        @if (t.nota) {
          <p class="ap-nota ap-entra" style="--d: 5">{{ t.nota }}</p>
        }
      }

      @case ('acoes') {
        <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo, capitulo: t.capitulo }" />
        <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
        <p class="ap-marcador ap-entra" style="--d: 2" [style.--cor]="faixa(t.faixa.codigo)?.cor"><i aria-hidden="true"></i>{{ t.faixa.titulo }} · {{ t.faixa.percentual }}% do grupo</p>
        <ol class="ap-acoes" [style.--cor]="faixa(t.faixa.codigo)?.cor">
          @for (a of t.acoes; track $index) {
            <li class="ap-entra" [style.--d]="3 + $index">
              <span class="ap-numero ap-acao-numero" aria-hidden="true">{{ dois($index + 1) }}</span>
              <p class="ap-acao-texto">{{ a }}</p>
            </li>
          }
        </ol>
      }

      @case ('resumo') {
        @if (t.foto; as f) {
          <img class="ap-foto ap-foto-parada" [src]="f.url" alt="" [style.object-position]="posicaoDaFoto(f)" decoding="async" />
          <i class="ap-veu ap-veu-resumo" aria-hidden="true"></i>
        }
        <ng-container *ngTemplateOutlet="rotulo; context: { $implicit: t.rotulo }" />
        <h2 class="ap-titulo ap-entra" style="--d: 1" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
        <ul class="ap-resumo">
          @for (n of t.numeros; track n.rotulo) {
            <li class="ap-entra" [style.--d]="2 + $index">
              <p class="ap-numero ap-resumo-numero" [style.color]="n.cor ? corNoEscuro(n.cor) : null">
                <span [apContar]="n.valor" [apContarAtivo]="ativa" [apContarAtraso]="450 + $index * 180"></span><span class="ap-unidade">{{ n.sufixo }}</span>
                <span class="sr-only">{{ n.valor }}{{ n.sufixo === '/100' ? ' de 100' : n.sufixo }}</span>
              </p>
              <p class="ap-resumo-rotulo">{{ n.rotulo }}</p>
              <p class="ap-pequeno ap-suave">{{ n.detalhe }}</p>
            </li>
          }
        </ul>
        <p class="ap-nota ap-entra" style="--d: 5">{{ t.rodape }}</p>
      }

      @case ('encerramento') {
        <ng-container *ngTemplateOutlet="curvaFundo; context: { $implicit: false }" />
        <div class="ap-fim">
          <h2 class="ap-titulo ap-titulo-fim ap-entra" [id]="'ap-titulo-' + t.id">{{ t.titulo }}</h2>
          <div class="ap-fim-linha ap-entra" style="--d: 2">
            <div class="ap-fim-quem">
              @if (r.apresentador; as a) {
                @if (a.logo; as l) {
                  <ng-container *ngTemplateOutlet="marca; context: { $implicit: l, modo: r.logos.apresentador, nome: a.nome ?? 'Logo de quem apresenta', classe: 'ap-logo-fim' }" />
                }
                @if (a.nome && (!a.logo || pedeNome(a.logo))) {
                  <b>{{ a.nome }}</b>
                }
              } @else if (r.empresa.logo; as logo) {
                <ng-container *ngTemplateOutlet="marca; context: { $implicit: logo, modo: r.logos.empresa, nome: r.empresa.nome, classe: 'ap-logo-fim' }" />
              } @else {
                <b>{{ r.empresa.nome }}</b>
              }
            </div>
            @if (t.contatos.length) {
              <dl class="ap-dados ap-fim-contatos">
                @for (c of t.contatos; track c.rotulo) {
                  <div>
                    <dt>{{ c.rotulo }}</dt>
                    <dd>{{ c.texto }}</dd>
                  </div>
                }
              </dl>
            }
          </div>
        </div>
        <p class="ap-fim-rodape ap-entra" style="--d: 3">Preparado para a diretoria da {{ r.empresa.nome }} · {{ r.data }} · Confidencial</p>
      }
    }

    <!-- A curva ao pé da tela: acesa (com o ponto do grupo) na abertura, discreta nos capítulos e no fim. -->
    <ng-template #curvaFundo let-acesa>
      <svg class="ap-abertura-curva" [class.ap-curva-discreta]="!acesa" [attr.viewBox]="'0 0 ' + curvaAbertura.largura + ' ' + curvaAbertura.altura" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
        @if (acesa) {
          <defs>
            <linearGradient [attr.id]="'ap-brilho-' + t.id" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style="stop-color: var(--ap-acento)" stop-opacity="0.24" />
              <stop offset="1" style="stop-color: var(--ap-acento)" stop-opacity="0" />
            </linearGradient>
          </defs>
          <path class="ap-abertura-area" [attr.d]="curvaAbertura.area" [attr.fill]="'url(#ap-brilho-' + t.id + ')'" />
        }
        <path class="ap-abertura-traco" [attr.d]="curvaAbertura.curva" pathLength="1" />
        @if (acesa && pontoAbertura(); as p) {
          <circle class="ap-abertura-pulso" [attr.cx]="p.x" [attr.cy]="p.y" r="10" />
          <circle class="ap-abertura-ponto" [attr.cx]="p.x" [attr.cy]="p.y" r="10" />
        }
      </svg>
    </ng-template>

    <!-- Rodapé: a empresa e "Confidencial" de um lado; quem apresenta e o número da tela do outro. -->
    @if (t.tipo !== 'abertura' && t.tipo !== 'encerramento') {
      <footer class="ap-rodape">
        <span class="ap-rodape-lado">
          @if (r.empresa.logo; as logo) {
            <ng-container *ngTemplateOutlet="marca; context: { $implicit: logo, modo: r.logos.empresa, nome: '', classe: 'ap-logo-rodape' }" />
          }
          <span class="ap-rodape-texto">{{ mostrarNomeNoRodape() ? r.empresa.nome + ' · ' : '' }}Confidencial</span>
        </span>
        <span class="ap-rodape-lado">
          @if (r.apresentador; as a) {
            @if (a.logo; as l) {
              <ng-container *ngTemplateOutlet="marca; context: { $implicit: l, modo: r.logos.apresentador, nome: a.nome ?? '', classe: 'ap-logo-rodape' }" />
            } @else {
              <span class="ap-rodape-texto">{{ a.nome }}</span>
            }
            <i class="ap-rodape-sep" aria-hidden="true"></i>
          }
          <span class="ap-rodape-numero">{{ dois(numero()) }}<span> / {{ dois(total()) }}</span></span>
        </span>
      </footer>
    }
  `,
})
export class TelaApresentacao {
  readonly tela = input.required<Tela>();
  readonly roteiro = input.required<Roteiro>();
  readonly numero = input(1);
  readonly total = input(1);
  readonly pos = input<PosicaoTela>('agora');
  /** Celular em pé: a curva fica mais estreita. */
  readonly retrato = input(false);
  /** Miniatura (todas as telas, notas do apresentador): sem movimento, já no estado final. */
  readonly estatico = input(false);

  protected readonly curvaAbertura = CURVA_ABERTURA;
  protected readonly posicaoDaFoto = posicaoDaFoto;
  protected readonly faixas = FAIXAS;
  protected readonly pedeNome = logoPedeNome;

  /** Na abertura, um ponto pulsa onde o grupo está na curva: o que vem a seguir. */
  protected readonly pontoAbertura = computed(() => {
    const t = this.tela();
    return t.tipo === 'abertura' ? CURVA_ABERTURA.ponto(posicaoNaCurva(t.indiceGrupo)) : null;
  });

  /** Logo só de símbolo (ou nenhuma): o nome da empresa aparece junto. */
  protected readonly mostrarNomeNoRodape = computed(() => {
    const logo = this.roteiro().empresa.logo;
    return !logo || logoPedeNome(logo);
  });

  /** A paleta da empresa e o destaque que ela garante legível sobre a tinta (a curva, os números de capítulo). */
  protected readonly tema = computed(() => {
    const tema = this.roteiro().empresa.tema;
    return { ...variaveisDoTema(tema), '--ap-destaque': tema?.destaqueSobreTinta ?? null };
  });

  protected faixa(codigo: string | null | undefined) {
    return estiloFaixa(codigo);
  }

  /** As cores das faixas sobre o fundo escuro: um pouco mais claras, para o número saltar. */
  protected corNoEscuro(cor: string): string {
    return `color-mix(in oklab, ${cor} 74%, white)`;
  }

  /** "04": o número das telas e das ações, com dois algarismos. */
  protected dois(n: number): string {
    return String(n).padStart(2, '0');
  }

  /** Quanto maior o grupo, menor cada pessoa (em unidades do palco). */
  protected tamanhoPessoa(total: number): string {
    const u = total <= 12 ? 5.6 : total <= 24 ? 4.4 : total <= 48 ? 3.4 : total <= 96 ? 2.5 : total <= 160 ? 1.9 : 1.5;
    return String(u);
  }

  protected passoPessoas(total: number): string {
    return `${Math.round(Math.min(80, 1600 / Math.max(1, total)))}ms`;
  }

  /** A largura de uma faixa na régua de 0 a 100 (o 100 fecha a última). */
  protected larguraZona(minimo: number, maximo: number): number {
    return (maximo >= 100 ? 100 : maximo + 1) - minimo;
  }
}
