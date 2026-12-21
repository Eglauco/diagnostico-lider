import { Component, computed, input } from '@angular/core';

import {
  AlternativaNoDetalhe,
  asTentativas,
  AvaliacaoDoModulo,
  duracaoDe,
  ordinal,
  PerguntaNoDetalhe,
  RespostaNaTentativa,
} from './avaliacoes-do-lider';
import { IconeDev } from './icone-dev';

/** O que o líder fez numa pergunta, numa tentativa: acertou, errou, deixou sem resposta ou ela não estava. */
type Marca = 'certa' | 'errada' | 'branco' | 'fora';

const LIDO_DA_MARCA: Record<Marca, string> = {
  certa: 'acertou',
  errada: 'errou',
  branco: 'não respondeu',
  fora: 'a pergunta não estava nesta tentativa',
};
const TEXTO_DA_MARCA: Record<Marca, string> = {
  certa: 'Acertou',
  errada: 'Errou',
  branco: 'Não respondeu',
  fora: 'Não estava',
};

/**
 * Pergunta a pergunta, num módulo da aba Avaliações (só no painel do administrador: o líder vê só a
 * nota). Cada pergunta mostra o que o líder fez em cada tentativa (acertou, errou, deixou em
 * branco) e, ao tocar, as alternativas como ele viu, com a certa e as que marcou, o tempo até responder
 * e a explicação.
 */
@Component({
  selector: 'app-perguntas-do-modulo',
  imports: [IconeDev],
  styleUrl: './perguntas-do-modulo.css',
  template: `
    @let m = modulo();
    <ol class="perguntas">
      @for (q of m.perguntasNoDetalhe ?? []; track q.id) {
        <li>
          <details class="pergunta">
            <summary>
              <span class="numero" aria-hidden="true">{{ q.numero }}</span>
              <span class="min-w-0">
                <span class="sr-only">Pergunta {{ q.numero }}: </span>
                <span class="enunciado" [class.saiu]="!q.enunciado">{{
                  q.enunciado ?? 'Pergunta que saiu do conteúdo'
                }}</span>
                <span class="marcas">
                  @for (r of q.respostas; track $index) {
                    @let marca = marcaDe(r);
                    <span class="marca" [attr.data-marca]="marca">
                      @if (varias()) {
                        <span class="marca-tentativa">{{
                          ordinal(m.tentativas[$index].numero)
                        }}</span>
                      }
                      <span class="marca-icone" aria-hidden="true">
                        @if (marca === 'certa') {
                          <app-icone-dev nome="check" [tamanho]="12" [traco]="3" />
                        } @else if (marca === 'errada') {
                          <app-icone-dev nome="fechar" [tamanho]="12" [traco]="3" />
                        }
                      </span>
                      @if (varias()) {
                        <span class="sr-only">tentativa: {{ lido[marca] }}</span>
                      } @else {
                        <span class="marca-texto"
                          >{{ texto[marca]
                          }}{{ r?.respondeu ? ' · ' + duracao(r!.segundos) : '' }}</span
                        >
                      }
                    </span>
                  }
                </span>
              </span>
            </summary>
            <div class="detalhe">
              @if (q.enunciado) {
                <ul class="alternativas" aria-label="Alternativas">
                  @for (a of q.alternativas; track a.letra) {
                    <li
                      class="alternativa"
                      [attr.data-tom]="a.certa ? 'certa' : a.marcadaEm.length ? 'errada' : null"
                    >
                      <span class="letra" aria-hidden="true">{{ a.letra }}</span>
                      <span class="min-w-0">
                        <span class="sr-only">{{ a.letra }}: </span>
                        {{ a.texto }}
                        @if (a.certa || a.marcadaEm.length) {
                          <span class="alternativa-info">{{ infoDa(a) }}</span>
                        }
                      </span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="nota">
                  Esta pergunta saiu do conteúdo antes de o servidor guardar o texto junto com a
                  resposta: ficou só a correção.
                </p>
              }
              @for (r of mudaram(q); track r.tentativa) {
                <p class="nota">
                  {{ varias() ? 'Na ' + ordinal(r.tentativa) + ', marcou' : 'Marcou' }} uma
                  alternativa que mudou depois: “{{ r.texto }}”.
                </p>
              }
              @if (varias()) {
                <p class="nota">{{ tempos(q) }}</p>
              }
              @if (q.explicacao) {
                <p class="nota"><strong>Explicação:</strong> {{ q.explicacao }}</p>
              }
            </div>
          </details>
        </li>
      }
    </ol>
  `,
})
export class PerguntasDoModulo {
  readonly modulo = input.required<AvaliacaoDoModulo>();

  protected readonly ordinal = ordinal;
  protected readonly duracao = duracaoDe;
  protected readonly lido = LIDO_DA_MARCA;
  protected readonly texto = TEXTO_DA_MARCA;

  /** Mais de uma tentativa: cada marca leva o número dela, e o tempo de cada uma vai para o detalhe. */
  protected readonly varias = computed(() => this.modulo().tentativas.length > 1);

  protected marcaDe(r: RespostaNaTentativa | null): Marca {
    if (!r) return 'fora';
    if (!r.respondeu) return 'branco';
    return r.acertou ? 'certa' : 'errada';
  }

  /** "Certa · marcou na 1ª e na 2ª", "Marcou na 3ª", "Certa" (numa tentativa só: "Certa · marcou esta"). */
  protected infoDa(a: AlternativaNoDetalhe): string {
    const marcou = !a.marcadaEm.length
      ? ''
      : this.varias()
        ? `marcou ${asTentativas(a.marcadaEm, 'na')}`
        : 'marcou esta';
    if (a.certa) return marcou ? `Certa · ${marcou}` : 'Certa';
    return marcou.charAt(0).toLocaleUpperCase('pt-BR') + marcou.slice(1);
  }

  /** As tentativas em que marcou uma alternativa que não está mais na lista da pergunta. */
  protected mudaram(q: PerguntaNoDetalhe): RespostaNaTentativa[] {
    return q.respostas.filter((r): r is RespostaNaTentativa => !!r?.foraDaLista);
  }

  /** "Tempo até responder: 1ª, 18 s · 2ª, não respondeu · 3ª, 9 s". */
  protected tempos(q: PerguntaNoDetalhe): string {
    const partes = q.respostas.flatMap((r) =>
      r
        ? [`${ordinal(r.tentativa)}, ${r.respondeu ? duracaoDe(r.segundos) : 'não respondeu'}`]
        : [],
    );
    return `Tempo até responder: ${partes.join(' · ')}.`;
  }
}
