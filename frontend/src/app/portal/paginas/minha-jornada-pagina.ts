import {
  afterRenderEffect,
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { CartaoDaCurva } from '../jornada/cartao-da-curva';
import { CartaoDasAvaliacoes } from '../jornada/cartao-das-avaliacoes';
import { CartaoDosCertificados } from '../jornada/cartao-dos-certificados';
import { CartaoDoRitmo } from '../jornada/cartao-do-ritmo';
import { dataDe, diasAtras, mesEAno, tempo } from '../jornada/contas-da-jornada';
import { PrimeirosPassos } from '../jornada/primeiros-passos';
import { ProximoPassoCartao } from '../jornada/proximo-passo';
import { QuemVe } from '../jornada/quem-ve';
import { SeusConteudos } from '../jornada/seus-conteudos';
import { SuaSemana } from '../jornada/sua-semana';
import { VisaoDaJornada } from '../jornada/visao-da-jornada';
import { PortalEstado } from '../portal-estado';

/** Até quantos dias de conta a pessoa vê os primeiros passos (se ainda não fez todos). */
const DIAS_DE_CHEGADA = 30;

/**
 * Minha jornada: a semana (a meta enchendo), o próximo passo, o ritmo, as avaliações, a curva da
 * carreira e os certificados, cada um com a página dele; depois os conteúdos da pessoa e quem vê o quê. No celular, um
 * cartão embaixo do outro; no computador, a grade.
 */
@Component({
  selector: 'app-minha-jornada-pagina',
  imports: [
    SuaSemana,
    ProximoPassoCartao,
    CartaoDoRitmo,
    CartaoDasAvaliacoes,
    CartaoDaCurva,
    CartaoDosCertificados,
    PrimeirosPassos,
    SeusConteudos,
    QuemVe,
  ],
  template: `
    <header class="cabeca">
      <h1>Minha jornada</h1>
      <p class="resumo">
        @for (parte of resumo(); track parte; let ultima = $last) {
          <span class="parte">{{ parte }}</span>
          @if (!ultima) {
            <span aria-hidden="true"> · </span>
          }
        }
      </p>
    </header>

    @if (v.jornada(); as j) {
      @if (primeirosPassos()) {
        <app-primeiros-passos
          [comDiagnostico]="!!j.diagnostico"
          [assistiu]="assistiu()"
          [avaliou]="j.notas.length > 0"
          [primeiro]="v.passos()[0]?.titulo ?? null"
          [avaliacao]="primeiraAvaliacao()"
          [hoje]="j.hoje"
          [sugestao]="v.sugestaoDeHorario()"
        />
      }
      <div class="cartoes" [class.sem-curva]="!j.diagnostico">
        <app-sua-semana
          [semana]="v.semana()"
          [constancia]="v.constancia()"
          [hoje]="j.hoje"
          [empresas]="j.empresas"
        />
        <app-proximo-passo [passos]="v.passos()" [hoje]="j.hoje" [deVolta]="v.deVolta()" />
        <app-cartao-do-ritmo
          [frase]="v.frase()"
          [semanas]="ultimasSemanas()"
          [minutosNoPeriodo]="v.minutosEm12Semanas()"
          [hoje]="j.hoje"
          [sugestao]="v.sugestaoDeHorario()"
          [empresas]="j.empresas"
        />
        <app-cartao-das-avaliacoes [avaliacoes]="v.avaliacoes()" [empresas]="j.empresas" />
        @if (j.diagnostico; as d) {
          <app-cartao-da-curva [diagnostico]="d" [hoje]="j.hoje" [empresas]="j.empresas" />
        }
        <app-cartao-dos-certificados [empresas]="j.empresas" />
      </div>
    } @else if (v.erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar a sua jornada agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="v.atualizar()">
          Tentar de novo
        </button>
      </div>
    } @else {
      <div class="cartoes" aria-busy="true">
        <p class="sr-only" role="status">Carregando a sua jornada</p>
        @for (i of [1, 2, 3, 4]; track i) {
          <div class="esqueleto" aria-hidden="true"></div>
        }
      </div>
    }

    <div class="embaixo">
      <app-seus-conteudos [indicados]="v.indicados()" [empresas]="v.empresas()" />
      <app-quem-ve [empresas]="v.empresas()" />
    </div>
  `,
  styleUrls: ['../jornada/jornada-base.css', './minha-jornada-pagina.css'],
})
export class MinhaJornadaPagina {
  protected readonly v = inject(VisaoDaJornada);
  private readonly estado = inject(PortalEstado);
  private readonly documento = inject(DOCUMENT);
  private readonly fragmento = toSignal(inject(ActivatedRoute).fragment);
  /** Veio pelo #minha-lista (menu do perfil) e ainda não desceu até a lista. */
  private readonly descerParaALista = linkedSignal(() => this.fragmento() === 'minha-lista');

  protected readonly ultimasSemanas = computed(() => this.v.semanas().slice(-8));
  protected readonly assistiu = computed(() => Object.keys(this.estado.progresso()).length > 0);
  protected readonly primeiraAvaliacao = computed<[string, number] | null>(() => {
    const s = this.v.avaliacoes().semNota[0];
    return s ? [s.titulo.id, s.modulo.numero] : null;
  });

  private readonly tudoFeito = computed(
    () => this.assistiu() && !!this.v.jornada()?.notas.length && !!this.estado.jornada().horario,
  );
  /** O roteiro esteve à vista nesta visita com algo por fazer. */
  private readonly passosAVista = signal(false);
  /**
   * O roteiro de quem chegou: no primeiro mês de conta, até fazer tudo ou fechar. Se o último passo
   * foi feito aqui, o cartão fica (com o "Tudo feito") até a pessoa fechar ou sair.
   */
  protected readonly primeirosPassos = computed(() => {
    const j = this.v.jornada();
    if (!j || this.estado.avisoVisto('primeiros-passos')) return false;
    const nova = !j.desde || diasAtras(j.desde, j.hoje) <= DIAS_DE_CHEGADA;
    return nova && (!this.tudoFeito() || this.passosAVista());
  });

  /** "Desde março de 2026 · 12 h de estudo · 4 conteúdos concluídos". */
  protected readonly resumo = computed<string[]>(() => {
    const j = this.v.jornada();
    if (!j) return [];
    const minutos = this.v.minutosTotais();
    const concluidos = this.estado.concluidos().length;
    if (minutos < 0.5 && !concluidos) return ['Sua jornada começa agora.'];
    const partes: string[] = [];
    if (j.desde) partes.push(`Desde ${mesEAno(dataDe(j.desde))}`);
    if (minutos >= 0.5) partes.push(`${tempo(minutos)} de estudo`);
    if (concluidos)
      partes.push(
        `${numero(concluidos)} ${concluidos === 1 ? 'conteúdo concluído' : 'conteúdos concluídos'}`,
      );
    return partes;
  });

  constructor() {
    this.v.atualizar();
    effect(() => {
      if (this.primeirosPassos() && !this.tudoFeito()) untracked(() => this.passosAVista.set(true));
    });
    // A lista fica embaixo dos cartões: desce até ela de novo quando eles chegam (os esqueletos são
    // mais baixos), porque o Safari não segura a rolagem quando o que está acima cresce.
    afterRenderEffect(() => {
      if (!this.descerParaALista() || (!this.v.jornada() && !this.v.erro())) return;
      this.descerParaALista.set(false);
      this.documento.getElementById('minha-lista')?.scrollIntoView({ block: 'start' });
    });
  }
}
