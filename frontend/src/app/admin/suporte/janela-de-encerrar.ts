import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { CentralDoSuporte, juntar } from './central-do-suporte';
import { primeiroNome } from './contas-do-suporte';
import type { ConversaAberta } from './conversa-aberta';
import { LIMITES } from './dados-do-suporte';
import { seOFocoSumir } from './foco';
import { JanelaDaCentral } from './janela-da-central';
import type { ComoEncerrar } from './suporte-api';

/** O que o líder escreve com a janela aberta só conta como visto depois deste tempo na tela (ms). */
const PARA_LER = 1_000;

/** Encerrar: como terminou e, se a pessoa quiser, uma última mensagem. O líder avalia e pode voltar por 7 dias. */
@Component({
  selector: 'app-janela-de-encerrar',
  imports: [JanelaDaCentral],
  styleUrls: ['./suporte.css', './formulario-da-central.css'],
  styles: `
    .escreveu {
      max-height: 11rem;
      margin-bottom: 18px;
      overflow-y: auto;
      padding: 12px 16px 14px;
      border-radius: 16px;
      background: var(--color-plato-suave);
      font-size: 15px;
      line-height: 1.45;
    }
    .escreveu strong {
      display: block;
      color: var(--tom-atencao);
      font-size: 14px;
    }
    .escreveu p {
      margin-top: 4px;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
  `,
  template: `
    <app-janela-da-central
      [titulo]="acabou() ? 'Este atendimento já encerrou' : 'Encerrar o atendimento'"
      [ocupada]="!!conversa().fazendo()"
      (fechou)="fechada()"
    >
      <div role="status">
        @if (acabou()) {
          <p class="vazio">
            {{ comoAcabou() }}
            @if (texto().trim()) {
              A sua última mensagem não foi enviada. Se você voltar a falar, o texto já está no
              campo.
            }
          </p>
        } @else if (escreveu().length) {
          <div class="escreveu">
            <strong>{{ nome() }} acabou de escrever</strong>
            @for (m of escreveu(); track m.seq) {
              <!-- prettier-ignore -->
              <p>{{ m.texto ?? 'Mandou uma imagem.' }}</p>
            }
          </div>
        }
      </div>
      @if (!acabou()) {
        <fieldset>
          <legend>Como terminou?</legend>
          @for (o of opcoes(); track o.id) {
            <label class="escolha">
              <input
                type="radio"
                name="como-encerrar"
                [checked]="como() === o.id"
                (change)="como.set(o.id)"
              />
              <span>
                {{ o.nome }}
                <small>{{ o.explica }}</small>
              </span>
            </label>
          }
        </fieldset>
        <label class="nome-do-campo" for="ultima-mensagem"
          >Uma última mensagem <small>Opcional</small></label
        >
        <textarea
          id="ultima-mensagem"
          rows="3"
          autocapitalize="sentences"
          [attr.maxlength]="limite"
          [value]="texto()"
          (input)="conversa().despedida.set($any($event.target).value)"
        ></textarea>
        <p class="ajuda">
          {{ nome() }} avalia o atendimento e pode continuar a conversa pelos próximos
          {{ dias }} dias.
        </p>
      }
      @if (falha(); as f) {
        <p class="falha" role="alert">{{ f }}</p>
      }
      <div pe class="botoes">
        @if (acabou()) {
          <button type="button" class="botao-mesa forte grande" data-fim (click)="fechar()">
            Fechar
          </button>
        } @else {
          <button
            type="button"
            class="botao-mesa forte grande"
            [attr.aria-busy]="conversa().fazendo() === 'encerrar'"
            [disabled]="!!conversa().fazendo() || como() === null"
            (click)="encerrar()"
          >
            {{
              conversa().fazendo() === 'encerrar'
                ? 'Encerrando…'
                : escreveu().length
                  ? 'Encerrar mesmo assim'
                  : 'Encerrar atendimento'
            }}
          </button>
          @if (!perguntou()) {
            <button
              type="button"
              class="botao-mesa grande"
              [disabled]="!!conversa().fazendo()"
              (click)="perguntar()"
            >
              Perguntar se resolveu
            </button>
          }
        }
      </div>
    </app-janela-da-central>
  `,
})
export class JanelaDeEncerrar {
  private readonly central = inject(CentralDoSuporte);
  private readonly janela = viewChild.required(JanelaDaCentral);
  private readonly seOFocoSumir = seOFocoSumir();

  readonly conversa = input.required<ConversaAberta>();
  /** O que já vem marcado. */
  readonly inicio = input<ComoEncerrar>('resolvido');
  /** O líder já passou do tempo de responder. */
  readonly podePorInatividade = input(false);
  readonly fechou = output();

