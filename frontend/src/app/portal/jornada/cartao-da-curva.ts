import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import {
  dataDe,
  dataPorExtenso,
  DIAS_PARA_MEDIR_DE_NOVO,
  diasAtras,
  FAIXA_NO_ESCURO,
} from './contas-da-jornada';
import { CurvaEscura } from './curva-escura';
import { DiagnosticoDaJornada } from './dados-da-jornada';

/** Quem vê o diagnóstico: a pessoa e a equipe da plataforma; a empresa vê só o do grupo, somado. */
export function quemVeODiagnostico(empresas: string[]): string {
  const empresa = empresas[0];
  return empresa
    ? `Você e a equipe da plataforma. ${empresa} não vê o seu resultado: vê só o do grupo, somado.`
    : 'Você e a equipe da plataforma.';
}

/** Sua curva da carreira na Minha jornada: onde a pessoa está, a dimensão do foco e quando medir de novo. */
@Component({
  selector: 'app-cartao-da-curva',
  imports: [RouterLink, Icone, CurvaEscura],
  template: `
    @let d = diagnostico();
    <section class="j-cartao curva-cartao" aria-labelledby="curva-titulo">
      <div class="topo">
        <h2 id="curva-titulo" class="j-sobre">Sua curva da carreira</h2>
        <p class="data">{{ data() }}</p>
      </div>
      <div class="corpo">
        <app-curva-escura [indice]="d.pontuacao" [rotulo]="rotulo()" />
        <div>
          <p class="fase">
            Sua fase: <strong [style.color]="faixa().cor">{{ faixa().nome }}</strong>
            <span class="indice"> · índice {{ d.pontuacao }} de 100</span>
          </p>
          @if (foco(); as f) {
            <p class="j-texto">
              Seu foco agora: <strong class="branco">{{ f }}</strong>, a dimensão com o número mais
              baixo no seu diagnóstico.
            </p>
          }
          @if (medirDeNovo()) {
            <p class="j-texto">
              Já faz mais de 3 meses: quando o convite para refazer o diagnóstico chegar, responda e
              veja o quanto você andou.
            </p>
          }
          <a class="j-link" routerLink="/portal-lider/minha-jornada/curva"
            >Ver sua curva <app-icone nome="seta-direita" [tamanho]="18"
          /></a>
        </div>
      </div>
      <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    </section>
  `,
  styleUrls: ['./jornada-base.css'],
  styles: `
    .curva-cartao {
      container-type: inline-size;
    }
    /* Com o cartão largo (a linha inteira no tablet), o texto vai ao lado da curva. */
    @container (min-width: 36rem) {
      .corpo {
        display: grid;
        grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
        align-items: center;
        gap: 28px;
      }
    }
    .topo {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px 12px;
      margin-bottom: 4px;
    }
    .data {
      margin: 0;
      color: var(--pl-texto-3);
      font-size: 13px;
    }
    .fase {
      margin: 6px 0 0;
      font-size: 17px;
    }
    .fase strong {
      font-family: var(--pl-fonte-titulo);
      font-size: 22px;
    }
    .indice {
      color: var(--pl-texto-2);
      font-size: 15px;
    }
    .branco {
      color: #fff;
    }
    .j-link {
      margin-top: 4px;
    }
  `,
})
export class CartaoDaCurva {
  readonly diagnostico = input.required<DiagnosticoDaJornada>();
  readonly hoje = input.required<string>();
  readonly empresas = input<string[]>([]);

  protected readonly faixa = computed(
    () =>
      FAIXA_NO_ESCURO[this.diagnostico().faixa] ?? {
        cor: '#fff',
        nome: this.diagnostico().faixaTitulo,
      },
  );
  protected readonly data = computed(
    () => `Diagnóstico de ${dataPorExtenso(dataDe(this.diagnostico().concluidoEm), this.hoje())}`,
  );
  protected readonly foco = computed(() => {
    const dims = this.diagnostico().dimensoes;
    return dims.length ? dims.reduce((a, b) => (b.pontuacao < a.pontuacao ? b : a)).nome : null;
  });
  protected readonly medirDeNovo = computed(
    () => diasAtras(this.diagnostico().concluidoEm, this.hoje()) >= DIAS_PARA_MEDIR_DE_NOVO,
  );
  protected readonly rotulo = computed(
    () =>
      `Curva da carreira: subida, platô e queda. Você está na fase ${this.faixa().nome}, com índice ${this.diagnostico().pontuacao} de 100.`,
  );
  protected readonly quemVe = computed(() => quemVeODiagnostico(this.empresas()));
}
