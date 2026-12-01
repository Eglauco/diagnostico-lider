import { Component, computed, input, output } from '@angular/core';

import { Curva } from '../compartilhado/curva';
import { estiloFaixa } from '../compartilhado/faixas';
import { ResultadoPalco } from './palco-api';

/** "a sua carreira está…" + o fim da frase de cada faixa. */
const ONDE: Record<string, string> = {
  TRAVADA: 'travada',
  PLATO: 'no platô',
  ASCENSAO: 'em ascensão',
};

/**
 * O resultado no celular de quem respondeu: a faixa em letra grande, o ponto na curva e o
 * convite para olhar o telão, onde a resposta acabou de entrar na curva da sala.
 */
@Component({
  selector: 'app-resultado-palco',
  imports: [Curva],
  host: { class: 'flex flex-1 flex-col' },
  template: `
    <div class="px-5 pt-8 sm:px-8 sm:pt-12">
      <p class="rotulo surgir text-abeto-2" style="--i: 0">A sua carreira está</p>
      <h1 class="display surgir mt-2 text-[52px] leading-[0.92] font-bold sm:text-[68px]" [style.color]="cor().texto" style="--i: 1">
        {{ onde() }}
      </h1>
      <p class="surgir mt-3 text-[15px] font-semibold text-abeto-2 tabular-nums" style="--i: 2">
        Índice {{ resultado().pontuacao }} de 100
      </p>
      <p class="surgir mt-4 text-[18px] leading-relaxed text-abeto" style="--i: 3">{{ resultado().faixa.resumo }}</p>
    </div>

    <app-curva
      class="surgir mt-4 px-3 sm:px-6"
      style="--i: 4"
      modo="resultado"
      [indice]="resultado().pontuacao"
      [cor]="cor().cor"
      rotulo="Você"
    />

    <div class="px-5 sm:px-8">
      @if (resultado().aberto) {
        <div class="surgir mt-6 flex items-start gap-4 rounded-3xl bg-acao p-5 text-sobre-acao" style="--i: 5" role="status">
          <span class="relative mt-1.5 grid size-3 shrink-0 place-items-center" aria-hidden="true">
            <span class="absolute size-3 animate-ping rounded-full bg-brasa opacity-70"></span>
            <span class="size-3 rounded-full bg-brasa"></span>
          </span>
          <div>
            <p class="text-[18px] leading-snug font-semibold">Agora, olhe para o telão</p>
            <p class="mt-1 text-[15px] leading-snug opacity-85">O seu ponto acabou de chegar na sala, junto com os outros.</p>
          </div>
        </div>
      } @else {
        <p class="surgir mt-6 text-[16px] text-abeto-2" style="--i: 5">As respostas da palestra já fecharam. Obrigado por participar.</p>
      }

      @if (resultado().primeiroPasso; as passo) {
        <section class="surgir mt-9 border-t border-linha pt-6" style="--i: 6" aria-labelledby="primeiro-passo">
          <h2 id="primeiro-passo" class="rotulo text-brasa-escura">Um primeiro passo para esta semana</h2>
          <p class="mt-3 text-[19px] leading-snug font-medium text-abeto">{{ passo }}</p>
        </section>
      }
    </div>

    <div class="mt-auto px-5 pt-10 pb-seguro sm:px-8">
      <button
        type="button"
        class="min-h-12 w-full rounded-full text-[15px] font-semibold text-abeto-2 underline-offset-4 hover:underline"
        (click)="responderDeNovo.emit()"
      >
        Responder de novo
      </button>
    </div>
  `,
})
export class ResultadoPalcoTela {
  readonly resultado = input.required<ResultadoPalco>();
  readonly responderDeNovo = output();

  protected readonly cor = computed(
    () => estiloFaixa(this.resultado().faixa.codigo) ?? { rotulo: '', cor: 'var(--color-abeto)', texto: 'var(--color-abeto)', suave: '' },
  );
  protected readonly onde = computed(() => {
    const faixa = this.resultado().faixa;
    return ONDE[faixa.codigo] ?? faixa.titulo.toLocaleLowerCase('pt-BR');
  });
}
