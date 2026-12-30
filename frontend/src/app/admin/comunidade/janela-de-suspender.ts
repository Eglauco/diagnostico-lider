import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { REGRAS_DA_COMUNIDADE } from '../../compartilhado/regras-da-comunidade';
import { falhaDe, situacaoDe } from '../../portal/comunidade/falhas-da-comunidade';
import { motivoDe, MOTIVOS } from '../../portal/comunidade/motivos-da-denuncia';
import { campoRecusado } from '../campo-recusado';
import { seOFocoSumir } from '../suporte/foco';
import { JanelaDaCentral } from '../suporte/janela-da-central';
import { LIMITE_DA_EXPLICACAO } from './dados-do-painel-da-comunidade';
import { PainelDaComunidade } from './painel-da-comunidade';

let proxima = 0;

/**
 * Suspender a conta de alguém (POST /api/admin/comunidade/contas/{codigo}/suspender): o que acontece, a regra descumprida e a
 * explicação, que vai no e-mail da pessoa. Abre a partir de uma denúncia, com o motivo dela já escolhido, ou de quem foi
 * bloqueado. Se alguém da equipe chegou antes (409), a janela conta isso e nada é mandado de novo.
 */
@Component({
  selector: 'app-janela-de-suspender',
  imports: [JanelaDaCentral],
  styleUrls: ['../suporte/suporte.css', '../suporte/formulario-da-central.css'],
  styles: `
    .o-que-acontece {
      display: grid;
      gap: 8px;
      padding: 14px 16px 14px 34px;
      border-radius: 16px;
      background: var(--color-nevoa-2);
      font-size: 15px;
      line-height: 1.4;
      list-style: disc;
    }
    .o-que-acontece li::marker {
      color: var(--color-abeto-3);
    }
    .de-teste {
      margin-bottom: 12px;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--color-plato-suave);
      color: var(--tom-atencao);
      font-size: 14.5px;
      font-weight: 600;
      line-height: 1.4;
    }
    .ajuda.antes {
      margin: -4px 0 10px;
    }
    .exemplo {
      margin-top: 12px;
      padding: 12px 16px;
      border-radius: 16px;
      background: var(--color-nevoa-2);
      font-size: 14.5px;
      line-height: 1.45;
    }
    .exemplo strong {
      display: block;
      font-size: 13.5px;
    }
    summary {
      display: flex;
      min-height: 48px;
      align-items: center;
      border-radius: 12px;
      cursor: pointer;
      font-size: 15px;
      font-weight: 600;
      text-decoration: underline;
      text-decoration-color: var(--color-linha);
      text-underline-offset: 4px;
    }
    summary:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    /* O que não é de um campo fica junto dos botões: no fim do conteúdo, passaria fora da vista. */
    [pe] > .falha {
      margin: 0 0 12px;
    }
    .regras {
      display: grid;
      gap: 6px;
      padding-left: 26px;
      font-size: 14.5px;
      line-height: 1.4;
      list-style: decimal;
    }
  `,
  template: `
    <app-janela-da-central
      #janela
      [titulo]="
        jaEstava() ? 'Esta conta já está suspensa' : 'Suspender a conta de ' + primeiroNome()
      "
      [ocupada]="enviando()"
      [porSalvar]="porSalvar()"
      (fechou)="fechou.emit()"
    >
      <div role="status">
        @if (jaEstava()) {
          <p class="vazio">
            Alguém da equipe suspendeu a conta de {{ nome() }} antes de você. O que você escreveu
            não foi enviado: a explicação que vale está em Contas suspensas.
          </p>
        }
      </div>
      @if (!jaEstava()) {
        @if (teste()) {
          <p class="de-teste">
            Esta é uma conta de teste. A dos revisores das lojas não pode ser suspensa: a Apple e o
            Google entram com ela.
          </p>
        }
        <ul class="o-que-acontece">
          <li>{{ primeiroNome() }} sai de todos os aparelhos e não entra mais.</li>
          <li>O que publicou na comunidade some para todos.</li>
          <li>
            Se assina o plano pago, a cobrança para. Na App Store, só a própria pessoa cancela, e o
            e-mail ensina.
          </li>
          <li>
            {{
              teste()
                ? 'Nenhum e-mail sai: para uma conta de teste, a explicação fica só no painel.'
                : 'Recebe um e-mail com o motivo e a explicação, e pode pedir a revisão em até 30 dias.'
            }}
          </li>
          <li>Você pode desfazer depois, em Contas suspensas.</li>
        </ul>

        <label class="nome-do-campo" [for]="id + '-motivo'">Motivo</label>
        <select
          #qual
          class="linha"
          [id]="id + '-motivo'"
          [attr.aria-invalid]="falhaDoMotivo() ? true : null"
          [attr.aria-describedby]="falhaDoMotivo() ? id + '-motivo-falha' : null"
          (change)="motivo.set(qual.value); falhaDoMotivo.set(null)"
        >
          <option value="" disabled [selected]="!motivo()">Escolha o motivo</option>
          @for (m of motivos; track m.id) {
            <option [value]="m.id" [selected]="m.id === motivo()">{{ m.rotulo }}</option>
          }
        </select>
        @if (falhaDoMotivo(); as e) {
          <p class="falha" role="alert" [id]="id + '-motivo-falha'">{{ e }}</p>
        }

        <label class="nome-do-campo" [for]="id + '-explicacao'">Explicação</label>
        <p class="ajuda antes" [id]="id + '-explicacao-ajuda'">
          {{
            teste()
              ? 'Diga o que a pessoa fez e qual regra descumpriu.'
              : 'Vai no e-mail do jeito que você escrever. Diga o que a pessoa fez e qual regra descumpriu, sem contar quem denunciou nem quem bloqueou.'
          }}
        </p>
        <textarea
          #texto
          rows="5"
          autocapitalize="sentences"
          [id]="id + '-explicacao'"
          [attr.maxlength]="limite"
          [value]="explicacao()"
          [attr.aria-invalid]="falhaDaExplicacao() ? true : null"
          [attr.aria-describedby]="
            (falhaDaExplicacao() ? id + '-explicacao-falha ' : '') +
            (id + '-explicacao-ajuda ' + id + '-explicacao-conta')
          "
          (input)="explicacao.set(texto.value); falhaDaExplicacao.set(null)"
        ></textarea>
        @if (falhaDaExplicacao(); as e) {
          <p class="falha" role="alert" [id]="id + '-explicacao-falha'">{{ e }}</p>
        }
        <p class="ajuda" [id]="id + '-explicacao-conta'">
          {{ numero(explicacao().length) }} de {{ numero(limite) }} caracteres
        </p>
        <p class="exemplo">
          <strong>Um exemplo</strong>
          Você publicou três vezes a venda da sua consultoria, mesmo depois que o primeiro post foi
          removido. Isso descumpre a regra 7 da comunidade: golpe, spam, venda, recrutamento e
          divulgação de apostas.
        </p>
        <details>
          <summary>Ver as regras da comunidade</summary>
          <ol class="regras">
            @for (r of regras; track $index) {
              <li>{{ r }}</li>
            }
          </ol>
        </details>
      }
      <div pe>
        @if (falha(); as f) {
          <p class="falha" role="alert">{{ f }}</p>
        }
        <div class="botoes">
          @if (jaEstava()) {
            <button type="button" class="botao-mesa forte grande" data-fim (click)="fechar()">
              Fechar
            </button>
          } @else {
            <button
              type="button"
              class="botao-mesa forte grande"
              [attr.aria-busy]="enviando() || null"
              (click)="suspender()"
            >
              {{ enviando() ? 'Suspendendo…' : 'Suspender a conta' }}
            </button>
            <button
              type="button"
              class="botao-mesa grande"
              [disabled]="enviando()"
              (click)="janela.desistir($event)"
            >
              Cancelar
            </button>
          }
        </div>
      </div>
    </app-janela-da-central>
  `,
})
export class JanelaDeSuspender {
  private readonly painel = inject(PainelDaComunidade);
  private readonly aJanela = viewChild.required(JanelaDaCentral);
  private readonly seOFocoSumir = seOFocoSumir();

