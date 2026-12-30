import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { SITE } from '../../compartilhado/enderecos';
import { diaDoPlano, proximaCobranca, reais } from '../../compartilhado/planos';
import { falhaDe, situacaoDe } from '../comunidade/falhas-da-comunidade';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { Janela } from '../mensagens/janela';
import { Plano, PlanosDoPortal, Preco } from './planos-do-portal';

const DIA = 86_400_000;

/**
 * A revisão antes de pagar: em qual conta o plano abre, quanto, quando é a próxima cobrança, como cancelar e como desistir, e a caixa (que
 * nasce vazia) que autoriza a cobrança automática. Só com ela marcada se vai para a página do pagamento, e o servidor guarda a frase que a
 * pessoa aceitou.
 */
@Component({
  selector: 'app-assinar-dialogo',
  imports: [Icone, Janela],
  template: `
    <app-janela titulo="Confira antes de pagar" [ocupada]="ocupada()" (fechou)="fechou.emit()">
      <dl>
        <div>
          <dt>Plano</dt>
          <dd>{{ plano().nome }}</dd>
        </div>
        <div>
          <dt>Sua conta</dt>
          <dd>
            <span class="email">{{ conta.pessoa()?.email }}</span>
            <small
              >O {{ plano().nome }} abre nesta conta. Entre com este mesmo e-mail no computador, no
              iPhone ou no Android.</small
            >
          </dd>
        </div>
        <div>
          <dt>Hoje</dt>
          <dd>{{ valor() }}</dd>
        </div>
        <div>
          <dt>Depois</dt>
          <dd>
            {{ valor() }} {{ mensal() ? 'todo mês' : 'todo ano' }}, a partir de {{ proxima() }}
          </dd>
        </div>
        <div>
          <dt>Para cancelar</dt>
          <dd>Em Meu plano, quando quiser, sem multa</dd>
        </div>
        <div>
          <dt>Se você se arrepender</dt>
          <dd>Desista até {{ desiste() }} e o valor volta inteiro</dd>
        </div>
      </dl>

      <label class="aceite" [class.faltou]="faltou()">
        <input
          id="aceite-da-cobranca"
          type="checkbox"
          [checked]="aceitou()"
          [disabled]="ocupada()"
          [attr.aria-invalid]="faltou() || null"
          [attr.aria-describedby]="faltou() ? 'aceite-faltou' : null"
          (change)="marcou($any($event.target).checked)"
        />
        <span class="caixa" aria-hidden="true"
          ><app-icone nome="ok" [tamanho]="18" [espessura]="3"
        /></span>
        <span>{{ preco().autorizacao }}</span>
      </label>
      @if (faltou()) {
        <p id="aceite-faltou" class="erro" role="alert">Marque a caixa para continuar.</p>
      }
      <p class="miudo">
        Ao continuar, valem os
        <a [href]="site + '/termos'" target="_blank" rel="noopener"
          >Termos de uso<span class="sr-only"> (abre em outra aba)</span></a
        >.
        @if (provedor(); as p) {
          O pagamento é na página do {{ p }}, e você volta para cá em seguida.
        }
      </p>

      <div pe>
        @if (falha()) {
          <p class="erro" role="alert">{{ falha() }}</p>
        }
        <button type="button" class="m-botao m-ouro" [disabled]="ocupada()" (click)="pagar()">
          {{
            conferindo()
              ? 'Conferindo o pagamento…'
              : indo()
                ? 'Abrindo o pagamento…'
                : 'Ir para o pagamento'
          }}
        </button>
      </div>
    </app-janela>
  `,
  styleUrls: ['../mensagens/mensagens-base.css', './assinar-dialogo.css'],
})
export class AssinarDialogo {
  readonly preco = input.required<Preco>();
  readonly plano = input.required<Plano>();
  readonly provedor = input<string | null>(null);
  readonly conteudo = input<string | null>(null);
  /** A página pergunta se o pagamento passou: a janela espera a resposta. */
  readonly conferindo = input(false);
  readonly fechou = output<void>();
  /** Saiu para pagar e voltou pelo botão do navegador, que traz a janela como ela estava. */
  readonly voltou = output<void>();
  /** O preço mudou enquanto a pessoa lia: a página busca o novo. */
  readonly precoMudou = output<void>();

  private readonly planos = inject(PlanosDoPortal);
  protected readonly conta = inject(ContaPortal);
  private readonly documento = inject(DOCUMENT);
  private readonly janela = viewChild.required(Janela);
  protected readonly site = SITE;

  protected readonly aceitou = signal(false);
  protected readonly faltou = signal(false);
  protected readonly indo = signal(false);
  protected readonly ocupada = computed(() => this.indo() || this.conferindo());
  protected readonly falha = signal('');

  protected readonly mensal = computed(() => this.preco().periodo === 'MENSAL');
  protected readonly valor = computed(() => reais(this.preco().centavos));
  protected readonly proxima = computed(() => diaDoPlano(proximaCobranca(this.preco().periodo)));
  protected readonly desiste = computed(() => diaDoPlano(new Date(Date.now() + 7 * DIA)));

  constructor() {
    const navegador = this.documento.defaultView!;
    const voltou = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      this.indo.set(false);
      this.voltou.emit();
    };
    navegador.addEventListener('pageshow', voltou);
    inject(DestroyRef).onDestroy(() => navegador.removeEventListener('pageshow', voltou));
  }

  protected marcou(marcada: boolean): void {
    this.aceitou.set(marcada);
    if (marcada) this.faltou.set(false);
  }

  /** Um toque só: o botão espera a página do pagamento abrir. */
  protected async pagar(): Promise<void> {
    if (this.ocupada()) return;
    if (!this.aceitou()) {
      this.faltou.set(true);
      this.janela().irPara('#aceite-da-cobranca');
      return;
    }
    this.indo.set(true);
    this.falha.set('');
    try {
      const endereco = await this.planos.assinar(this.preco(), this.conteudo());
      this.documento.defaultView?.location.assign(endereco);
    } catch (erro) {
      this.falha.set(falhaDe(erro, 'Não deu para abrir o pagamento agora. Tente de novo.'));
      this.indo.set(false);
      if (situacaoDe(erro) !== 409) return;
      // O preço mudou, ou a pessoa já assinou em outro aparelho: a página se atualiza e a caixa volta a esperar.
      this.aceitou.set(false);
      this.precoMudou.emit();
    }
  }
}
