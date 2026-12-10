import { Component, computed, inject, input } from '@angular/core';

import { primeiroNome } from '../rh-api';
import { DadosDaAba } from './dados-da-aba';
import { IdMedalha, MEDALHAS, mentoria, nivelDosPontos } from './dados-lider';
import { dataPorExtenso, LiderCompleto } from './dados-time';
import { IconeDev } from './icone-dev';
import { haQuanto } from './situacoes';

/**
 * A aba "Conquistas" do painel de um líder: nível e pontos (quanto falta para o próximo), a posição
 * no ranking do período, as medalhas (as que faltam aparecem apagadas, com o que pedem), a presença
 * nas mentorias ao vivo e de onde vieram os últimos pontos.
 */
@Component({
  selector: 'app-lider-conquistas-rh',
  imports: [IconeDev],
  host: { class: 'block' },
  styleUrls: ['./secoes.css', './lider-abas.css'],
  template: `
    @let l = lider();
    @let n = nivel();
    <section class="bloco-nivel mt-5" aria-labelledby="lider-nivel">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-[12.5px] font-bold tracking-[0.12em] text-white/70 uppercase">Nível {{ n.atual.numero }} de 5</p>
          <h3 id="lider-nivel" class="display mt-1 text-[28px] leading-none font-bold">{{ n.atual.nome }}</h3>
        </div>
        <p class="text-right">
          <strong class="display block text-[28px] leading-none">{{ numero(l.x.pontos) }}</strong>
          <span class="text-[12.5px] text-white/70">{{ l.x.pontos === 1 ? 'ponto no total' : 'pontos no total' }}</span>
        </p>
      </div>
      <div class="trilho-nivel mt-4" role="progressbar" [attr.aria-valuenow]="Math.round(n.parte * 100)" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="n.proximo ? 'Caminho até ' + n.proximo.nome : 'Nível máximo'">
        <span [style.width.%]="n.parte * 100"></span>
      </div>
      <p class="mt-2 text-[13.5px] text-white/80">{{ falta() }}</p>
      @if (posicao(); as p) {
        <p class="mt-3 text-[14px] font-semibold">{{ p.posicao }}º no ranking dos últimos {{ dados.periodo() }} dias · {{ plural(p.pontos, 'ponto', 'pontos') }}</p>
      }
    </section>

    <section class="mt-6" aria-labelledby="lider-medalhas">
      <h3 id="lider-medalhas" class="sobretitulo">Medalhas · {{ l.x.medalhas.length }} de {{ todas.length }}</h3>
      <ul class="mt-3 grid grid-cols-2 gap-2 xl:grid-cols-3">
        @for (id of todas; track id) {
          @let ganhou = quando(id);
          <li class="medalha-cartao" [class.medalha-falta]="ganhou === null">
            <span class="medalha-icone"><app-icone-dev [nome]="medalhas[id].desenho" [tamanho]="19" /></span>
            <span class="min-w-0">
              <span class="block text-[13.5px] leading-tight font-semibold">{{ medalhas[id].nome }}</span>
              <span class="block text-[12px] leading-snug text-abeto-2">{{ ganhou === null ? medalhas[id].criterio : haQuanto(ganhou) }}</span>
            </span>
          </li>
        }
      </ul>
    </section>

    <section class="mt-6" aria-labelledby="lider-ao-vivo">
      <h3 id="lider-ao-vivo" class="sobretitulo">Mentorias ao vivo</h3>
      <ul class="bloco-lider bloco-lista mt-3 divide-y divide-linha/70">
        @for (m of mentorias(); track m.id) {
          <li class="flex min-h-14 items-center justify-between gap-3 py-2">
            <span class="min-w-0">
              <span class="block text-[14.5px] leading-snug font-semibold">{{ m.titulo }}</span>
              <span class="block text-[12.5px] text-abeto-2">{{ m.quando }}</span>
            </span>
            <span class="pilula shrink-0" [style.background]="m.fundo" [style.color]="m.cor">{{ m.estado }}</span>
          </li>
        }
      </ul>
    </section>

    <section class="mt-6 mb-2" aria-labelledby="lider-pontos">
      <h3 id="lider-pontos" class="sobretitulo">De onde vieram os pontos</h3>
      <ul class="bloco-lider bloco-lista mt-3 divide-y divide-linha/70">
        <li class="flex min-h-12 items-center justify-between gap-3 py-2 text-[14px]">
          <span>Minutos de aula, no total</span>
          <strong class="shrink-0 tabular-nums">+{{ numero(l.e.minutosTotal) }}</strong>
        </li>
        @for (ev of eventos(); track $index) {
          <li class="flex min-h-12 items-center justify-between gap-3 py-2 text-[14px]">
            <span class="min-w-0">{{ ev.rotulo }} <span class="text-[12.5px] text-abeto-2">· {{ haQuanto(ev.ha) }}</span></span>
            <strong class="shrink-0 tabular-nums">+{{ ev.pontos }}</strong>
          </li>
        }
      </ul>
    </section>
  `,
})
export class LiderConquistasRh {
  readonly lider = input.required<LiderCompleto>();

