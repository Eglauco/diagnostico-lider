import { Component, inject, input, signal } from '@angular/core';

import { Icone } from '../../portal/icone';
import type { Ajustes, MudancaGeral } from './dados-do-suporte';
import { seOFocoSumir } from './foco';
import { Interruptor } from './interruptor';
import { OsAjustes } from './os-ajustes';
import { ValeAoEscolher } from './vale-ao-escolher';

type Regra =
  | 'lembrarEm'
  | 'podeEncerrarEm'
  | 'encerraSozinhoEm'
  | 'porPessoa'
  | 'guardaDaConversa'
  | 'guardaDasImagens';

interface Campo {
  id: Regra;
  nome: string;
  explica: string;
  /** As opções; o valor de agora entra na lista mesmo que não esteja nela. */
  opcoes: number[];
  dizer: (n: number) => string;
}

const TEMPOS: Campo[] = [
  {
    id: 'lembrarEm',
    nome: 'Lembrar o líder',
    explica: 'Se ele não responde, recebe um aviso no celular dizendo que a equipe está esperando.',
    opcoes: [2, 3, 5, 10, 15, 30, 60],
    dizer: (n) => `Depois de ${tempo(n)}`,
  },
  {
    id: 'podeEncerrarEm',
    nome: 'Poder encerrar por falta de resposta',
    explica: 'A partir daí aparece “Encerrar por inatividade” para quem atende.',
    opcoes: [5, 10, 15, 20, 30, 60, 120],
    dizer: (n) => `Depois de ${tempo(n)}`,
  },
  {
    id: 'encerraSozinhoEm',
    nome: 'Encerrar sozinho',
    explica:
      'Quando a vez é do líder e ele não volta. Ele é avisado 1 hora antes e pode continuar a conversa por 7 dias.',
    opcoes: [0, 240, 720, 1440, 2880, 4320, 10_080],
    dizer: (n) => (n ? `Depois de ${tempo(n)}` : 'Nunca'),
  },
  {
    id: 'porPessoa',
    nome: 'Conversas ao mesmo tempo',
    explica: 'Por pessoa que atende. Entra na conta do tempo de espera que o líder vê.',
    opcoes: [1, 2, 3, 4, 5, 6, 8, 10],
    dizer: (n) => (n === 1 ? '1 conversa' : `${n} conversas`),
  },
];
const GUARDAS: Campo[] = [
  {
    id: 'guardaDaConversa',
    nome: 'A conversa e o registro',
    explica: 'O texto, as notas e cada passo do atendimento.',
    opcoes: [6, 12, 24, 36, 60, 120],
    dizer: (n) => `Por ${meses(n)}`,
  },
  {
    id: 'guardaDasImagens',
    nome: 'As imagens',
    explica: 'Os prints costumam ter dados pessoais: guarde só o necessário.',
    opcoes: [1, 3, 6, 12, 24, 60],
    dizer: (n) => `Por ${meses(n)}`,
  },
];

/** 5: "5 minutos"; 120: "2 horas"; 2880: "2 dias". */
function tempo(minutos: number): string {
  const [n, um, muitos] =
    minutos % 1440 === 0
      ? [minutos / 1440, 'dia', 'dias']
      : minutos % 60 === 0
        ? [minutos / 60, 'hora', 'horas']
        : [minutos, 'minuto', 'minutos'];
  return `${n} ${n === 1 ? um : muitos}`;
}

/** 60: "5 anos"; 6: "6 meses"; 18: "1 ano e 6 meses". Como o servidor escreve ao líder (FrasesDoSuporte.prazo). */
function meses(n: number): string {
  const anos = Math.floor(n / 12);
  const resto = n % 12;
  const partes = [
    anos ? `${anos} ${anos === 1 ? 'ano' : 'anos'}` : '',
    resto ? `${resto} ${resto === 1 ? 'mês' : 'meses'}` : '',
  ];
  return partes.filter(Boolean).join(' e ');
}

