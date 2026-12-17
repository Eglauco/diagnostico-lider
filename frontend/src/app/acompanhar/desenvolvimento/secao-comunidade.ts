import { Component, computed, inject, resource } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { ComunidadeDaEmpresa, DadosDaAba } from './dados-da-aba';
import { IconeDev } from './icone-dev';
import { plural } from './ranking-e-store';

const A_EMPRESA_VE = [
  'Quantos líderes entraram na comunidade e quantos participam no mês',
  'Quantas conversas saíram no mês e quantas falam de um conteúdo',
  'Quantas perguntas ao mentor saíram no mês e quantas já têm resposta',
  'Os conteúdos mais conversados',
];

const NUNCA_VE = [
  'O que os líderes escrevem',
  'Quem participa',
  'Quem escreveu ou reagiu a um post',
  'As perguntas ao mentor',
  'As denúncias',
];

/** Um número da comunidade: null quer dizer menos de 5 (nunca zero, para ninguém ser reconhecido). */
function valor(n: number | null): string {
  return n === null ? 'menos de 5' : numero(n);
}

/** "33%": a parte de um no outro (vazio quando falta um dos dois). */
function parte(de: number | null, total: number | null): string {
  return de === null || !total ? '' : `${Math.round((de / total) * 100)}%`;
}

/**
 * Comunidade: como os líderes da empresa usam a comunidade deles no mês corrente, do dia 1º até agora (GET
 * …/desenvolvimento/comunidade, do gestor ou do painel do administrador). A empresa vê só números de grupos com 5
 * pessoas ou mais ("menos de 5" no lugar dos outros, nunca zero), nunca os textos, quem participa, as perguntas ao
 * mentor ou as denúncias. O período e o cargo da aba não valem aqui (os números são do mês).
 */
