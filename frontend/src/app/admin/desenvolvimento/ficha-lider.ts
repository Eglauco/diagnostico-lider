import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LiderRh, numeroWhatsapp, primeiroNome } from '../dados-rh';
import { estiloFaixa } from '../../compartilhado/faixas';
import { linkWhatsapp, quando, whatsappLegivel } from '../../compartilhado/formatos';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { ConteudoDaFicha, FichaDoLider } from './ficha-modelos';

const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const DIA_ANO = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/**
 * A ficha do líder no painel do administrador, a primeira aba do painel dele na aba Desenvolvimento:
 * o contato (WhatsApp, ligar e e-mail, para quem acompanha e para a SDR), o resultado individual do
 * diagnóstico, quando há um, e o que ele já fez no Portal do Líder. Tudo de verdade, ao contrário do resto da aba.
 * Com espaço (o painel grande do computador e do tablet), o diagnóstico e o portal ficam lado a lado.
 */
@Component({
  selector: 'app-ficha-lider',
  imports: [RouterLink],
  host: { class: 'block' },
  styles: `
    :host {
      container-type: inline-size;
    }
    .ficha {
      margin-top: 20px;
      padding: 16px;
      border-radius: 24px;
      background: #fff;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-linha) 70%, transparent);
    }
    .sobre,
    .bloco-titulo {
      color: var(--color-abeto-2);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    .real {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      border-radius: 999px;
      background: #e2f2ea;
      color: #17714a;
      font-size: 12.5px;
      font-weight: 700;
    }
    .real i {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: #1f8a5b;
    }
    .contatos {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      gap: 8px;
    }
    .contato {
      display: flex;
      min-height: 64px;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 8px 4px;
      border-radius: 16px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px var(--color-linha);
      color: var(--color-abeto);
      font-size: 13.5px;
      font-weight: 600;
      transition:
        background-color 160ms,
        box-shadow 160ms;
    }
    .contato:hover {
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-abeto-3);
    }
    .contato-whatsapp,
    .contato-whatsapp:hover {
      box-shadow: none;
      color: #fff;
    }
    /* Verde escuro o bastante para o texto branco passar de 4,5:1 (o #1f9d5a fica em 3,5:1). */
    .contato-whatsapp {
      background: #17714a;
    }
    .contato-whatsapp:hover {
      background: #115c3b;
    }
    .contato:focus-visible,
    .link-seta:focus-visible,
    .tentar:focus-visible {
      outline: 2px solid var(--color-acao);
      outline-offset: 2px;
    }
    .ofertas {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-top: 12px;
      padding: 10px 12px;
      border-radius: 14px;
      background: #fbf0dc;
      color: #855300;
      font-size: 13px;
      line-height: 1.4;
    }
    .bloco {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid var(--color-linha);
    }
    .faixa {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 14px;
      font-weight: 700;
    }
    .faixa i {
      width: 8px;
      height: 8px;
      border-radius: 999px;
    }
    .dimensao {
      display: grid;
      min-height: 30px;
      grid-template-columns: minmax(0, 1fr) 64px 26px;
      align-items: center;
      gap: 10px;
      font-size: 13.5px;
    }
    @container (width >= 24rem) {
      .dimensao {
        grid-template-columns: minmax(0, 1fr) 96px 26px;
      }
    }
    /* Com espaço: o contato numa linha só e, embaixo, o diagnóstico e o portal lado a lado. */
    @container (width >= 36rem) {
      .ficha {
        padding: 20px 24px 24px;
      }
      .contato-linha {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        align-items: center;
        gap: 20px;
      }
      .contatos {
        grid-auto-columns: 112px;
      }
      .contato-linha > p {
        margin-top: 0;
      }
      .blocos.lado-a-lado {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        column-gap: 32px;
      }
    }
    .barra {
      display: block;
      height: 6px;
      overflow: hidden;
      border-radius: 999px;
      background: var(--color-nevoa);
    }
    .barra > span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--color-abeto);
    }
    .barra-concluida > span {
      background: #1f8a5b;
    }
    .feito {
      color: #17714a;
    }
    .fraca {
      margin-left: 6px;
      color: #855300;
      font-size: 12px;
      font-weight: 700;
    }
    .link-seta {
      display: inline-flex;
      min-height: 48px;
      align-items: center;
      gap: 6px;
      color: var(--color-abeto);
      font-size: 14.5px;
      font-weight: 600;
      text-decoration: underline;
      text-decoration-color: var(--color-linha);
      text-underline-offset: 4px;
    }
    .link-seta:hover {
      text-decoration-color: var(--color-abeto);
    }
    .conteudo + .conteudo {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid color-mix(in srgb, var(--color-linha) 70%, transparent);
    }
    .tentar {
      min-height: 48px;
      padding: 0 16px;
      border-radius: 999px;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      font-size: 14.5px;
      font-weight: 600;
    }
    .esqueleto {
      display: block;
      height: 12px;
      border-radius: 6px;
      background: var(--color-nevoa);
      animation: piscar 1.2s ease-in-out infinite alternate;
    }
    @keyframes piscar {
      to {
        opacity: 0.45;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .esqueleto {
        animation: none;
      }
    }
  `,
  template: `
    @let l = lider();
    <section class="ficha" [attr.aria-labelledby]="'ficha-titulo-' + l.id">
      <div class="flex items-center justify-between gap-3">
        <h3 [id]="'ficha-titulo-' + l.id" class="sobre">Ficha do painel</h3>
        <span class="real"><i aria-hidden="true"></i>Dados reais</span>
      </div>

      <!-- O contato: WhatsApp e ligar pelo número do cadastro; o e-mail é o de quem respondeu. -->
      <div class="contato-linha mt-3">
        <div class="contatos">
          @if (telefone(); as t) {
            <a
              class="contato contato-whatsapp"
              [href]="t.whatsapp"
              target="_blank"
              rel="noopener"
              [attr.aria-label]="'WhatsApp de ' + primeiro()"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9z"
                />
              </svg>
              WhatsApp
            </a>
            <a class="contato" [href]="t.ligar" [attr.aria-label]="'Ligar para ' + primeiro()">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path
                  d="M5 4h3.5l1.8 4.6-2.3 1.4a11 11 0 0 0 6 6l1.4-2.3L20 15.5V19a2 2 0 0 1-2.2 2A17 17 0 0 1 3 6.2 2 2 0 0 1 5 4z"
                  stroke-linejoin="round"
                />
              </svg>
              Ligar
            </a>
          }
          <a
            class="contato"
            [href]="'mailto:' + l.email"
            [attr.aria-label]="'E-mail para ' + primeiro()"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="14" rx="2.5" />
              <path d="m4 7 8 6 8-6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            E-mail
          </a>
        </div>
        <p class="mt-2.5 text-[14px] leading-snug break-words">
          @if (telefone(); as t) {
            <span class="block font-semibold tabular-nums select-all">{{ t.legivel }}</span>
          }
          <span class="block text-abeto-2 select-all">{{ l.email }}</span>
        </p>
      </div>
      <p class="ofertas">
        <svg
          class="mt-px shrink-0"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" stroke-linecap="round" />
        </svg>
        <span
          ><strong class="font-semibold">Ofertas ainda sem autorização.</strong> Hoje
          {{ primeiro() }} só autorizou o uso dos dados para
          {{ comDiagnostico ? 'gerar e enviar o diagnóstico' : 'o portal funcionar' }}.</span
        >
      </p>

      @if (ficha(); as f) {
        <div class="blocos" [class.lado-a-lado]="!!f.resultado">
          <!-- O diagnóstico: a faixa, a nota e cada dimensão (a mais fraca é o ponto de partida da conversa). -->
          @if (f.resultado; as r) {
          @let estilo = faixa();
          <div class="bloco">
            <h4 class="bloco-titulo">Diagnóstico</h4>
            <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p
                class="faixa"
                [style.background]="estilo?.suave ?? 'var(--color-nevoa)'"
                [style.color]="estilo?.texto ?? 'var(--color-abeto)'"
              >
                <i [style.background]="estilo?.cor ?? 'var(--color-abeto)'" aria-hidden="true"></i
                >{{ r.faixaTitulo }}
              </p>
              <p
                class="display text-[26px] leading-none font-bold tabular-nums"
                [attr.aria-label]="'Índice ' + r.pontuacao + ' de 100'"
              >
                {{ r.pontuacao
                }}<small class="ml-0.5 text-[13px] font-medium text-abeto-2">/100</small>
              </p>
            </div>
            <p class="mt-1.5 text-[13.5px] text-abeto-2">Respondeu em {{ dia(r.concluidoEm) }}</p>
            <ul class="mt-3" aria-label="Por dimensão, de 0 a 100">
              @for (d of r.dimensoes; track d.nome) {
                <li class="dimensao">
                  <span class="min-w-0 leading-tight">
                    {{ d.nome }}
                    @if (d.nome === maisFraca()) {
                      <span class="fraca">mais fraca</span>
                    }
                  </span>
                  <span class="barra" aria-hidden="true"
                    ><span [style.width.%]="d.pontuacao"></span
                  ></span>
                  <span class="text-right font-semibold tabular-nums">{{ d.pontuacao }}</span>
                </li>
              }
            </ul>
            <a class="link-seta mt-1" [routerLink]="['/administrador/diagnosticos', r.diagnostico]">
              Ver o diagnóstico completo
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </a>
          </div>
          }

          <!-- O Portal do Líder: a conta, o último acesso, onde parou em cada título e os interesses. -->
          <div class="bloco">
            <h4 class="bloco-titulo">Portal do Líder</h4>
            @if (f.portal; as p) {
              <p class="mt-2 text-[14px] leading-snug">
                Conta desde {{ dia(p.contaDesde) }}
                @if (ultimoSinal(); as u) {
                  <span class="text-abeto-2">
                    · último acesso {{ quando(u).toLocaleLowerCase('pt-BR') }}</span
                  >
                }
              </p>
              @if (p.conteudos.length) {
                <ul class="mt-3">
                  @for (c of p.conteudos; track c.nome) {
                    <li class="conteudo">
                      <div class="flex items-baseline justify-between gap-3">
                        <p class="min-w-0 text-[15px] leading-snug font-semibold">{{ c.nome }}</p>
                        <p
                          class="shrink-0 text-[13.5px] font-semibold tabular-nums"
                          [class.feito]="c.concluido"
                        >
                          {{ c.parte }}%
                        </p>
                      </div>
                      <span
                        class="barra mt-2"
                        [class.barra-concluida]="c.concluido"
                        role="progressbar"
                        [attr.aria-valuenow]="c.parte"
                        aria-valuemin="0"
                        aria-valuemax="100"
                        [attr.aria-label]="'Quanto fez de ' + c.nome"
                      >
                        <span [style.width.%]="c.parte"></span>
                      </span>
                      <p class="mt-1.5 text-[13px] leading-snug text-abeto-2">{{ ondeParou(c) }}</p>
                    </li>
                  }
                </ul>
              } @else {
                <p class="mt-2 text-[14px] text-abeto-2">Ainda não começou nenhum conteúdo.</p>
              }
              @if (p.naLista.length) {
                <p class="mt-3 text-[13.5px] leading-snug">
                  <strong class="font-semibold">Na Minha lista:</strong> {{ p.naLista.join(', ') }}
                </p>
              }
              @if (p.gostou.length) {
                <p class="mt-1.5 text-[13.5px] leading-snug">
                  <strong class="font-semibold">Gostou de:</strong> {{ p.gostou.join(', ') }}
                </p>
              }
            } @else {
              <p class="mt-2 text-[14px] leading-snug text-abeto-2">
                Ainda não criou a conta.
                {{
                  comDiagnostico
                    ? 'O acesso ao Portal do Líder está liberado desde que respondeu o diagnóstico.'
                    : 'Deixou o contato antes de o cadastro ser direto.'
                }}
              </p>
            }
          </div>
        </div>
      } @else if (erro()) {
        <div class="bloco" role="alert">
          <p class="text-[14px] leading-snug">
            Não deu para carregar a ficha de {{ primeiro() }} agora.
          </p>
          <button type="button" class="tentar mt-2" (click)="tentarDeNovo.emit()">
            Tentar de novo
          </button>
        </div>
      } @else if (carregando()) {
        <div class="bloco space-y-2.5" aria-busy="true">
          <span class="sr-only">Carregando a ficha…</span>
          <span class="esqueleto w-2/5"></span>
          <span class="esqueleto w-4/5"></span>
          <span class="esqueleto w-3/5"></span>
        </div>
      } @else {
        <p class="bloco text-[14px] text-abeto-2">
          Sem a ficha de {{ primeiro() }} agora.
        </p>
      }
    </section>
  `,
})
export class FichaLider {
  readonly lider = input.required<LiderRh>();
  readonly ficha = input<FichaDoLider | null>(null);
  readonly carregando = input(false);
  readonly erro = input(false);
  readonly tentarDeNovo = output<void>();

  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly quando = quando;
  protected readonly primeiro = computed(() => primeiroNome(this.lider().nome));
  protected readonly faixa = computed(() => estiloFaixa(this.ficha()?.resultado?.faixa));