/** Os tempos da conversa, os e-mails e por quanto tempo tudo fica guardado. Cada escolha grava na hora. */
@Component({
  selector: 'app-ajuste-das-regras',
  imports: [Icone, Interruptor, ValeAoEscolher],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  styles: `
    .regra {
      display: grid;
      gap: 8px 24px;
      padding: 14px 0;
      border-top: 1px solid var(--color-linha);
    }
    .regras {
      margin-top: 14px;
    }
    .regra label {
      font-size: 15.5px;
      font-weight: 600;
      line-height: 1.35;
    }
    .regra p {
      margin-top: 2px;
      color: var(--color-abeto-2);
      font-size: 14px;
      line-height: 1.45;
    }
    .regra .teclas {
      font-size: 13.5px;
    }
    .regra .falha,
    .regra .gravado {
      margin-top: 6px;
    }
    .regra .falha {
      color: var(--tom-urgente);
    }
    .regra p.gravado {
      color: var(--tom-bom);
    }
    .cuidado {
      margin-top: 4px;
      padding: 16px;
      border-radius: 18px;
      background: var(--color-travada-suave);
      font-size: 15px;
      line-height: 1.5;
    }
    .cuidado .acoes {
      margin-top: 12px;
    }
    @media (width >= 40rem) {
      .regra {
        grid-template-columns: minmax(0, 1fr) 15rem;
        align-items: center;
      }
      .cuidado {
        grid-column: 1 / -1;
      }
    }
  `,
  template: `
    @for (g of grupos; track g.id) {
      <section class="quadro" [attr.aria-labelledby]="'ajuste-' + g.id">
        <h3 [id]="'ajuste-' + g.id">{{ g.nome }}</h3>
        <p class="explica">{{ g.explica }}</p>
        <div class="regras">
          @for (c of g.campos; track c.id) {
            <div class="regra">
              <div>
                <label [for]="'regra-' + c.id">{{ c.nome }}</label>
                <p>{{ c.explica }}</p>
                @if (a.falha(c.id, c.id) ?? a.falha(c.id); as e) {
                  <p class="falha" role="alert">{{ e }}</p>
                } @else if (a.gravado() === c.id) {
                  <p class="gravado" role="status"><app-icone nome="ok" [tamanho]="17" />Salvo</p>
                }
              </div>
              <div>
                <select
                  #lista="valeAoEscolher"
                  class="linha"
                  [id]="'regra-' + c.id"
                  [appValeAoEscolher]="mostrado(c)"
                  (escolheu)="escolher(c, +$event, lista)"
                >
                  @for (n of opcoes(c); track n) {
                    <option [value]="n" [selected]="n === mostrado(c)">{{ c.dizer(n) }}</option>
                  }
                </select>
                @if (lista.esperando()) {
                  <p class="teclas" role="status">Enter salva, Esc volta.</p>
                }
              </div>
              @if (pedida(); as p) {
                @if (p.campo.id === c.id) {
                  <div class="cuidado" role="alert">
                    <strong>Guardar por menos tempo apaga o que já passou do prazo.</strong>
                    Na próxima madrugada,
                    {{
                      c.id === 'guardaDaConversa'
                        ? 'os atendimentos'
                        : 'as imagens dos atendimentos'
                    }}
                    encerrados há mais de {{ prazo(p.valor) }} saem de vez, sem volta.
                    <div class="acoes">
                      <button
                        type="button"
                        class="botao-mesa perigo"
                        [attr.aria-disabled]="a.gravando() === c.id || null"
                        (click)="confirmar()"
                      >
                        Guardar por {{ prazo(p.valor) }}
                      </button>
                      <button type="button" class="botao-mesa" (click)="desistir()">
                        Deixar como está
                      </button>
                    </div>
                  </div>
                }
              }
            </div>
          }
        </div>
      </section>
      @if (g.id === 'tempos') {
        <section class="quadro" aria-labelledby="ajuste-emails">
          <h3 id="ajuste-emails">E-mails</h3>
          <p class="explica">
            Quem tem o app recebe o aviso no celular na hora. O e-mail é para quem não viu.
          </p>
          <app-interruptor
            nome="Avisar o líder por e-mail"
            ajuda="Se ele ficar 10 minutos sem ler a resposta. O e-mail não leva o texto da conversa, só o botão para abrir."
            [ligado]="t().geral.emailAoLider"
            [ocupado]="a.gravando() === 'emails'"
            (mudou)="ligar('emailAoLider', $event)"
          />
          <app-interruptor
            nome="Avisar a equipe por e-mail"
            ajuda="Quando um líder espera e ninguém está disponível, ou quando a fila toca por 10 minutos e ninguém assume."
            [ligado]="t().geral.emailAEquipe"
            [ocupado]="a.gravando() === 'emails'"
            (mudou)="ligar('emailAEquipe', $event)"
          />
          @if (a.falha('emails'); as e) {
            <p class="falha" role="alert">{{ e }}</p>
          }
        </section>
      }
    }
  `,
})
export class AjusteDasRegras {
  protected readonly a = inject(OsAjustes);
  private readonly focar = seOFocoSumir();
  readonly t = input.required<Ajustes>();