  readonly codigo = input.required<string>();
  readonly nome = input.required<string>();
  /** O motivo da denúncia que levou até aqui. */
  readonly motivoInicial = input('');
  readonly teste = input(false);
  readonly fechou = output();

  protected readonly id = `suspender-conta-${proxima++}`;
  protected readonly numero = numero;
  protected readonly limite = LIMITE_DA_EXPLICACAO;
  protected readonly motivos = MOTIVOS;
  protected readonly regras = REGRAS_DA_COMUNIDADE.proibido;

  protected readonly primeiroNome = computed(() => this.nome().split(' ')[0]);
  private readonly jaVinhaEscolhido = computed(() => motivoDe(this.motivoInicial())?.id ?? '');
  protected readonly motivo = linkedSignal<string>(() => this.jaVinhaEscolhido());
  protected readonly explicacao = signal('');
  protected readonly enviando = signal(false);
  /** Alguém da equipe suspendeu enquanto esta janela estava aberta. */
  protected readonly jaEstava = signal(false);
  protected readonly falhaDoMotivo = signal<string | null>(null);
  protected readonly falhaDaExplicacao = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);
  protected readonly porSalvar = computed(
    () =>
      !this.jaEstava() && (!!this.explicacao().trim() || this.motivo() !== this.jaVinhaEscolhido()),
  );

  protected async suspender(): Promise<void> {
    if (this.enviando()) return;
    this.falha.set(null);
    if (!this.conferir()) {
      this.aJanela().mostrarAFalha();
      return;
    }
    this.enviando.set(true);
    try {
      await this.painel.suspender(this.codigo(), this.motivo(), this.explicacao().trim());
      this.fechar();
    } catch (e) {
      this.recusou(e);
    } finally {
      this.enviando.set(false);
    }
  }

  protected fechar(): void {
    this.aJanela().fechar();
  }

  private conferir(): boolean {
    this.falhaDoMotivo.set(this.motivo() ? null : 'Escolha o motivo.');
    this.falhaDaExplicacao.set(
      this.explicacao().trim()
        ? null
        : this.teste()
          ? 'Escreva o que a pessoa fez.'
          : 'Escreva o que a pessoa fez: ela recebe esta explicação por e-mail.',
    );
    return !this.falhaDoMotivo() && !this.falhaDaExplicacao();
  }

  private recusou(erro: unknown): void {
    if (situacaoDe(erro) === 409) {
      this.painel.mudouASuspensao(this.codigo(), true);
      this.jaEstava.set(true);
      this.seOFocoSumir('[data-fim]');
      return;
    }
    const campo = campoRecusado(erro);
    const frase = falhaDe(
      erro,
      'Não deu para suspender a conta. Confira a internet e tente de novo.',
      campo ?? undefined,
    );
    if (campo === 'explicacao') this.falhaDaExplicacao.set(frase);
    else if (campo === 'motivo') this.falhaDoMotivo.set(frase);
    else {
      this.falha.set(frase);
      return;
    }
    this.aJanela().mostrarAFalha();
  }
}
