import { DecimalPipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';

import { AvisoDaAba } from './aviso-da-aba';
import { DadosDaAba } from './dados-da-aba';
import { dataPorExtenso } from './dados-time';
import { nomes } from './exportar';
import { IconeDev } from './icone-dev';
import { horas } from './situacoes';

/**
 * A prévia do resumo da semana que o gestor recebe toda segunda: os números da semana, o que pede
 * atenção, as conquistas e o que vem aí. Por enquanto só a prévia; o envio vem com o portal medindo.
 */
@Component({
  selector: 'app-resumo-semanal-rh',
  imports: [AvisoDaAba, DecimalPipe, IconeDev],
  styleUrls: ['./folha.css', './secoes.css'],
  styles: `
    .email {
      overflow: hidden;
      border-radius: 20px;
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    .email-cabecalho {
      padding: 12px 16px;
      border-bottom: 1px solid var(--color-linha);
      background: var(--color-nevoa-2);
      font-size: 13px;
      line-height: 1.5;
    }
    .email-numeros {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .email-numeros div {
      padding: 10px;
      border-radius: 14px;
      background: var(--color-nevoa-2);
    }
    .email-numeros strong {
      display: block;
      font-family: var(--font-display);
      font-size: 22px;
      line-height: 1.1;
    }
    .email-numeros span {
      color: var(--color-abeto-2);
      font-size: 12px;
      line-height: 1.2;
    }
    .email-botao {
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      padding: 0 18px;
      border-radius: 999px;
      background: var(--color-abeto);
      color: #fff;
      font-size: 14.5px;
      font-weight: 600;
    }
  `,
  template: `
    <dialog
      #folha
      class="folha folha-centro"
      aria-labelledby="resumo-titulo"
      (close)="fechar.emit()"
      (click)="cliqueFora($event)"
    >
      <div class="flex max-h-[inherit] flex-col">
        <div class="flex items-start justify-between gap-3 px-5 pt-4 lg:px-7 lg:pt-6">
          <div class="min-w-0 pt-2">
            <p class="sobretitulo">Como chega no seu e-mail</p>
            <h2 id="resumo-titulo" class="display mt-1 text-[26px] leading-tight font-bold">
              O resumo da semana
            </h2>
          </div>
          <button
            type="button"
            class="folha-fechar -mr-2 shrink-0"
            (click)="folha.close()"
            aria-label="Fechar"
          >
            <app-icone-dev nome="fechar" [tamanho]="20" [traco]="2.4" />
          </button>
        </div>
        <div
          class="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] lg:px-7 lg:pb-7"
        >
          @let r = resumo();
          <article class="email mt-3">
            <div class="email-cabecalho">
              <p><strong>De:</strong> Portal do Gestor</p>
              <p><strong>Assunto:</strong> {{ r.assunto }}</p>
            </div>
            <div class="px-4 py-4">
              <p class="display text-[19px] leading-snug font-bold">
                {{ dados.painel().empresa.nome }}: a semana no Portal do Líder
              </p>
              <div class="email-numeros mt-3">
                <div>
                  <strong>{{ r.ativos | number }}/{{ r.comAcesso | number }}</strong
                  ><span>líderes entraram</span>
                </div>
                <div>
                  <strong>{{ horas(r.minutos) }}</strong
                  ><span>assistidas</span>
                </div>
                <div>
                  <strong>{{ r.concluidas | number }}</strong
                  ><span>{{
                    r.concluidas === 1 ? 'conteúdo concluído' : 'conteúdos concluídos'
                  }}</span>
                </div>
              </div>
              @if (r.atencao.length) {
                <h3 class="mt-4 text-[14.5px] font-semibold">Pede a sua atenção</h3>
                <ul class="mt-1.5 space-y-1 text-[14px] leading-snug">
                  @for (item of r.atencao; track item) {
                    <li class="flex gap-2"><span aria-hidden="true">·</span>{{ item }}</li>
                  }
                </ul>
              }
              @if (r.conquistas) {
                <h3 class="mt-4 text-[14.5px] font-semibold">Conquistas</h3>
                <p class="mt-1.5 text-[14px] leading-snug">{{ r.conquistas }}</p>
              }
              @if (r.vem.length) {
                <h3 class="mt-4 text-[14.5px] font-semibold">Vem aí</h3>
                <ul class="mt-1.5 space-y-1 text-[14px] leading-snug">
                  @for (item of r.vem; track item) {
                    <li class="flex gap-2"><span aria-hidden="true">·</span>{{ item }}</li>
                  }
                </ul>
              }
              <p class="mt-5"><span class="email-botao">Abrir o Portal do Gestor</span></p>
            </div>
          </article>
          <p class="texto-apoio mt-4">
            Por enquanto é só a prévia: o resumo ainda não é enviado por e-mail.
          </p>
        </div>
      </div>
      <app-aviso-da-aba />
    </dialog>
  `,
})
export class ResumoSemanalRh {
  readonly fechar = output<void>();

  protected readonly dados = inject(DadosDaAba);
  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');
  protected readonly horas = horas;

  protected readonly resumo = computed(() => {
    const comAcesso = this.dados.evolucoes().filter((e) => e.contaHa !== null);
    const pararam = this.dados
      .linhas()
      .filter((l) => l.e.situacao === 'PAROU')
      .map((l) => l.e);
    const podem = this.dados
      .podemParar()
      .filter((p) => p.risco.nivel === 'alto')
      .map((p) => p.e);
    const atrasadas = this.dados.pdi().atrasadas;
    const concluiram = this.dados.resumo().conquistas;
    const proxima = this.dados
      .agenda()
      .filter((a) => a.m.emDias >= 0)
      .sort((a, b) => a.m.emDias - b.m.emDias)[0];
    const prazos = this.dados
      .obrigatoriasDoTime()
      .filter((o) => o.o.prazoEm >= 0 && o.o.prazoEm <= 21);
    const atencao = [
      ...(pararam.length
        ? [`${nomes(pararam)} ${pararam.length === 1 ? 'parou' : 'pararam'} há mais de 2 semanas`]
        : []),
      ...(podem.length
        ? [`${nomes(podem)} ${podem.length === 1 ? 'pode parar' : 'podem parar'}`]
        : []),
      ...(atrasadas
        ? [atrasadas === 1 ? '1 ação de PDI atrasada' : `${atrasadas} ações de PDI atrasadas`]
        : []),
    ];
    const vem = [
      ...(proxima
        ? [
            `Mentoria ao vivo ${dataPorExtenso(proxima.m.emDias, true)}, às ${proxima.m.hora}: ${proxima.m.titulo}`,
          ]
        : []),
      ...prazos.map((o) => `Prazo de ${o.o.titulo.nome} em ${dataPorExtenso(o.o.prazoEm)}`),
      ...(this.dados.pdi().checkinsNaSemana
        ? [`${this.dados.pdi().checkinsNaSemana} check-ins de PDI nesta semana`]
        : []),
    ];
    return {
      assunto: `Seu time no Portal do Líder: semana de ${dataPorExtenso(-7)} a ${dataPorExtenso(-1)}`,
      ativos: comAcesso.filter((e) => e.semanas[11] > 0).length,
      comAcesso: comAcesso.length,
      minutos: comAcesso.reduce((t, e) => t + e.semanas[11], 0),
      concluidas: comAcesso.reduce(
        (t, e) => t + e.conteudos.filter((x) => x.concluidoHa !== null && x.concluidoHa < 7).length,
        0,
      ),
      atencao,
      conquistas: concluiram.length
        ? `${nomes(concluiram)} ${concluiram.length === 1 ? 'concluiu um conteúdo' : 'concluíram conteúdos'} esta semana.`
        : '',
      vem,
    };
  });

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }
}