  protected readonly prazo = meses;
  protected readonly grupos = [
    {
      id: 'tempos',
      nome: 'Tempos da conversa',
      explica: 'Contam só enquanto a vez é do líder. Quem espera a equipe nunca perde a conversa.',
      campos: TEMPOS,
    },
    {
      id: 'guarda',
      nome: 'Por quanto tempo guardar',
      explica:
        'Conta a partir do encerramento. O líder lê esses prazos antes de escrever. Se ele excluir a conta, a conversa sai na hora e ficam só os números, sem o nome.',
      campos: GUARDAS,
    },
  ];
  /** Um prazo menor, que apaga: só vale depois de confirmar. */
  protected readonly pedida = signal<{ campo: Campo; valor: number } | null>(null);

  protected valor(c: Campo): number {
    return this.t().geral[c.id];
  }

  /** O que a lista mostra: o que vale, ou o prazo menor que espera a confirmação. */
  protected mostrado(c: Campo): number {
    const p = this.pedida();
    return p?.campo.id === c.id ? p.valor : this.valor(c);
  }

  protected opcoes(c: Campo): number[] {
    const agora = this.valor(c);
    if (c.opcoes.includes(agora)) return c.opcoes;
    return [...c.opcoes, agora].sort((x, y) => x - y);
  }

  protected async escolher(c: Campo, valor: number, lista: ValeAoEscolher): Promise<void> {
    this.pedida.set(null);
    this.a.semFalha();
    if (valor === this.valor(c)) return;
    if (this.apaga(c, valor)) {
      this.pedida.set({ campo: c, valor });
      return;
    }
    if (await this.gravar(c, valor)) return;
    if (this.a.conflito(c.id)) {
      // Outra pessoa aumentou o prazo com esta tela aberta: o que parecia guardar por mais tempo agora apaga.
      await this.a.ler();
      if (this.apaga(c, valor)) {
        this.a.semFalha();
        this.pedida.set({ campo: c, valor });
        return;
      }
    }
    lista.voltar();
  }

  protected async confirmar(): Promise<void> {
    const p = this.pedida();
    if (!p) return;
    await this.gravar(p.campo, p.valor, true);
    this.desistir();
  }

  protected desistir(): void {
    const c = this.pedida()?.campo;
    this.pedida.set(null);
    this.focar(`#regra-${c?.id}`);
  }

  protected ligar(qual: 'emailAoLider' | 'emailAEquipe', sim: boolean): void {
    void this.a.gravar('emails', (api) => api.geral({ [qual]: sim }));
  }

  /** Um prazo de guarda menor do que o que vale. */
  private apaga(c: Campo, valor: number): boolean {
    return c.id.startsWith('guarda') && valor < this.valor(c);
  }

  private gravar(c: Campo, valor: number, apagaAntes = false): Promise<boolean> {
    const mudanca: MudancaGeral = { [c.id]: valor, ...(apagaAntes && { apagaAntes }) };
    return this.a.gravar(c.id, (api) => api.geral(mudanca), true);
  }
}
