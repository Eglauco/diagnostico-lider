import { Component, computed, inject, input } from '@angular/core';

import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';
import {
  Constancia,
  dataDiasAtras,
  diaDaSemana,
  diaEMes,
  DiaDaSemanaAtual,
  faltaOuFaltam,
  faltaTempo,
  SemanaAtual,
  tempo,
  tempoPorExtenso,
} from './contas-da-jornada';
import { MetaDialogo } from './meta-dialogo';

/** Os marcos pelo tempo que representam (com espaço que não quebra: "1 ano" não se separa). */
export const NOMES_DOS_MARCOS: Record<number, string> = {
  4: '1\u00a0mês',
  12: '3\u00a0meses',
  26: '6\u00a0meses',
  52: '1\u00a0ano',
  104: '2\u00a0anos',
};

/** O que cada marco quer dizer (sem comparar com ninguém). */
const FRASES_DOS_MARCOS: Record<number, string> = {
  4: 'Um mês inteiro cuidando do seu desenvolvimento.',
  12: 'Um trimestre de constância: é assim que a curva sobe.',
  26: 'Meio ano: o hábito já é seu.',
  52: 'Um ano inteiro. Que jornada.',
  104: 'Dois anos. Que jornada.',
};

/**
 * Sua semana: a meta da semana enchendo dia a dia, os sete dias (de segunda a domingo) e as semanas no
 * ritmo, que nunca zeram. Em pausa, só a data de volta. Nunca "você perdeu": o que falta é dito como
 * o que falta, e a meta cumprida vira bônus.
 */
@Component({
  selector: 'app-sua-semana',
  imports: [Icone, MetaDialogo],
  template: `
    @let s = semana();
    @let c = constancia();
    <section class="j-cartao semana" aria-labelledby="semana-titulo">
      <div class="topo">
        <h2 id="semana-titulo" class="j-sobre">Sua semana</h2>
        <button
          type="button"
          class="ajustar"
          aria-haspopup="dialog"
          (click)="janela.abrir($event.currentTarget)"
        >
          Mudar a meta
        </button>
      </div>
      @if (s.pausa; as p) {
        <p class="pausa">Em pausa até {{ diaEMes(p.ate) }}</p>
        <p class="j-texto">
          Bom descanso. As semanas em pausa não contam contra você, e a meta volta sozinha.
        </p>
        <div class="j-acoes">
          <button type="button" class="j-botao j-botao-cinza" (click)="voltar()">
            Voltar agora
          </button>
        </div>
      } @else {
        <p class="numero">
          <span class="feito">{{ redondo(s.minutos) }}</span>
          <span class="de">de {{ s.meta }} min</span>
          @if (s.cumprida) {
            <span class="selo"
              ><app-icone nome="ok" [tamanho]="14" [espessura]="3" />Semana no ritmo</span
            >
          }
        </p>
        <div
          class="barra"
          role="progressbar"
          aria-label="Meta da semana"
          aria-valuemin="0"
          [attr.aria-valuemax]="s.meta"
          [attr.aria-valuenow]="redondo(s.minutos)"
          [attr.aria-valuetext]="tempoPorExtenso(s.minutos) + ' de ' + s.meta + ' minutos'"
        >
          <span [style.width.%]="s.fracao * 100"></span>
        </div>
        <ol class="dias" aria-label="Os dias desta semana">
          @for (d of s.dias; track d.data) {
            <li [class.estudou]="d.minutos >= 0.5" [class.hoje]="d.hoje" [class.futuro]="d.futuro">
              <span class="letra" aria-hidden="true">{{ d.letra }}</span>
              <span class="bola" aria-hidden="true">
                @if (d.minutos >= 0.5) {
                  <app-icone nome="ok" [tamanho]="16" [espessura]="2.8" />
                }
              </span>
              <span class="sr-only">{{ textoDoDia(d) }}</span>
            </li>
          }
        </ol>
        <p class="j-texto">{{ frase() }}</p>
      }
      @if (!estado.jornada().contagemOculta && c.noRitmo > 0) {
        <p class="ritmo">
          <app-icone nome="curva" [tamanho]="22" />
          <span>
            <strong>{{ c.noRitmo }} {{ c.noRitmo === 1 ? 'semana' : 'semanas' }} no ritmo</strong>
            @if (c.proximoMarco) {
              <span class="marco">
                · {{ faltaOuFaltam(c.proximoMarco - c.noRitmo) }}
                {{ c.proximoMarco - c.noRitmo }} para {{ nomeDoMarco(c.proximoMarco) }}</span
              >
            }
          </span>
        </p>
      }
      @if (marcoNovo(); as m) {
        <div class="marco-novo">
          <span class="marco-selo" aria-hidden="true"
            ><app-icone nome="selo" [tamanho]="26"
          /></span>
          <p>
            <strong>{{ m }} semanas no ritmo.</strong> {{ fraseDoMarco(m) }}
          </p>
          <button
            type="button"
            class="marco-fechar"
            aria-label="Fechar o aviso do marco"
            (click)="fecharMarco(m)"
          >
            <app-icone nome="fechar" [tamanho]="18" />
          </button>
        </div>
      }
      <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    </section>
    <app-meta-dialogo #janela [hoje]="hoje()" [segunda]="segunda()" [empresas]="empresas()" />
  `,
  styleUrls: ['./jornada-base.css', './sua-semana.css'],
})
export class SuaSemana {
  readonly semana = input.required<SemanaAtual>();
  readonly constancia = input.required<Constancia>();
  readonly hoje = input.required<string>();
  readonly empresas = input<string[]>([]);

