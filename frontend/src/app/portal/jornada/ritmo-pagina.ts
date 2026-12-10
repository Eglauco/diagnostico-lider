import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';
import { textoDaHora, textoDosDias, textoDoHorario } from './agenda';
import { AgendarDialogo } from './agendar-dialogo';
import { BarrasDasSemanas } from './barras-das-semanas';
import { quemVeORitmo } from './cartao-do-ritmo';
import { dataDe, faltaOuFaltam, MARCOS, mesEAno, tempo } from './contas-da-jornada';
import { MapaDeHorarios } from './mapa-de-horarios';
import { NOMES_DOS_MARCOS, SuaSemana } from './sua-semana';
import { VisaoDaJornada } from './visao-da-jornada';

/**
 * Seu ritmo: a semana, as últimas 12 semanas com a meta e os marcos, o horário de estudo (e a agenda)
 * e o mapa de quando a pessoa estuda.
 */
@Component({
  selector: 'app-ritmo-pagina',
  imports: [RouterLink, Icone, SuaSemana, BarrasDasSemanas, MapaDeHorarios, AgendarDialogo],
  template: `
    <a class="voltar" routerLink="/portal-lider/minha-jornada"
      ><app-icone nome="seta-esquerda" [tamanho]="20" />Minha jornada</a
    >
    <header class="cabeca">
      <h1>Seu ritmo</h1>
      <p>
        {{
          v.frase()
            ? v.frase() + '.'
            : 'Seu ritmo aparece com as primeiras aulas: as suas semanas e os horários em que você mais estuda.'
        }}
      </p>
    </header>

    @if (v.jornada(); as j) {
      @let c = v.constancia();
      <div class="grade">
        <app-sua-semana
          [semana]="v.semana()"
          [constancia]="c"
          [hoje]="j.hoje"
          [empresas]="j.empresas"
        />

        <section class="j-cartao" aria-labelledby="evolucao-titulo">
          <h2 id="evolucao-titulo" class="j-sobre">Últimas 12 semanas</h2>
          @if (oculta()) {
            <p class="j-titulo">{{ resumoDoPeriodo() }}</p>
          } @else {
            <p class="j-titulo">
              {{ c.noRitmo }} {{ c.noRitmo === 1 ? 'semana' : 'semanas' }} no ritmo{{ desde() }}
            </p>
          }
          <app-barras-das-semanas [semanas]="ultimas12()" />
          @if (!oculta()) {
            <ol class="marcos" aria-label="Marcos de semanas no ritmo">
              @for (m of marcos(); track m.semanas) {
                <li [class.feito]="m.feito" [class.proximo]="m.proximo">
                  <span class="marco-bola" aria-hidden="true">
                    @if (m.feito) {
                      <app-icone nome="ok" [tamanho]="16" [espessura]="3" />
                    } @else {
                      {{ m.semanas }}
                    }
                  </span>
                  <span class="marco-nome">{{ m.nome }}</span>
                  <span class="sr-only"
                    >: {{ m.semanas }} semanas,
                    {{
                      m.feito
                        ? 'alcançado'
                        : faltaOuFaltam(m.semanas - c.noRitmo) + ' ' + (m.semanas - c.noRitmo)
                    }}</span
                  >
                  @if (m.proximo) {
                    <span class="marco-falta" aria-hidden="true"
                      >{{ faltaOuFaltam(m.semanas - c.noRitmo) }} {{ m.semanas - c.noRitmo }}</span
                    >
                  }
                </li>
              }
            </ol>
            <p class="j-texto">
              A contagem nunca zera: a semana abaixo da meta só não soma, e a semana em pausa não
              conta contra você.
            </p>
          }
        </section>

        <section class="j-cartao" aria-labelledby="horario-titulo">
          <h2 id="horario-titulo" class="j-sobre">Seu horário de estudo</h2>
          @if (horario(); as h) {
            <p class="j-titulo">{{ textoDoHorario(h) }}</p>
            <p class="j-texto">
              Se você levou o horário para a sua agenda, ela avisa 10 minutos antes.
            </p>
            <div class="j-acoes">
              <button
                type="button"
                class="j-botao j-botao-cinza"
                aria-haspopup="dialog"
                (click)="agenda.abrir($event.currentTarget)"
              >
                <app-icone nome="calendario" [tamanho]="20" />Mudar meu horário
              </button>
            </div>
          } @else {
            <p class="j-titulo">Marque dia e hora para estudar</p>
            <p class="j-texto">
              Um horário fixo na agenda ajuda a transformar a intenção em hábito. {{ sugestao() }}
            </p>
            <div class="j-acoes">
              <button
                type="button"
                class="j-botao j-botao-verde"
                aria-haspopup="dialog"
                (click)="agenda.abrir($event.currentTarget)"
              >
                <app-icone nome="calendario" [tamanho]="20" />Agendar meu horário
              </button>
            </div>
          }
          <p class="j-quem"><app-icone nome="olho" [tamanho]="16" />Só você vê seu horário.</p>
        </section>

        <section class="j-cartao" aria-labelledby="mapa-titulo">
          <h2 id="mapa-titulo" class="j-sobre">Quando você estuda</h2>
          <p class="j-texto">Nas últimas 12 semanas, pelo horário de Brasília.</p>
          @if (v.horarios(); as h) {
            @if (h.total >= 0.5) {
              <app-mapa-de-horarios [horarios]="h" />
            } @else {
              <p class="j-texto">O mapa aparece quando você assistir às primeiras aulas.</p>
            }
          }
        </section>
      </div>
      <p class="quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
      <app-agendar-dialogo #agenda [hoje]="j.hoje" [sugestao]="v.sugestaoDeHorario()" />
    } @else if (v.erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar o seu ritmo agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="v.atualizar()">
          Tentar de novo
        </button>
      </div>
    } @else {
      <div class="grade" aria-busy="true">
        <p class="sr-only" role="status">Carregando o seu ritmo</p>
        <div class="esqueleto" aria-hidden="true"></div>
        <div class="esqueleto" aria-hidden="true"></div>
      </div>
    }
  `,
  styleUrls: ['./jornada-base.css', './pagina-de-detalhe.css'],
  styles: `
    .marcos {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 6px;
      margin: 18px 0 0;
      padding: 0;
      list-style: none;
      text-align: center;
    }
    .marcos li {
      display: grid;
      justify-items: center;
      gap: 4px;
    }
    .marco-bola {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.28);
      color: var(--pl-texto-2);
      font-size: 13px;
      font-weight: 700;
    }
    .feito .marco-bola {
      background: var(--pl-destaque);
      box-shadow: none;
      color: var(--pl-sobre-destaque);
    }
    .proximo .marco-bola {
      box-shadow: inset 0 0 0 2px #fff;
      color: #fff;
    }
    .marco-nome {
      color: var(--pl-texto-2);
      font-size: 12px;
      font-weight: 600;
    }
    .marco-falta {
      color: var(--pl-texto-3);
      font-size: 11px;
    }
  `,
})
export class RitmoPagina {
  protected readonly v = inject(VisaoDaJornada);
  private readonly estado = inject(PortalEstado);
  protected readonly textoDoHorario = textoDoHorario;
  protected readonly faltaOuFaltam = faltaOuFaltam;