  /** O WhatsApp do cadastro vira os dois botões: a conversa e a ligação (com o país, como o wa.me pede). */
  protected readonly telefone = computed(() => {
    const numero = numeroWhatsapp(this.lider().whatsapp);
    if (!numero) return null;
    const brasileiro = numero.startsWith('55') && (numero.length === 12 || numero.length === 13);
    return {
      whatsapp: linkWhatsapp(numero),
      ligar: `tel:+${numero}`,
      legivel: brasileiro ? whatsappLegivel(numero) : `+${numero}`,
    };
  });

  /**
   * O último acesso: o da conta muda ao entrar, não a cada aula. Vale o mais recente entre ele e a
   * última atividade (aula ou avaliação).
   */
  protected readonly ultimoSinal = computed(() => {
    const p = this.ficha()?.portal;
    if (!p) return null;
    const datas = [p.ultimoAcesso, ...p.conteudos.map((c) => c.quando)].filter(
      (d): d is string => !!d,
    );
    return datas.reduce<string | null>(
      (maior, d) => (!maior || Date.parse(d) > Date.parse(maior) ? d : maior),
      null,
    );
  });

  /** A dimensão com a menor nota (a primeira, no empate). */
  protected readonly maisFraca = computed(() => {
    const dimensoes = this.ficha()?.resultado?.dimensoes ?? [];
    return (
      dimensoes.reduce<{ nome: string; pontuacao: number } | null>(
        (menor, d) => (!menor || d.pontuacao < menor.pontuacao ? d : menor),
        null,
      )?.nome ?? null
    );
  });