  protected readonly limite = LIMITES.texto;
  protected readonly dias = LIMITES.reabrirDias;
  protected readonly texto = computed(() => this.conversa().despedida());
  protected readonly falha = signal<string | null>(null);
  protected readonly nome = computed(() =>
    primeiroNome(this.conversa().dados()?.resumo.nome ?? 'O líder'),
  );
  protected readonly perguntou = computed(() => this.conversa().dados()?.resumo.perguntou ?? false);
  protected readonly opcoes = computed(() => {
    const lista: { id: ComoEncerrar; nome: string; explica: string }[] = [
      { id: 'resolvido', nome: 'Foi resolvido', explica: 'O líder conseguiu o que precisava.' },
      {
        id: 'nao-resolvido',
        nome: 'Não foi resolvido',
        explica: 'Falta algo que o Suporte não consegue fazer agora.',
      },
    ];
    if (this.podePorInatividade()) {
      lista.push({
        id: 'inatividade',
        nome: 'O líder parou de responder',
        explica: 'A conversa mostra que encerramos por falta de resposta.',
      });
    }
    return lista;
  });
  /** Nula: era por inatividade, e o líder voltou a escrever. A pessoa escolhe de novo. */
  protected readonly como = linkedSignal<readonly ComoEncerrar[], ComoEncerrar | null>({
    source: () => this.opcoes().map((o) => o.id),
    computation: (ids, antes) => {
      const quer = antes ? antes.value : this.inicio();
      return quer !== null && ids.includes(quer) ? quer : null;
    },
  });
  /** A mesma enquanto o texto não muda: repetir não manda a despedida duas vezes. */
  private readonly chave = linkedSignal({
    source: this.texto,
    computation: () => crypto.randomUUID(),
  });

  /** Alguém encerrou (o líder, o tempo ou outra aba) enquanto a janela estava aberta. */
  protected readonly acabou = computed(
    () => this.conversa().dados()?.resumo.situacao === 'encerrado',
  );
  protected readonly comoAcabou = computed(() => {
    const quem = this.conversa().dados()?.detalhes.encerradoPor;
    if (quem === 'líder') return `${this.nome()} encerrou antes de você.`;
    return quem === 'sistema' ? 'O tempo de resposta do líder acabou.' : 'Não falta fazer nada.';
  });

  /** A última mensagem que a conversa tinha quando a janela abriu. */
  private readonly aoAbrir = linkedSignal({
    source: this.conversa,
    computation: (c) => untracked(() => c.ultima),
  });
  /** O que o líder escreveu depois: a conversa está atrás da janela, então aparece aqui. */
  protected readonly escreveu = computed(() => this.conversa().doLiderDepoisDe(this.aoAbrir()));
  /** Até onde a pessoa já teve tempo de ler. O servidor não encerra por cima de uma mensagem que ela não viu. */
  private readonly lidaAte = linkedSignal(() => this.aoAbrir());

  constructor() {
    effect((onCleanup) => {
      const ultima = this.escreveu().at(-1);
      if (!ultima) return;
      const espera = setTimeout(() => this.lidaAte.set(ultima.seq), PARA_LER);
      onCleanup(() => clearTimeout(espera));
    });
    effect(() => {
      if (this.acabou()) this.seOFocoSumir('[data-fim]');
    });
  }

  protected async encerrar(): Promise<void> {
    const como = this.como();
    if (como === null) return;
    const c = this.conversa();
    this.falha.set(null);
    this.terminar(
      c,
      await this.central.encerrar(c, como, this.texto(), this.chave(), this.lidaAte()),
    );
  }

  /** O que está escrito sai antes da pergunta: senão, ficaria para trás nesta janela. */
  protected async perguntar(): Promise<void> {
    const c = this.conversa();
    this.falha.set(null);
    if (this.texto().trim()) {
      const falha = await this.central.dizer(c, this.texto(), this.chave());
      if (falha) {
        this.falha.set(falha);
        return;
      }
      c.despedida.set('');
    }
    this.terminar(c, await this.central.agir(c, 'perguntar'));
  }

  private terminar(c: ConversaAberta, falha: string | null): void {
    // A janela já conta que acabou, e por quê.
    this.falha.set(this.acabou() ? null : falha);
    if (falha) return;
    c.despedida.set('');
    this.fechar();
  }

  protected fechar(): void {
    this.janela().fechar();
  }

  /** Encerrou antes de a última mensagem sair: ela vira o rascunho de quem voltar a falar. */
  protected fechada(): void {
    const c = this.conversa();
    if (this.acabou()) {
      this.central.guardarRascunho(c.id, juntar(c.despedida(), this.central.rascunho(c.id)));
      c.despedida.set('');
    }
    this.fechou.emit();
  }
}
