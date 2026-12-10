import { Component, computed, inject, input, signal } from '@angular/core';

import { primeiroNome } from '../rh-api';
import { DadosDaAba } from './dados-da-aba';
import { competencia, HUMORES, OBJETIVOS, TIPOS_DE_ACAO } from './dados-lider';
import { dataPorExtenso, emQuanto, ESTADOS_NA_OBRIGATORIA, LiderCompleto } from './dados-time';
import { Humor } from './escolhas-rh';
import { IconeDev } from './icone-dev';
import { ESTADOS_DO_PDI, textoDoCheckin } from './secao-metas';
import { haQuanto, porcentagem } from './situacoes';

/**
 * A aba "PDI" do painel de um líder: o objetivo e as ações (marcar como feita), os check-ins (registrar
 * o de hoje), a pauta do 1:1, o desafio prático (validar ali mesmo) e os conteúdos obrigatórios. Sem PDI,
 * o gestor escolhe um objetivo e as ações vêm prontas no modelo 70-20-10.
 */
@Component({
  selector: 'app-lider-pdi-rh',
  imports: [IconeDev],
  host: { class: 'block' },
  styleUrls: ['./secoes.css', './lider-abas.css'],
  template: `
    @let l = lider();
    @let p = l.x.pdi;
    @if (p) {
      @let estado = estadosDoPdi[p.estado];
      <section class="mt-5" aria-labelledby="pdi-objetivo">
        <div class="flex items-center justify-between gap-2">
          <h3 class="sobretitulo">PDI de 90 dias</h3>
          <span class="pilula" [style.background]="estado.fundo" [style.color]="estado.texto">{{ estado.rotulo }}</span>
        </div>
        <div class="bloco-lider mt-3">
          <p id="pdi-objetivo" class="text-[17px] leading-snug font-semibold">{{ p.objetivo }}</p>
          <p class="texto-apoio mt-1">{{ p.novo ? 'Montado agora' : 'Começou ' + haQuanto(p.comecouHa) }} · {{ p.terminaEm >= 0 ? 'termina ' + emQuanto(p.terminaEm) : 'o ciclo terminou' }}</p>
          <div class="mt-3 flex items-center gap-3">
            <span class="trilho flex-1" aria-hidden="true"><span [style.width.%]="(p.feitas / p.total) * 100"></span></span>
            <span class="text-[13.5px] font-semibold tabular-nums">{{ p.feitas }} de {{ p.total }} ações</span>
          </div>
        </div>

        @for (m of p.metas; track m.id) {
          <div class="bloco-lider mt-3">
            <p class="text-[15px] leading-snug font-semibold">{{ m.texto }}</p>
            <p class="text-[12.5px] text-abeto-2">{{ nomeDaCompetencia(m.competencia) }}</p>
            <ul class="mt-2">
              @for (a of m.acoes; track a.id) {
                <li>
                  <label class="acao-pdi">
                    <input type="checkbox" class="caixa" [checked]="a.feita" [disabled]="dados.doPainel()" (change)="dados.marcarAcao(a.id, $any($event.target).checked)" />
                    <span class="min-w-0 flex-1">
                      <span class="block text-[14.5px] leading-snug" [class.acao-feita]="a.feita">{{ a.texto }}</span>
                      <span class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-abeto-2">
                        <span class="pilula pilula-tipo" [attr.data-tipo]="a.tipo">{{ tipos[a.tipo] }}</span>
                        @if (a.feita) {
                          <span>feita {{ haQuanto(a.feitaHa) }}</span>
                        } @else if (a.prazoEm < 0) {
                          <span class="texto-alerta font-semibold">atrasada {{ -a.prazoEm === 1 ? '1 dia' : -a.prazoEm + ' dias' }}</span>
                        } @else {
                          <span>até {{ dataPorExtenso(a.prazoEm) }}</span>
                        }
                        @if (a.conteudo && !a.feita) {
                          <span>· {{ porcentagem(a.conteudo.progresso) }} do conteúdo</span>
                        }
                      </span>
                    </span>
                  </label>
                </li>
              }
            </ul>
          </div>
        }
      </section>

      <section class="mt-6" aria-labelledby="pdi-checkins">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="pdi-checkins" class="sobretitulo">Check-ins</h3>
          <span class="text-[13px] font-semibold" [class.texto-alerta]="p.proximoCheckinEm < 0">Próximo: {{ textoDoCheckin(p.proximoCheckinEm).replace('check-in ', '') }}</span>
        </div>
        @if (!dados.doPainel()) {
        <form class="bloco-lider mt-3" (submit)="$event.preventDefault(); registrar()">
          <fieldset>
            <legend class="text-[14.5px] font-semibold">Como está indo?</legend>
            <div class="mt-2 grid grid-cols-3 gap-2">
              @for (h of opcoesDeHumor; track h) {
                <label class="humor" [class.humor-escolhido]="humor() === h">
                  <input type="radio" name="humor" class="sr-only" [value]="h" [checked]="humor() === h" (change)="humor.set(h)" />
                  <i class="block size-2.5 rounded-full" [style.background]="humores[h].cor" aria-hidden="true"></i>
                  {{ humores[h].rotulo }}
                </label>
              }
            </div>
          </fieldset>
          <label for="nota-checkin" class="mt-3 block text-[14.5px] font-semibold">O que combinaram</label>
          <textarea
            #campoNota
            id="nota-checkin"
            rows="2"
            class="mt-2 block w-full resize-y rounded-[14px] bg-white px-4 py-3 text-[16px] leading-snug ring-1 ring-linha outline-none focus:ring-2 focus:ring-abeto"
            placeholder="Ex.: foco na ação atrasada até o próximo check-in"
            [value]="nota()"
            (input)="nota.set(campoNota.value)"
          ></textarea>
          <button type="submit" class="botao-acao mt-3" [disabled]="!humor()">Registrar check-in</button>
        </form>
        }
        @if (p.checkins.length) {
          <ol class="linha-do-tempo mt-4">
            @for (c of p.checkins.slice(0, 4); track c.id) {
              <li>
                <i [style.background]="humores[c.humor].cor" aria-hidden="true"></i>
                <p class="text-[14px]"><strong class="font-semibold">{{ humores[c.humor].rotulo }}</strong> · {{ haQuanto(c.ha) }}{{ c.seu ? (dados.doPainel() ? ' · registrado pelo gestor' : ' · registrado por você') : '' }}</p>
                @if (c.nota) {
                  <p class="texto-apoio mt-0.5">{{ c.nota }}</p>
                }
              </li>
            }
          </ol>
        } @else if (dados.doPainel()) {
          <p class="texto-apoio mt-3">Nenhum check-in registrado ainda.</p>
        }
      </section>
    } @else {
      <section class="mt-5" aria-labelledby="pdi-montar">
        <h3 class="sobretitulo">PDI</h3>
        <div class="bloco-lider mt-3">
          <p id="pdi-montar" class="text-[16px] font-semibold">{{ primeiro() }} ainda não tem PDI</p>
          @if (dados.doPainel()) {
            <p class="texto-apoio mt-1">O gestor monta o PDI no Portal do Gestor, com um dos objetivos sugeridos.</p>
          } @else {
          <p class="texto-apoio mt-1">Escolha um objetivo. As ações e os prazos vêm prontos no modelo 70-20-10; ajustem juntos no próximo 1:1.</p>
          <fieldset class="mt-3">
            <legend class="sr-only">Objetivo do PDI</legend>
            <div class="space-y-2">
              @for (o of objetivos; track $index; let i = $index) {
                <label class="opcao-objetivo" [class.opcao-escolhida]="objetivo() === i">
                  <input type="radio" name="objetivo" class="caixa caixa-redonda" [checked]="objetivo() === i" (change)="objetivo.set(i)" />
                  <span>{{ o.objetivo }}</span>
                </label>
              }
            </div>
          </fieldset>
          <button type="button" class="botao-acao mt-4" [disabled]="objetivo() === null" (click)="montar()">Montar o PDI</button>
          }
        </div>
      </section>
    }

    @if (!dados.doPainel()) {
      <button type="button" class="botao-leve botao-pauta mt-5" (click)="dados.abrirPauta(l.e.lider.id)">
        <app-icone-dev nome="pauta" [tamanho]="18" /> Montar a pauta do 1:1
      </button>
    }

    @if (l.x.desafio; as d) {
      <section class="mt-6" aria-labelledby="pdi-desafio">
        <h3 id="pdi-desafio" class="sobretitulo">Desafio prático</h3>
        <div class="bloco-lider mt-3">
          <p class="text-[13px] text-abeto-2">{{ d.titulo.nome }}</p>
          <p class="mt-1 text-[15px] leading-snug font-semibold">{{ d.missao }}</p>
          @if (d.relato) {
            <blockquote class="relato-lider mt-3">{{ d.relato }}</blockquote>
          }
          <p class="mt-3 text-[13.5px]">
            @switch (d.estado) {
              @case ('aguardando') {
                <span class="font-semibold">Mandou o relato {{ haQuanto(d.enviadoHa) }} e espera a {{ dados.doPainel() ? 'validação do gestor' : 'sua validação' }}.</span>
              }
              @case ('validado') {
                <span class="font-semibold text-[#17714A]">Validado {{ haQuanto(d.validadoHa) }}.</span>
              }
              @case ('ajuste') {
                <span class="font-semibold">{{ dados.doPainel() ? 'O gestor pediu' : 'Você pediu' }} um ajuste {{ haQuanto(d.validadoHa) }}{{ d.comentario ? ': “' + d.comentario + '”' : '.' }}</span>
              }
              @default {
                <span class="text-abeto-2">Ainda não mandou o relato.</span>
              }
            }
          </p>
          @if (d.estado === 'aguardando' && !dados.doPainel()) {
            <div class="mt-3 flex flex-wrap gap-2">
              <button type="button" class="botao-acao" (click)="dados.decidirDesafio(l, 'validado', '')"><app-icone-dev nome="check" [tamanho]="17" [traco]="2.6" /> Validar</button>
              <button type="button" class="botao-leve" (click)="dados.decidirDesafio(l, 'ajuste', '')">Pedir ajuste</button>
            </div>
          }
        </div>
      </section>
    }

    @if (l.x.obrigatorias.length) {
      <section class="mt-6 mb-2" aria-labelledby="pdi-obrigatorias">
        <h3 id="pdi-obrigatorias" class="sobretitulo">Conteúdos obrigatórios</h3>
        <ul class="bloco-lider bloco-lista mt-3 divide-y divide-linha/70">
          @for (o of l.x.obrigatorias; track o.obrigatoria.titulo.id) {
            <li class="flex min-h-14 items-center justify-between gap-3 py-2">
              <span class="min-w-0">
                <span class="block text-[14.5px] leading-snug font-semibold">{{ o.obrigatoria.titulo.nome }}</span>
                <span class="block text-[12.5px] text-abeto-2">Prazo {{ o.obrigatoria.prazoEm >= 0 ? 'em ' + dataPorExtenso(o.obrigatoria.prazoEm) : 'vencido' }}{{ o.progresso && o.estado !== 'concluida' ? ' · ' + porcentagem(o.progresso) : '' }}</span>
              </span>
              <span class="pilula shrink-0" [style.color]="estadosNaObrigatoria[o.estado].texto" [style.background]="'var(--color-nevoa)'">{{ rotuloDoEstado(o.estado) }}</span>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class LiderPdiRh {
  readonly lider = input.required<LiderCompleto>();

  protected readonly dados = inject(DadosDaAba);
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly emQuanto = emQuanto;
  protected readonly dataPorExtenso = dataPorExtenso;
  protected readonly textoDoCheckin = textoDoCheckin;
  protected readonly humores = HUMORES;
  protected readonly tipos = TIPOS_DE_ACAO;
  protected readonly objetivos = OBJETIVOS;
  protected readonly estadosDoPdi = ESTADOS_DO_PDI;
  protected readonly estadosNaObrigatoria = ESTADOS_NA_OBRIGATORIA;
  protected readonly opcoesDeHumor: Humor[] = ['bem', 'atencao', 'travado'];

  protected readonly primeiro = computed(() => primeiroNome(this.lider().e.lider.nome));
  protected readonly humor = signal<Humor | null>(null);
  protected readonly nota = signal('');
  protected readonly objetivo = signal<number | null>(null);

  protected nomeDaCompetencia(id: Parameters<typeof competencia>[0]): string {
    return competencia(id).nome;
  }

  protected rotuloDoEstado(estado: keyof typeof ESTADOS_NA_OBRIGATORIA): string {
    return { atrasado: 'Atrasado', 'nao-comecou': 'Não começou', 'em-dia': 'Em dia', concluida: 'Concluído' }[estado];
  }

  protected registrar(): void {
    const humor = this.humor();
    if (!humor) return;
    this.dados.registrarCheckIn(this.lider().e.lider.id, humor, this.nota().trim());
    this.humor.set(null);
    this.nota.set('');
  }

  protected montar(): void {
    const objetivo = this.objetivo();
    if (objetivo !== null) this.dados.montarPdi(this.lider().e.lider.id, objetivo);
  }
}