  /** "1 de dez." (com o ano quando não é o corrente). */
  protected dia(iso: string): string {
    const data = new Date(iso);
    return (data.getFullYear() === new Date().getFullYear() ? DIA : DIA_ANO).format(data);
  }

  /**
   * "Trilha · Aula 3 de 6: O palco · Ontem, 10:05", "Palestra · Em andamento · Hoje, 09:12", "Trilha · Concluiu · 2 de dez., 18:40"
   * (no concluído, a data da conclusão: rever depois não muda; "· Última atividade ontem, 10:05" quando voltou a ele).
   */
  protected ondeParou(c: ConteudoDaFicha): string {
    const data = c.concluido ? (c.concluidoEm ?? c.quando) : c.quando;
    const em = data ? quando(data) : null;
    // Voltou ao concluído em outro dia (reviu): a última atividade também, que ordena a lista.
    const depois =
      c.concluido &&
      c.concluidoEm &&
      c.quando &&
      new Date(c.quando).toDateString() !== new Date(c.concluidoEm).toDateString()
        ? `Última atividade ${quando(c.quando).replace(/^(Hoje|Ontem)/, (dia) => dia.toLowerCase())}`
        : null;
    const onde = c.concluido
      ? 'Concluiu'
      : c.aulaNumero === 0
        ? 'Ainda não assistiu às aulas'
        : c.aulas <= 1
          ? 'Em andamento'
          : `Aula ${c.aulaNumero} de ${c.aulas}: ${c.aula}`;
    return [c.categoria, onde, em, depois].filter(Boolean).join(' · ');
  }
}
