import { Component, computed, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { AVISO_DO_GABARITO, duracaoDe, textoDaNota } from './avaliacoes-do-lider';
import {
  comoLerOConteudo,
  ESTADOS_NO_CONTEUDO,
  naAula,
  textoDasCurtidas,
} from './conteudo-na-equipe';
import type { RelatorioDoConteudo } from './relatorio-do-conteudo';
import { haQuanto, horas, porcentagem } from './situacoes';

const TOM_DO_ESTADO = {
  concluiu: 'bom',
  andamento: 'neutro',
  parou: 'alerta',
  naoComecou: 'atencao',
  semAcesso: 'neutro',
} as const;

/**
 * O relatório de um conteúdo na equipe em A4: o conteúdo, a frase e os números, aula a aula (até onde
 * chegam, quem parou e em que ponto), cada líder, as avaliações dos módulos (no painel do administrador,
 * também pergunta a pergunta, com o gabarito) e as semanas. Só existe na impressão e no PDF (ver
 * ImpressaoDoRelatorio).
 */
@Component({
  selector: 'app-conteudo-impresso',
  host: { class: 'relatorio-impresso' },
  styleUrls: ['./impresso-base.css', './avaliacoes-impresso.css', './conteudo-impresso.css'],
  template: `
    @let r = relatorio();
    <header class="topo">
      <p>{{ r.empresa }} · Portal do Líder</p>
      <p>Relatório do conteúdo · {{ gerado() }}</p>
    </header>

    <section class="quem">
      <p class="categoria">{{ r.conteudo.categoria }}</p>
      <h1 class="nome">{{ r.conteudo.nome }}</h1>
      <p class="cargo">{{ r.conteudo.sobre }}{{ r.cargo ? ' · só ' + r.cargo : '' }}</p>
      <ul class="selos">
        <li class="selo selo-neutro">{{ plural(r.comecaram, 'começou', 'começaram') }}</li>
        @if (r.contagem.concluiu) {
          <li class="selo" data-tom="bom">
            <span class="ponto"></span>{{ plural(r.contagem.concluiu, 'concluiu', 'concluíram') }}
          </li>
        }
        @if (r.contagem.parou) {
          <li class="selo" data-tom="alerta">
            <span class="ponto"></span>{{ plural(r.contagem.parou, 'parou', 'pararam') }}
          </li>
        }
        @if (r.contagem.naoComecou) {
          <li class="selo" data-tom="atencao">
            <span class="ponto"></span
            >{{ plural(r.contagem.naoComecou, 'não começou', 'não começaram') }}
          </li>
        }
        @if (r.contagem.semAcesso) {
          <li class="selo selo-neutro">
            {{ plural(r.contagem.semAcesso, 'sem acesso ao portal', 'sem acesso ao portal') }}
          </li>
        }
      </ul>
    </section>

    <p class="frase">{{ r.frase }}</p>

    <dl class="numeros numeros-tres">
      @for (x of numeros(); track x.rotulo) {
        <div class="numero">
          <dt>{{ x.rotulo }}</dt>
          <dd class="valor" [class.valor-texto]="x.texto">{{ x.valor }}</dd>
          <dd class="detalhe">{{ x.detalhe }}</dd>
        </div>
      }
    </dl>

    <section class="bloco">
      <div class="cabeca">
        <h2 class="titulo">
          {{ r.conteudo.umVideo ? 'O vídeo' : 'Aula a aula' }}
          <span class="conta">{{ numero(r.aulas.length) }}</span>
        </h2>
        <p class="sub">
          Até onde os que começaram chegaram, quantos estão em cada aula, quem parou nela e o tempo
          assistido.
          @if (r.maiorQueda; as q) {
            A maior queda é {{ naAula(q.rotulo) }}, “{{ q.nome }}”: de {{ numero(q.de) }} para
            {{ numero(q.para) }} líderes.
          }
        </p>
        @if (r.completo && (!r.comTempoPorAula || r.minutosSemAula)) {
          <p class="observacao">
            {{
              r.comTempoPorAula
                ? 'O portal passou a guardar o tempo de cada aula há pouco: ' +
                  horas(r.minutosSemAula) +
                  ' assistidos antes disso contam só no total do conteúdo.'
                : 'O tempo de cada aula aparece a partir de agora: o portal passou a guardar em que aula está cada minuto assistido.'
            }}
          </p>
        }
      </div>
      <table class="tabela">
        <thead>
          <tr>
            <th class="num">#</th>
            <th>Aula</th>
            <th class="num">Duração</th>
            <th class="num">Chegaram</th>
            <th class="num">Queda</th>
            <th class="num">Nela agora</th>
            <th class="num">Pararam</th>
            <th class="num">Assistido</th>
            <th class="num">Reviram</th>
          </tr>
        </thead>
        <tbody>
          @for (a of r.aulas; track a.posicao) {
            <tr [class.destaque]="a.maiorQueda">
              <td class="num">{{ a.posicao }}</td>
              <td>
                <strong>{{ a.nome }}</strong>
                <span class="linha2">{{ linhaDaAula(a) }}</span>
              </td>
              <td class="num">{{ minutos(a.minutos) }}</td>
              <td class="num">{{ numero(a.chegaram) }}</td>
              <td class="num">{{ a.queda ? '−' + numero(a.queda) : '—' }}</td>
              <td class="num">{{ a.agora ? numero(a.agora) : '—' }}</td>
              <td class="num">{{ a.parados.length ? numero(a.parados.length) : '—' }}</td>
              <td class="num">{{ a.assistidos === null ? '—' : horas(a.assistidos) }}</td>
              <td class="num">{{ a.reviram ? numero(a.reviram) : '—' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </section>

    @if (parados().length) {
      <section class="bloco">
        <div class="cabeca">
          <h2 class="titulo">
            Quem parou <span class="conta">{{ numero(parados().length) }}</span>
          </h2>
          <p class="sub">
            Começaram, não concluíram e não avançam há 14 dias ou mais: o ponto do vídeo em que
            pararam. Um lembrete com o conteúdo costuma bastar.
          </p>
        </div>
        <table class="tabela">
          <thead>
            <tr>
              <th>Líder</th>
              <th>Onde parou</th>
              <th>No vídeo e há quanto tempo</th>
            </tr>
          </thead>
          <tbody>
            @for (x of parados(); track x.nome) {
              <tr>
                <td>
                  <strong>{{ x.nome }}</strong>
                </td>
                <td>{{ x.aula }}</td>
                <td>{{ x.onde }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }

    <section class="bloco">
      <div class="cabeca">
        <h2 class="titulo">
          Cada líder <span class="conta">{{ numero(r.lideres.length) }}</span>
        </h2>
        <p class="sub">
          {{
            naTabela().length
              ? 'Quem precisa de atenção primeiro: os que pararam, os que estão fazendo e os que concluíram.' +
                (foraDaTabela().length ? ' Quem não começou vem só pelo nome, no fim.' : '')
              : 'Ninguém começou este conteúdo ainda.'
          }}
        </p>
      </div>
      @if (naTabela().length) {
        <table class="tabela">
          <thead>
            <tr>
              <th>Líder</th>
              <th>Situação</th>
              <th class="num">Feito</th>
              <th>Onde está</th>
              <th class="num">Tempo</th>
              <th>Avaliou</th>
              <th class="num">Nota</th>
            </tr>
          </thead>
          <tbody>
            @for (l of naTabela(); track l.nome + l.estado) {
              <tr>
                <td>
                  <strong>{{ l.nome }}</strong>
                  <span class="linha2">{{ l.cargo ?? 'Sem cargo' }}</span>
                </td>
                <td>
                  <span class="situacao" [attr.data-tom]="tom[l.estado]"
                    ><span class="ponto"></span>{{ l.situacao }}</span
                  >
                </td>
                <td class="num">{{ porcentagem(l.progresso) }}</td>
                <td>
                  {{ l.onde }}
                  @if (l.indicadoHa !== null) {
                    <span class="linha2">Indicado {{ haQuanto(l.indicadoHa) }}</span>
                  }
                </td>
                <td class="num">{{ l.minutos ? horas(l.minutos) : '—' }}</td>
                <td>{{ l.curtida ?? '—' }}</td>
                <td class="num">
                  @if (l.notaMelhor !== null) {
                    <span class="nota" [class.baixa]="l.notaMelhor < 7">{{
                      nota(l.notaMelhor)
                    }}</span>
                    @if (l.notaPrimeira !== null && l.notaPrimeira !== l.notaMelhor) {
                      <span class="linha2">1ª: {{ nota(l.notaPrimeira) }}</span>
                    }
                  } @else {
                    —
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
      <!-- Quem não começou e quem está sem acesso: só os nomes (uma linha por líder seria uma página de traços). -->
      @for (g of foraDaTabela(); track g.estado) {
        <p class="nomes-fora">
          <span class="situacao" [attr.data-tom]="tom[g.estado]"
            ><span class="ponto"></span>{{ g.titulo }} · {{ numero(g.nomes.length) }}</span
          >
          {{ juntar(g.nomes) }}.
        </p>
      }
    </section>

    @if (r.avaliacoes.length) {
      <section class="bloco">
        <div class="cabeca">
          <h2 class="titulo">
            Avaliações dos módulos <span class="conta">{{ numero(r.avaliacoes.length) }}</span>
          </h2>
          <p class="sub">
            {{
              r.completo
                ? 'A 1ª tentativa mostra o que o líder já sabia ao terminar as aulas; a melhor diz se passou. Passa com 7,0 ou mais.'
                : 'As notas não chegaram a tempo deste relatório. Gere de novo em instantes.'
            }}
          </p>
        </div>
        @if (r.completo) {
          <table class="tabela">
            <thead>
              <tr>
                <th>Módulo</th>
                <th class="num">Fizeram</th>
                <th class="num">Média 1ª</th>
                <th class="num">Média melhor</th>
                <th class="num">De primeira</th>
                <th class="num">Tentativas</th>
              </tr>
            </thead>
            <tbody>
              @for (a of r.avaliacoes; track a.rotulo) {
                <tr>
                  <td>
                    <strong>{{ a.rotulo }}</strong>
                    <span class="linha2">{{ plural(a.perguntas, 'pergunta', 'perguntas') }}</span>
                  </td>
                  <td class="num">{{ numero(a.fizeram) }} de {{ numero(a.viram) }}</td>
                  <td class="num">
                    @if (a.mediaPrimeira !== null) {
                      <span class="nota" [class.baixa]="a.mediaPrimeira < 7">{{
                        nota(a.mediaPrimeira)
                      }}</span>
                    } @else {
                      —
                    }
                  </td>
                  <td class="num">
                    @if (a.mediaMelhor !== null) {
                      <span class="nota" [class.baixa]="a.mediaMelhor < 7">{{
                        nota(a.mediaMelhor)
                      }}</span>
                    } @else {
                      —
                    }
                  </td>
                  <td class="num">
                    {{
                      a.fizeram ? numero(a.passaramDePrimeira) + ' de ' + numero(a.fizeram) : '—'
                    }}
                  </td>
                  <td class="num">
                    {{ a.tentativasPorLider !== null ? nota(a.tentativasPorLider) : '—' }}
                  </td>
                </tr>
                @if (a.abaixo.length || a.faltam.length) {
                  <tr class="nomes-do-modulo">
                    <td colspan="6">
                      @if (a.abaixo.length) {
                        <span class="linha2"
                          ><strong class="ruim">Abaixo de 7,0 na melhor:</strong>
                          {{ juntar(a.abaixo) }}</span
                        >
                      }
                      @if (a.faltam.length) {
                        <span class="linha2"
                          ><strong>Terminaram as aulas e não fizeram:</strong>
                          {{ juntar(a.faltam) }}</span
                        >
                      }
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        }
      </section>

      <!-- Só no painel do administrador: cada pergunta pela 1ª tentativa de cada líder, com o gabarito. -->
      @if (comRespostas().length) {
        <section class="bloco secao-perguntas">
          <h2 class="titulo">Pergunta a pergunta · 1ª tentativa</h2>
          <p class="sub">
            O que cada um marcou na 1ª tentativa (o que já sabia antes de refazer), com a
            alternativa certa.
          </p>
          <p class="aviso-gabarito">{{ aviso }}</p>
          @for (a of comRespostas(); track a.rotulo) {
            <div class="modulo-perguntas">
              <p class="modulo-perguntas-titulo">{{ a.rotulo }}</p>
              <ol class="perguntas">
                @for (q of a.detalhe; track q.numero) {
                  <li class="pergunta">
                    <p class="enunciado">
                      <strong>{{ q.numero }}.</strong> {{ q.enunciado }}
                      <span
                        class="acerto"
                        [class.ruim]="q.responderam && q.acertaram / q.responderam < 0.5"
                      >
                        {{
                          q.responderam
                            ? porcentagem(q.acertaram / q.responderam) +
                              ' acertaram (' +
                              numero(q.acertaram) +
                              ' de ' +
                              numero(q.responderam) +
                              ')'
                            : 'ninguém respondeu'
                        }}
                      </span>
                    </p>
                    <ul class="alternativas">
                      @for (alt of q.alternativas; track alt.letra) {
                        <li [class.certa]="alt.certa">
                          <span
                            >{{ alt.letra }}) {{ alt.texto }}{{ alt.certa ? ' (certa)' : '' }}</span
                          >
                          <span class="vezes">{{
                            alt.vezes === 1 ? '1 marcou' : numero(alt.vezes) + ' marcaram'
                          }}</span>
                        </li>
                      }
                    </ul>
                    @if (q.explicacao) {
                      <p class="explicacao"><strong>Por quê:</strong> {{ q.explicacao }}</p>
                    }
                  </li>
                }
              </ol>
            </div>
          }
        </section>
      }
    }

    <section class="bloco inteiro">
      <h2 class="titulo">Semana a semana</h2>
      <p class="sub">
        O tempo assistido neste conteúdo e quantos começaram e concluíram em cada uma das últimas 12
        semanas.
      </p>
      <table class="tabela tabela-semanas">
        <thead>
          <tr>
            <th>Semana</th>
            <th class="num">Tempo</th>
            <th class="num">Começaram</th>
            <th class="num">Concluíram</th>
          </tr>
        </thead>
        <tbody>
          @for (s of semanas(); track s.nome) {
            <tr>
              <td>{{ s.nome }}</td>
              <td class="num">{{ s.minutos ? horas(s.minutos) : '—' }}</td>
              <td class="num">{{ s.comecos ? numero(s.comecos) : '—' }}</td>
              <td class="num">{{ s.conclusoes ? numero(s.conclusoes) : '—' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </section>

    <section class="como-ler">
      <h2>Como ler</h2>
      <ul>
        @for (n of comoLer(); track $index) {
          <li>{{ n }}</li>
        }
      </ul>
    </section>
  `,
})
export class ConteudoImpresso {
  readonly relatorio = input.required<RelatorioDoConteudo>();

  protected readonly numero = numero;
  protected readonly naAula = naAula;
  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly nota = textoDaNota;
  protected readonly tom = TOM_DO_ESTADO;
  protected readonly aviso = AVISO_DO_GABARITO;

  /** "8 de dez. de 2026, 14:30". */
  protected readonly gerado = computed(() => {
    const [dia, hora] = this.relatorio().geradoEm.split('T');
    const [a, m, d] = dia.split('-').map(Number);
    const data = new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return `gerado em ${data}, ${hora}`;
  });

  protected readonly numeros = computed(() => {
    const r = this.relatorio();
    const c = r.curtidas;
    return [
      {
        rotulo: 'Concluíram',
        valor: `${numero(r.contagem.concluiu)} de ${numero(r.comecaram)}`,
        detalhe:
          r.taxa !== null
            ? `${porcentagem(r.taxa)} dos que começaram${r.taxaDoTime !== null ? ` (nos outros conteúdos, ${porcentagem(r.taxaDoTime)})` : ''}`
            : 'Ninguém começou ainda',
        texto: false,
      },
      {
        rotulo: r.conteudo.umVideo ? 'Pararam no meio' : 'Onde mais param',
        valor: r.ondeParam
          ? r.conteudo.umVideo
            ? numero(r.ondeParam.quantos)
            : r.ondeParam.rotulo
          : '—',
        detalhe: r.ondeParam
          ? r.conteudo.umVideo
            ? 'há 14 dias ou mais'
            : `${this.plural(r.ondeParam.quantos, 'parou', 'pararam')}: ${r.ondeParam.nome}`
          : 'Ninguém parado há 14 dias ou mais',
        texto: !!r.ondeParam && !r.conteudo.umVideo,
      },
      {
        rotulo: 'Gostaram',
        valor: c.parte !== null ? porcentagem(c.parte) : '—',
        detalhe: c.total ? textoDasCurtidas(c) : 'Ninguém avaliou ainda',
        texto: false,
      },
      {
        rotulo: `Tempo assistido · ${r.periodo} dias`,
        valor: horas(r.minutosNoPeriodo),
        detalhe: `${this.plural(r.lideresNoPeriodo, 'líder', 'líderes')}${r.celular !== null ? `, ${porcentagem(r.celular)} no celular` : ''}${r.pico ? `; mais ${r.pico}` : ''}`,
        texto: false,
      },
      {
        rotulo: 'Tempo até concluir',
        valor:
          r.diasParaConcluir !== null
            ? `${numero(r.diasParaConcluir)} ${r.diasParaConcluir === 1 ? 'dia' : 'dias'}`
            : '—',
        detalhe:
          r.diasParaConcluir !== null
            ? 'a mediana, do 1º play à conclusão'
            : 'Aparece com a primeira conclusão',
        texto: false,
      },
      {
        rotulo: 'Indicados pela equipe',
        valor: numero(r.indicacoes.total),
        detalhe: r.indicacoes.total
          ? `${this.plural(r.indicacoes.comecaram, 'começou', 'começaram')} e ${this.plural(r.indicacoes.concluiram, 'concluiu', 'concluíram')}`
          : 'Nenhuma indicação deste conteúdo',
        texto: false,
      },
    ];
  });

  /** Na tabela "Cada líder", só quem começou; quem não começou e quem está sem acesso vêm pelo nome, depois. */
  protected readonly naTabela = computed(() =>
    this.relatorio().lideres.filter((l) => l.estado !== 'naoComecou' && l.estado !== 'semAcesso'),
  );
  protected readonly foraDaTabela = computed(() =>
    (['naoComecou', 'semAcesso'] as const)
      .map((estado) => ({
        estado,
        titulo: ESTADOS_NO_CONTEUDO[estado].plural,
        nomes: this.relatorio()
          .lideres.filter((l) => l.estado === estado)
          .map((l) =>
            l.indicadoHa !== null ? `${l.nome} (indicado ${haQuanto(l.indicadoHa)})` : l.nome,
          ),
      }))
      .filter((g) => g.nomes.length),
  );
  /** Os que pararam, aula a aula (a ordem das aulas). */
  protected readonly parados = computed(() =>
    this.relatorio().aulas.flatMap((a) =>
      a.parados.map((x) => ({
        nome: x.nome,
        aula: this.relatorio().conteudo.umVideo ? 'O vídeo' : `${a.rotulo}: ${a.nome}`,
        onde: x.onde,
      })),
    ),
  );
  protected readonly comRespostas = computed(() =>
    this.relatorio().avaliacoes.filter((a) => a.detalhe?.length),
  );
  /** As semanas da mais recente para a mais antiga. */
  protected readonly semanas = computed(() => [...this.relatorio().semanas].reverse());
  protected readonly comoLer = computed(() => {
    const r = this.relatorio();
    return comoLerOConteudo(r.periodo, r.cargo, {
      umVideo: r.conteudo.umVideo,
      comNotas: r.avaliacoes.length > 0,
    });
  });

  protected plural(n: number, um: string, varios: string): string {
    return `${numero(n)} ${n === 1 ? um : varios}`;
  }

  /** "Módulo 1 · Antes de marcar · Aula 2" (o rótulo já começa pelo módulo: não repete). */
  protected linhaDaAula(a: { rotulo: string; modulo: string | null }): string {
    return a.modulo ? `${a.modulo} · ${a.rotulo.replace(/^Módulo \d+ · /, '')}` : a.rotulo;
  }

  /** "12 min" ou "1 h 5 min". */
  protected minutos(m: number): string {
    return duracaoDe(m * 60);
  }

  /** "a, b e c". */
  protected juntar(nomes: string[]): string {
    return nomes.length > 1
      ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
      : (nomes[0] ?? '');
  }
}