  protected readonly horario = computed(() => this.estado.jornada().horario);
  protected readonly oculta = computed(() => this.estado.jornada().contagemOculta);
  protected readonly ultimas12 = computed(() => this.v.semanas().slice(-12));
  protected readonly marcos = computed(() => {
    const c = this.v.constancia();
    return MARCOS.map((semanas) => ({
      semanas,
      nome: NOMES_DOS_MARCOS[semanas],
      feito: c.noRitmo >= semanas,
      proximo: semanas === c.proximoMarco,
    }));
  });
  /** " desde março de 2026" (o começo da conta). */
  protected readonly desde = computed(() => {
    const desde = this.v.jornada()?.desde;
    return desde ? ` desde ${mesEAno(dataDe(desde))}` : '';
  });
  protected readonly resumoDoPeriodo = computed(() => {
    const m = this.v.minutosEm12Semanas();
    return m >= 0.5 ? `${tempo(m)} de estudo` : 'Nenhum estudo ainda';
  });
  protected readonly sugestao = computed(() => {
    const s = this.v.sugestaoDeHorario();
    return s
      ? `Pelo seu ritmo, uma sugestão: ${textoDosDias(s.dias)}, às ${textoDaHora(s.hora)}.`
      : '';
  });
  protected readonly quemVe = computed(() => quemVeORitmo(this.v.empresas()));

  constructor() {
    this.v.atualizar();
  }
}