  protected readonly estado = inject(PortalEstado);
  protected readonly diaEMes = diaEMes;
  protected readonly faltaOuFaltam = faltaOuFaltam;
  protected readonly tempoPorExtenso = tempoPorExtenso;
  protected readonly redondo = Math.round;

  protected readonly segunda = computed(() =>
    dataDiasAtras(this.hoje(), diaDaSemana(0, this.hoje())),
  );
  protected readonly quemVe = computed(() => {
    const empresa = this.empresas()[0];
    return empresa
      ? `Só você vê sua meta e suas pausas. ${empresa} não vê.`
      : 'Só você vê sua meta e suas pausas.';
  });

  /** O último marco alcançado (4, 12, 26, 52 ou 104 semanas no ritmo), comemorado uma vez só. */
  protected readonly marcoNovo = computed(() => {
    const m = this.constancia().ultimoMarco;
    if (!m || this.estado.jornada().contagemOculta || this.estado.avisoVisto(`marco-${m}`))
      return null;
    return m;
  });

  /** O que falta, sem culpa: a semana que começa, o pouco que falta, o domingo, os dias que restam. */
  protected readonly frase = computed(() => {
    const s = this.semana();
    if (s.cumprida) {
      const mais = Math.round(s.minutos) - s.meta;
      return mais >= 5
        ? `Meta cumprida, com ${tempo(mais)} a mais. O que vier agora é bônus para a sua curva.`
        : 'Meta cumprida. O que vier agora é bônus para a sua curva.';
    }
    if (s.minutos < 0.5 && s.diasQueFaltam === 7)
      return `A semana começou: ${s.meta} min até domingo. Uma aula já conta.`;
    if (s.faltam <= 15) return `${faltaTempo(s.faltam, true)}: uma aula curta fecha a semana.`;
    if (s.diasQueFaltam === 1) return `${faltaTempo(s.faltam, true)} hoje para fechar a semana.`;
    return `${faltaTempo(s.faltam, true)} em ${s.diasQueFaltam} dias.`;
  });

  protected textoDoDia(d: DiaDaSemanaAtual): string {
    const nome = d.hoje ? `${d.nome} (hoje)` : d.nome;
    if (d.futuro) return `${nome}: ainda vai chegar`;
    return d.minutos >= 0.5
      ? `${nome}: ${tempoPorExtenso(d.minutos)} de estudo`
      : `${nome}: sem estudo`;
  }

  /** "1 ano" (52 semanas): o marco pelo tempo que ele representa. */
  protected nomeDoMarco(m: number): string {
    return NOMES_DOS_MARCOS[m] ?? `${m} semanas`;
  }

  protected fraseDoMarco(m: number): string {
    return FRASES_DOS_MARCOS[m] ?? `São ${m} semanas cuidando do seu desenvolvimento.`;
  }

  protected fecharMarco(m: number): void {
    this.estado.fecharAviso(`marco-${m}`);
  }

  protected voltar(): void {
    this.estado.voltarDaPausa(this.hoje(), dataDiasAtras(this.hoje(), 1));
  }
}