  protected readonly dados = inject(DadosDaAba);
  protected readonly haQuanto = haQuanto;
  protected readonly Math = Math;
  protected readonly medalhas = MEDALHAS;
  protected readonly todas = Object.keys(MEDALHAS) as IdMedalha[];

  protected readonly nivel = computed(() => nivelDosPontos(this.lider().x.pontos));
  /** Quanto falta para o próximo nível: "Falta 1 ponto para…", "Faltam 120 pontos para…". */
  protected readonly falta = computed(() => {
    const n = this.nivel();
    if (!n.proximo) return 'Chegou ao nível mais alto';
    return `${n.faltam === 1 ? 'Falta' : 'Faltam'} ${this.plural(n.faltam, 'ponto', 'pontos')} para ${n.proximo.nome}`;
  });
  protected readonly posicao = computed(() => this.dados.ranking().find((r) => r.e.lider.id === this.lider().e.lider.id) ?? null);
  protected readonly eventos = computed(() => [...this.lider().x.eventos].sort((a, b) => a.ha - b.ha).slice(0, 6));
  protected readonly primeiro = computed(() => primeiroNome(this.lider().e.lider.nome));

  protected readonly mentorias = computed(() =>
    this.lider()
      .x.mentorias.map((x) => {
        const m = mentoria(x.id);
        const futura = m.emDias >= 0;
        const [estado, fundo, cor] = futura
          ? x.inscrito
            ? ['Inscrito', '#E2F2EA', '#17714A']
            : ['Não se inscreveu', 'var(--color-nevoa)', 'var(--color-abeto-2)']
          : x.presente
            ? ['Esteve ao vivo', '#E2F2EA', '#17714A']
            : x.gravacao
              ? ['Viu a gravação', 'var(--color-nevoa)', 'var(--color-abeto)']
              : ['Não foi', 'var(--color-nevoa)', 'var(--color-abeto-2)'];
        return { id: m.id, titulo: m.titulo, quando: `${futura ? '' : 'Foi em '}${dataPorExtenso(m.emDias)} · ${m.mentor}`, estado, fundo, cor, emDias: m.emDias };
      })
      // As próximas primeiro (a mais perto antes); depois as que já foram (a mais recente antes).
      .sort((a, b) => (a.emDias >= 0 !== b.emDias >= 0 ? (a.emDias >= 0 ? -1 : 1) : a.emDias >= 0 ? a.emDias - b.emDias : b.emDias - a.emDias)),
  );

  protected quando(id: IdMedalha): number | null {
    return this.lider().x.medalhas.find((m) => m.id === id)?.ha ?? null;
  }

  protected numero(v: number): string {
    return v.toLocaleString('pt-BR');
  }

  protected plural(n: number, um: string, varios: string): string {
    return `${this.numero(n)} ${n === 1 ? um : varios}`;
  }
}
