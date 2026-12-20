import { Component, computed, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import {
  AlternativaNoDetalhe,
  asTentativas,
  AVISO_DO_GABARITO,
  AvaliacaoDoModulo,
  AvaliacoesDoLider,
  comoLerAsAvaliacoes,
  duracaoDe,
  nomeDoArquivoDasAvaliacoes,
  ordinal,
  PerguntaNoDetalhe,
  quandoFoi,
  RespostaNaTentativa,
  rotuloDaSituacao,
  SITUACOES_DA_AVALIACAO,
  textoDaNota,
  TipoDoPonto,
} from './avaliacoes-do-lider';
import { dataCurta } from './historico-do-lider';
import { Impresso } from './impressao-do-relatorio';
import { emBrasilia } from './relatorio-do-lider';
import cssDasAvaliacoes from './avaliacoes-impresso.css' with { loader: 'text' };
import cssDaBase from './impresso-base.css' with { loader: 'text' };
import cssDasRespostas from './respostas-impresso.css' with { loader: 'text' };

/** As avaliações dos módulos de um líder, para imprimir ou virar PDF. */
export function impressoDasAvaliacoes(a: AvaliacoesDoLider, agora: Date): Impresso {
  return {
    componente: AvaliacoesImpresso,
    entradas: { avaliacoes: a, geradoEm: emBrasilia(agora) },
    css: cssDaBase + cssDasAvaliacoes + cssDasRespostas,
    titulo: `Avaliações - ${a.lider.nome} - ${a.hoje}`,
    rodape: `Avaliações dos módulos de ${a.lider.nome} · ${a.empresa}`,
    arquivo: nomeDoArquivoDasAvaliacoes(a, 'pdf'),
  };
}

interface Numero {
  rotulo: string;
  valor: string;
  detalhe: string;
  baixo?: boolean;
}

/**
 * As avaliações dos módulos de um líder em A4: quem é, a frase e os números, os pontos de atenção (com a
 * ideia para a conversa), cada módulo com a 1ª nota, a melhor e a última, e todas as tentativas, da mais
 * recente para a mais antiga. No fim, o "Pergunta a pergunta" de cada módulo, com o gabarito (só o painel
 * do administrador vê as respostas). Só existe na impressão (ver ImpressaoDoRelatorio).
 */
@Component({
  selector: 'app-avaliacoes-impresso',
  host: { class: 'relatorio-impresso' },
  styleUrls: ['./impresso-base.css', './avaliacoes-impresso.css', './respostas-impresso.css'],
  template: `
    @let a = avaliacoes();
    @let n = a.numeros;
    <header class="topo">
      <p>{{ a.empresa }} · Portal do Líder</p>
      <p>Avaliações dos módulos com as respostas · {{ gerado() }}</p>
    </header>

    <section class="quem">
      <h1 class="nome">{{ a.lider.nome }}</h1>
      <p class="cargo">{{ a.lider.cargo ?? 'Sem cargo informado' }} · {{ a.lider.email }}</p>
      <ul class="selos">
        <li class="selo selo-neutro">
          {{ plural(n.feitas, 'avaliação feita', 'avaliações feitas') }}
        </li>
        @if (n.pendentes) {
          <li class="selo" data-tom="atencao">
            <span class="ponto"></span
            >{{ plural(n.pendentes, 'módulo assistido sem fazer', 'módulos assistidos sem fazer') }}
          </li>
        }
        @if (a.totalDePontos) {
          <li class="selo" data-tom="alerta">
            <span class="ponto"></span
            >{{ plural(a.totalDePontos, 'ponto de atenção', 'pontos de atenção') }}
          </li>
        } @else if (n.feitas) {
          <li class="selo" data-tom="bom"><span class="ponto"></span>Nenhum ponto de atenção</li>
        }
      </ul>
    </section>

    <p class="frase">{{ a.frase }}</p>

    @if (n.feitas) {
      <dl class="numeros">
        @for (x of numeros(); track x.rotulo) {
          <div class="numero">
            <dt>{{ x.rotulo }}</dt>
            <dd class="valor" [class.baixo]="x.baixo">{{ x.valor }}</dd>
            <dd class="detalhe">{{ x.detalhe }}</dd>
          </div>
        }
      </dl>
    }

    @if (a.grupos.length) {
      <section class="bloco">
        <h2 class="titulo">
          Pontos de atenção <span class="conta">{{ numero(a.totalDePontos) }}</span>
        </h2>
        <p class="sub">
          Convites para conversar, o que está em aberto primeiro. Nota de avaliação mede o que ficou
          do conteúdo, não a competência da pessoa.
        </p>
        @for (g of a.grupos; track g.tipo) {
          <div class="tipo-de-ponto" [attr.data-tom]="tomDoPonto[g.tipo]">
            <p class="tipo-titulo">
              {{ g.titulo }}
              <span class="tipo-conta">· {{ plural(g.pontos.length, 'módulo', 'módulos') }}</span>
            </p>
            <p class="conversa"><strong>Para a conversa:</strong> {{ g.conversa }}</p>
            <ul class="modulos-do-ponto">
              @for (p of g.pontos; track p.chave) {
                <li>
                  <p class="ponto-onde">{{ p.onde }}</p>
                  <p class="ponto-texto">{{ p.texto }}</p>
                </li>
              }
            </ul>
          </div>
        }
      </section>
    }

    <section class="bloco">
      <h2 class="titulo">
        Módulo a módulo <span class="conta">{{ numero(modulos()) }}</span>
      </h2>
      @if (a.conteudos.length) {
        <p class="sub">
          A 1ª tentativa mostra o que {{ a.lider.primeiroNome }} sabia ao terminar as aulas; a
          melhor diz se passou. Passa com 7,0 ou mais.
        </p>
        <table class="tabela">
          <thead>
            <tr>
              <th>Módulo</th>
              <th class="num">1ª</th>
              <th class="num">Melhor</th>
              <th class="num">Última</th>
              <th class="num">Tentativas</th>
              <th>Situação</th>
              <th class="num">Última em</th>
            </tr>
          </thead>
          @for (c of a.conteudos; track c.id) {
            <tbody>
              <tr class="grupo">
                <th colspan="7">
                  {{ c.nome }}
                  <span
                    >{{ c.categoria ? c.categoria + ' · ' : '' }}{{ numero(c.aprovados) }} de
                    {{ numero(c.comAvaliacao) }}
                    {{ c.comAvaliacao === 1 ? 'aprovada' : 'aprovadas' }}</span
                  >
                </th>
              </tr>
              @for (m of c.modulos; track m.chave) {
                @let s = situacoes[m.situacao];
                <tr>
                  <td>
                    <strong>{{ m.rotulo }}</strong>
                    @if (m.nomeDoModulo) {
                      <span class="linha2">{{ m.nomeDoModulo }}</span>
                    }
                  </td>
                  <td class="num">
                    @if (m.primeira; as p) {
                      <span class="nota" [class.baixa]="!p.passou">{{ nota(p.nota) }}</span>
                    } @else {
                      —
                    }
                  </td>
                  <td class="num">
                    @if (m.melhor; as x) {
                      <span class="nota" [class.baixa]="!x.passou">{{ nota(x.nota) }}</span>
                    } @else {
                      —
                    }
                  </td>
                  <td class="num">
                    @if (m.ultima; as x) {
                      <span class="nota" [class.baixa]="!x.passou">{{ nota(x.nota) }}</span>
                    } @else {
                      —
                    }
                  </td>
                  <td class="num">{{ m.tentativas.length ? numero(m.tentativas.length) : '—' }}</td>
                  <td>
                    <span class="situacao" [attr.data-tom]="s.tom"
                      ><span class="ponto"></span>{{ rotulo(m) }}</span
                    >
                  </td>
                  <td class="num">{{ m.ultima ? quando(m.ultima.em) : '—' }}</td>
                </tr>
              }
            </tbody>
          }
        </table>
      } @else {
        <p class="sub">
          Quando {{ a.lider.primeiroNome }} fizer a avaliação de um módulo, a nota aparece aqui, com
          cada tentativa.
        </p>
      }
    </section>

    @if (a.historico.length) {
      <section class="bloco">
        <h2 class="titulo">
          Todas as tentativas <span class="conta">{{ numero(a.historico.length) }}</span>
        </h2>
        <p class="sub">
          Da mais recente para a mais antiga, no horário de Brasília. O tempo vai do começo ao fim
          da tentativa.
        </p>
        <table class="tabela">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Conteúdo e módulo</th>
              <th class="num">Tentativa</th>
              <th class="num">Acertos</th>
              <th class="num">Nota</th>
              <th class="num">Tempo</th>
              <th>Aparelho</th>
            </tr>
          </thead>
          <tbody>
            @for (h of a.historico; track h.avaliacao.chave + ':' + h.tentativa.numero) {
              <tr>
                <td class="quando">{{ quando(h.tentativa.em) }}</td>
                <td>
                  <strong>{{ h.avaliacao.nomeDoConteudo }}</strong>
                  <span class="linha2"
                    >{{ h.avaliacao.rotulo
                    }}{{ h.avaliacao.nomeDoModulo ? ' · ' + h.avaliacao.nomeDoModulo : '' }}</span
                  >
                </td>
                <td class="num">{{ ordinal(h.tentativa.numero) }}</td>
                <td class="num">
                  {{ numero(h.tentativa.acertos) }} de {{ numero(h.tentativa.total) }}
                </td>
                <td class="num">
                  <span class="nota" [class.baixa]="!h.tentativa.passou">{{
                    nota(h.tentativa.nota)
                  }}</span>
                </td>
                <td class="num">{{ duracao(h.tentativa.duracao) }}</td>
                <td>{{ h.tentativa.celular ? 'Celular' : 'Computador' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }

    <!-- Só no painel do administrador: cada pergunta, a certa e o que marcou em cada tentativa. -->
    @if (comRespostas().length) {
      <section class="bloco secao-respostas">
        <h2 class="titulo">
          Pergunta a pergunta <span class="conta">{{ numero(comRespostas().length) }}</span>
        </h2>
        <p class="sub">
          Cada pergunta como {{ a.lider.primeiroNome }} viu, a alternativa certa e a que marcou em
          cada tentativa (a letra, com o tempo até responder). As alternativas que ninguém marcou
          ficam no painel.
        </p>
        <p class="aviso-gabarito">{{ aviso }}</p>
        @for (m of comRespostas(); track m.chave) {
          <div class="modulo-respostas">
            <p class="modulo-respostas-titulo">
              {{ m.nomeDoConteudo }} · {{ m.rotulo
              }}{{ m.nomeDoModulo ? ' · ' + m.nomeDoModulo : '' }}
              <span>{{ notasDas(m) }}</span>
            </p>
            <table class="tabela respostas">
              <thead>
                <tr>
                  <th class="num">#</th>
                  <th>Pergunta e respostas</th>
                  @for (t of m.tentativas; track t.numero) {
                    <th class="tentativa">{{ ordinal(t.numero) }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (q of m.perguntasNoDetalhe ?? []; track q.id) {
                  <tr>
                    <td class="num">{{ q.numero }}</td>
                    <td>
                      <p class="enunciado" [class.saiu]="!q.enunciado">
                        {{ q.enunciado ?? 'Pergunta que saiu do conteúdo: ficou só a correção.' }}
                      </p>
                      @for (x of emDestaque(q); track x.letra) {
                        <p class="alternativa" [attr.data-tom]="x.certa ? 'certa' : 'errada'">
                          <span class="letra">{{ x.letra }}</span>
                          <span
                            >{{ x.texto }} <span class="info">· {{ infoDa(x, m) }}</span></span
                          >
                        </p>
                      }
                      @for (r of mudaram(q); track r.tentativa) {
                        <p class="alternativa" data-tom="errada">
                          <span class="letra">{{ r.letra }}</span>
                          <span
                            >{{ r.texto }}
                            <span class="info"
                              >· marcou
                              {{
                                m.tentativas.length > 1 ? 'na ' + ordinal(r.tentativa) : 'esta'
                              }}
                              (mudou depois)</span
                            ></span
                          >
                        </p>
                      }
                    </td>
                    @for (r of q.respostas; track $index) {
                      <td class="tentativa">
                        @if (r) {
                          <span class="marca" [attr.data-marca]="marcaDe(r)"
                            ><span class="icone"></span>{{ r.letra ?? '' }}</span
                          >
                          <span class="segundos">{{
                            r.respondeu ? duracao(r.segundos) : 'em branco'
                          }}</span>
                        } @else {
                          <span class="segundos">não estava</span>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>
    }

    <footer class="como-ler">
      <h2>Como ler</h2>
      <ul>
        @for (x of comoLer; track x) {
          <li>{{ x }}</li>
        }
      </ul>
    </footer>
  `,
})
export class AvaliacoesImpresso {
  readonly avaliacoes = input.required<AvaliacoesDoLider>();
  /** Quando saiu, no horário de Brasília (AAAA-MM-DDTHH:mm). */
  readonly geradoEm = input.required<string>();

  protected readonly situacoes = SITUACOES_DA_AVALIACAO;
  protected readonly comoLer = comoLerAsAvaliacoes();
  protected readonly aviso = AVISO_DO_GABARITO;
  protected readonly numero = numero;
  protected readonly nota = textoDaNota;
  protected readonly quando = quandoFoi;
  protected readonly duracao = duracaoDe;
  protected readonly ordinal = ordinal;
  protected readonly rotulo = (m: AvaliacaoDoModulo) => rotuloDaSituacao(m);
  protected readonly tomDoPonto: Record<TipoDoPonto, 'alerta' | 'atencao' | 'neutro'> = {
    abaixo: 'alerta',
    tentativas: 'atencao',
    'sem-avaliacao': 'neutro',
    custou: 'atencao',
    rapida: 'atencao',
  };

  /** "07/12/2026 às 14:32". */
  protected readonly gerado = computed(() => {
    const g = this.geradoEm();
    return `${dataCurta(g.slice(0, 10))} às ${g.slice(11, 16)}`;
  });

  protected readonly modulos = computed(() =>
    this.avaliacoes().conteudos.reduce((t, c) => t + c.modulos.length, 0),
  );

  protected readonly numeros = computed((): Numero[] => {
    const n = this.avaliacoes().numeros;
    const tempo = n.tempoMedio === null ? '' : `${duracaoDe(n.tempoMedio)} cada, em média`;
    const aparelho =
      n.noCelular === n.tentativas
        ? 'todas no celular'
        : n.noCelular
          ? `${numero(n.noCelular)} no celular`
          : 'todas no computador';
    return [
      {
        rotulo: 'Média na 1ª tentativa',
        valor: textoDaNota(n.mediaDaPrimeira),
        detalhe: `na melhor, ${textoDaNota(n.mediaDaMelhor)}`,
        baixo: (n.mediaDaPrimeira ?? 10) < 7,
      },
      {
        rotulo: 'Passou de primeira',
        valor: `${numero(n.dePrimeira)} de ${numero(n.feitas)}`,
        detalhe: `${Math.round((n.dePrimeira / n.feitas) * 100)}% das avaliações feitas`,
      },
      {
        rotulo: 'Avaliações feitas',
        valor: numero(n.feitas),
        detalhe:
          [
            n.depois ? `${this.plural(n.depois, 'passou', 'passaram')} depois de refazer` : '',
            n.abaixo ? `${numero(n.abaixo)} abaixo de 7,0` : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'todas aprovadas',
      },
      {
        rotulo: 'Tentativas',
        valor: numero(n.tentativas),
        detalhe: [tempo, aparelho].filter(Boolean).join(' · '),
      },
    ];
  });

  /** Os módulos com as respostas, na ordem do "Módulo a módulo". */
  protected readonly comRespostas = computed(() =>
    this.avaliacoes().conteudos.flatMap((c) =>
      c.modulos.filter((m) => m.perguntasNoDetalhe?.length),
    ),
  );

  protected plural(n: number, um: string, varios: string): string {
    return `${numero(n)} ${n === 1 ? um : varios}`;
  }

  /** "1ª 5,0 · 2ª 8,3" (numa tentativa só, "Nota 7,5"). */
  protected notasDas(m: AvaliacaoDoModulo): string {
    if (m.tentativas.length === 1) return `Nota ${textoDaNota(m.tentativas[0].nota)}`;
    return m.tentativas.map((t) => `${ordinal(t.numero)} ${textoDaNota(t.nota)}`).join(' · ');
  }

  /** A certa e as que marcou e errou, na ordem do portal (as que ninguém marcou ficam de fora no papel). */
  protected emDestaque(q: PerguntaNoDetalhe): AlternativaNoDetalhe[] {
    return q.alternativas.filter((x) => x.certa || x.marcadaEm.length);
  }

  /** "certa, marcou na 1ª e na 2ª", "marcou na 3ª", "certa" (numa tentativa só: "certa, marcou esta"). */
  protected infoDa(x: AlternativaNoDetalhe, m: AvaliacaoDoModulo): string {
    const marcou = !x.marcadaEm.length
      ? ''
      : m.tentativas.length > 1
        ? `marcou ${asTentativas(x.marcadaEm, 'na')}`
        : 'marcou esta';
    if (x.certa) return marcou ? `certa, ${marcou}` : 'certa';
    return marcou;
  }

  protected mudaram(q: PerguntaNoDetalhe): RespostaNaTentativa[] {
    return q.respostas.filter((r): r is RespostaNaTentativa => !!r?.foraDaLista);
  }

  protected marcaDe(r: RespostaNaTentativa): 'certa' | 'errada' | 'branco' {
    if (!r.respondeu) return 'branco';
    return r.acertou ? 'certa' : 'errada';
  }
}