@Component({
  selector: 'app-secao-comunidade',
  imports: [IconeDev],
  host: { class: 'block' },
  styleUrl: './ranking.css',
  styles: `
    .valor .de {
      color: var(--color-abeto-2);
      font-family: var(--font-sans);
      font-size: 15px;
      font-weight: 600;
    }
    /* "menos de 5": em texto, menor e mais apagado que um número, para não parecer uma contagem. */
    .numero .valor.menos {
      padding-top: 6px;
      color: var(--color-abeto-2);
      font-family: var(--font-sans);
      font-size: 17px;
      font-weight: 600;
      line-height: 1.3;
    }
    .aviso {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 14px 16px;
      border-radius: 20px;
      background: var(--color-nevoa);
      font-size: 14.5px;
      line-height: 1.4;
    }
    .aviso .icone {
      display: grid;
      width: 28px;
      height: 28px;
      flex: none;
      place-items: center;
      border-radius: 50%;
      background: #fff;
      color: var(--color-abeto);
    }
    .lista {
      display: grid;
      gap: 8px;
      margin-top: 10px;
    }
    .lista li {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      font-size: 14.5px;
      line-height: 1.4;
    }
    .lista .icone {
      display: grid;
      width: 24px;
      height: 24px;
      flex: none;
      place-items: center;
      border-radius: 50%;
    }
    .lista.ve .icone {
      background: var(--color-ascensao-suave);
      color: #17714a;
    }
    .lista.nunca .icone {
      background: var(--color-nevoa);
      color: var(--color-abeto);
    }
    .subtitulo {
      color: var(--color-abeto-2);
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
  `,
  template: `
    <div class="min-w-0">
      <h2 class="display text-[26px] leading-[1.08] font-bold lg:text-[30px]">{{ titulo() }}</h2>
      <p class="texto-apoio mt-1">
        Como os líderes da {{ empresa() }} usam a comunidade deles neste mês, do dia 1º até hoje.
        {{ dados.doPainel() ? 'A empresa vê' : 'Você vê' }} só números de grupos com 5 pessoas ou
        mais: o que se conversa lá fica entre os líderes.
      </p>
    </div>

    @if (leitura.error()) {
      <div class="cartao mt-5 px-5 py-10 text-center" role="alert">
        <p class="text-[16px] font-semibold">Não deu para carregar os números da comunidade.</p>
        <p class="mt-1 text-[14.5px] text-abeto-2">Confira a sua conexão e tente de novo.</p>
        <button type="button" class="botao-texto mt-2" (click)="leitura.reload()">
          Tentar de novo
        </button>
      </div>
    } @else if (comunidade(); as c) {
      @if (c.lideres === null) {
        <p class="aviso mt-5">
          <span class="icone" aria-hidden="true"
            ><app-icone-dev nome="cadeado" [tamanho]="15" [traco]="2.2"
          /></span>
          <span>
            Menos de 5 líderes da {{ empresa() }} entraram na comunidade até agora. Os números
            aparecem quando cada grupo tiver 5 pessoas ou mais, para ninguém ser reconhecido.
          </span>
        </p>
      }

      <dl class="mt-5 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <div class="numero">
          <dt>Líderes ativos no mês</dt>
          <dd class="valor" [class.menos]="c.ativos === null">
            {{ valor(c.ativos) }}
            @if (c.ativos !== null && c.lideres !== null) {
              <span class="de">de {{ numero(c.lideres) }}</span>
            }
          </dd>
          <dd class="detalhe">{{ detalheDosAtivos() }}</dd>
        </div>
        <div class="numero">
          <dt>Conversas no mês</dt>
          <dd class="valor" [class.menos]="c.conversas === null">{{ valor(c.conversas) }}</dd>
          <dd class="detalhe">posts dos líderes no mural</dd>
        </div>
        <div class="numero">
          <dt>Conversas sobre conteúdos</dt>
          <dd class="valor" [class.menos]="c.sobreConteudos === null">
            {{ valor(c.sobreConteudos) }}
          </dd>
          <dd class="detalhe">ligadas a um conteúdo da plataforma</dd>
        </div>
        <div class="numero">
          <dt>Perguntas ao mentor no mês</dt>
          <dd class="valor" [class.menos]="c.perguntas === null">{{ valor(c.perguntas) }}</dd>
          <dd class="detalhe">
            {{ c.perguntas === null ? 'feitas nas aulas' : valor(c.respondidas) + ' respondidas' }}
          </dd>
        </div>
      </dl>

      <div
        class="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6"
      >
        <section class="cartao p-5 lg:p-6" aria-labelledby="comunidade-conteudos">
          <h3 id="comunidade-conteudos" class="titulo-bloco">Conteúdos mais conversados</h3>
          <p class="texto-apoio mt-1">
            As conversas do mês ligadas a cada conteúdo da plataforma. Só entram os que tiveram 5
            conversas ou mais, sem trechos do que foi escrito.
          </p>
          @if (conteudos().length) {
            <ol class="mt-4 space-y-3.5">
              @for (t of conteudos(); track $index) {
                <li>
                  <div class="flex items-baseline justify-between gap-3 text-[14.5px]">
                    <span class="min-w-0 font-semibold break-words">{{ t.nome }}</span>
                    <strong class="shrink-0 tabular-nums">{{
                      plural(t.conversas, 'conversa', 'conversas')
                    }}</strong>
                  </div>
                  <div class="trilho mt-1.5" aria-hidden="true">
                    <span [style.width.%]="t.largura"></span>
                  </div>
                </li>
              }
            </ol>
          } @else {
            <p
              class="mt-4 rounded-[16px] bg-nevoa-2 px-4 py-6 text-center text-[14.5px] text-abeto-2"
            >
              Nenhum conteúdo chegou a 5 conversas neste mês ainda.
            </p>
          }
        </section>

        <section class="cartao p-5 lg:p-6" aria-labelledby="comunidade-privacidade">
          <h3 id="comunidade-privacidade" class="titulo-bloco">
            {{ dados.doPainel() ? 'O que a empresa vê' : 'O que sua empresa vê' }}
          </h3>
          <h4 class="subtitulo mt-4">Só números, de grupos com 5 pessoas ou mais</h4>
          <ul class="lista ve">
            @for (item of ve; track item) {
              <li>
                <span class="icone" aria-hidden="true"
                  ><app-icone-dev nome="check" [tamanho]="15" [traco]="2.6"
                /></span>
                {{ item }}
              </li>
            }
          </ul>
          <h4 class="subtitulo mt-5">Nunca</h4>
          <ul class="lista nunca">
            @for (item of nunca; track item) {
              <li>
                <span class="icone" aria-hidden="true"
                  ><app-icone-dev nome="cadeado" [tamanho]="14" [traco]="2.2"
                /></span>
                {{ item }}
              </li>
            }
          </ul>
        </section>
      </div>
    } @else {
      <div class="mt-5 space-y-4" aria-busy="true" aria-label="Carregando os números da comunidade">
        <div class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          @for (x of [1, 2, 3, 4]; track x) {
            <div class="esqueleto h-[112px]"></div>
          }
        </div>
        <div
          class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6"
        >
          <div class="esqueleto h-[300px]"></div>
          <div class="esqueleto h-[300px]"></div>
        </div>
      </div>
    }
  `,
})
export class SecaoComunidade {
  protected readonly dados = inject(DadosDaAba);

  protected readonly numero = numero;
  protected readonly plural = plural;
  protected readonly valor = valor;
  protected readonly ve = A_EMPRESA_VE;
  protected readonly nunca = NUNCA_VE;

  protected readonly leitura = resource({
    params: () => ({ base: this.dados.baseDaEmpresa() }),
    loader: () => this.dados.comunidadeDaEmpresa(),
  });
  protected readonly comunidade = computed<ComunidadeDaEmpresa | null>(() =>
    this.leitura.hasValue() ? this.leitura.value() : null,
  );

  protected readonly empresa = computed(() => this.dados.painel().empresa.nome);
  /** "Comunidade em dezembro de 2026" (só "Comunidade" enquanto os números chegam). */
  protected readonly titulo = computed(() => {
    const mes = this.comunidade()?.mes;
    return mes ? `Comunidade em ${mes}` : 'Comunidade';
  });

  /** "33% dos líderes na comunidade"; sem os ativos, de quantos; sem os dois, o que conta como ativo. */
  protected readonly detalheDosAtivos = computed(() => {
    const c = this.comunidade();
    if (!c) return '';
    if (c.lideres === null) return 'escreveram, responderam ou reagiram';
    if (c.ativos === null) return `dos ${numero(c.lideres)} líderes na comunidade`;
    return `${parte(c.ativos, c.lideres)} dos líderes na comunidade`;
  });

  /** Os conteúdos com a barra em relação ao mais conversado. */
  protected readonly conteudos = computed(() => {
    const lista = this.comunidade()?.conteudos ?? [];
    const maior = Math.max(1, ...lista.map((x) => x.conversas));
    return lista.map((t) => ({ ...t, largura: (t.conversas / maior) * 100 }));
  });
}
