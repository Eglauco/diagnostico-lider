import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, DOCUMENT, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { diaDoPlano, EstadoDaAssinatura, EstadoDaCobranca } from '../../compartilhado/planos';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { Icone } from '../icone';
import { ConviteDoPlano } from './convite-do-plano';
import { Como, EncerrarDialogo } from './encerrar-dialogo';
import { MinhaAssinatura, NaLoja, PlanosDoPortal, semVendaNoSite } from './planos-do-portal';
import { VoltaDoPagamento } from './volta-do-pagamento';

const ESTADOS: Record<EstadoDaAssinatura, string> = {
  PENDENTE: 'Esperando o pagamento',
  ATIVA: 'Ativa',
  ATRASADA: 'Pagamento não aprovado',
  SUSPENSA: 'Pausada',
  CANCELADA: 'Cancelada',
  ENCERRADA: 'Encerrada',
};
const COBRANCAS: Record<EstadoDaCobranca, string> = {
  ABERTA: 'A pagar',
  EM_ANALISE: 'Em análise',
  PAGA: 'Paga',
  FALHOU: 'Não aprovada',
  DEVOLVIDA: 'Devolvida',
  CONTESTADA: 'Em contestação',
  CANCELADA: 'Cancelada',
};
/** Destas, o endereço não é o de um recibo: é a página em que se paga. */
const A_PAGAR: ReadonlySet<EstadoDaCobranca> = new Set(['ABERTA', 'FALHOU']);

/**
 * Meu plano: qual é, até quando vale, a próxima cobrança, como se paga e o que já foi cobrado. Cancelar fica à vista, sem rolar e sem falar
 * com ninguém; desistir (os 7 dias, com o dinheiro de volta) e voltar a renovar também. Com ?assinatura=, é a volta da página do
 * pagamento: enquanto ele não se confirma, a tela espera junto. Quem assinou pelo app resolve na loja do celular o que só ela faz.
 */
@Component({
  selector: 'app-meu-plano-pagina',
  imports: [ConviteDoPlano, EncerrarDialogo, Icone, NgTemplateOutlet, RouterLink, VoltaDoPagamento],
  templateUrl: './meu-plano-pagina.html',
  styleUrls: ['../mensagens/mensagens-base.css', './meu-plano-pagina.css'],
})
export class MeuPlanoPagina {
  /** O código da assinatura, quando a pessoa volta da página do pagamento. */
  readonly assinatura = input<string>();

  protected readonly planos = inject(PlanosDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly documento = inject(DOCUMENT);
  protected readonly pagina = this.planos.pagina;
  protected readonly erro = this.planos.erro;
  protected readonly numero = numero;
  protected readonly dia = diaDoPlano;
  protected readonly semVendaNoSite = semVendaNoSite;
  /** "pela App Store", "pelo Google Play". */
  protected readonly pelaLoja = (loja: NaLoja) => loja.onde.replace(/^n/, 'pel');

  protected readonly meu = computed(() => this.pagina()?.meu ?? null);
  /** A assinatura que vale (a que acabou, ou a que ainda não foi paga, não aparece aqui). */
  protected readonly minha = computed(() => {
    const a = this.meu()?.assinatura;
    return a && a.estado !== 'PENDENTE' && a.estado !== 'ENCERRADA' ? a : null;
  });
  protected readonly estado = computed(() => {
    const a = this.minha();
    if (!a) return null;
    return this.esperaAAnalise() ? 'Pagamento em análise' : ESTADOS[a.estado];
  });
  protected readonly atencao = computed(() =>
    ['ATRASADA', 'SUSPENSA'].includes(this.minha()?.estado ?? ''),
  );
  /** O que faltava já foi pago, e o provedor ainda não respondeu. */
  protected readonly esperaAAnalise = computed(() => this.atencao() && !!this.meu()?.emAnalise);
  protected readonly beneficios = computed(() => {
    const p = this.pagina();
    return p ? (p.meu.completo ? p.pago.beneficios : p.gratuito.beneficios) : [];
  });
  protected readonly nomesDasCobrancas = COBRANCAS;
  protected readonly aPagar = A_PAGAR;
  /** O convite, com as capas do que ainda não abre, fica no lugar do botão. */
  protected readonly temConvite = computed(
    () =>
      this.planos.gratuito() &&
      !this.planos.pausada() &&
      this.catalogo.titulos().some((t) => t.bloqueado),
  );

  /** A janela de cancelar ou de desistir, com a assinatura de quando ela abriu: depois de desistir, a página já não tem uma. */
  protected readonly encerrando = signal<{ como: Como; assinatura: MinhaAssinatura } | null>(null);
  /** O que acabou de ser pedido, com o número que comprova. */
  protected readonly feito = signal<{ como: Como; protocolo: string } | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly falha = signal('');
  /** A do "Trocar", que fica no quadro do pagamento: a frase aparece junto do botão que a pessoa tocou. */
  protected readonly falhaDaTroca = signal('');

  constructor() {
    void this.planos.ler().then(() => this.conferirOPagamento());
    const voltou = () => {
      if (this.documento.visibilityState === 'visible') this.conferirOPagamento();
    };
    this.documento.addEventListener('visibilitychange', voltou);
    inject(DestroyRef).onDestroy(() =>
      this.documento.removeEventListener('visibilitychange', voltou),
    );
  }

  /**
   * Quem pagou e voltou sozinho, sem esperar a página do pagamento trazer de volta: o aviso do provedor pode demorar, e a tela não pode dizer
   * que o pagamento não passou, nem mostrar o cartão de antes.
   */
  private conferirOPagamento(): void {
    const a = this.minha();
    if (a && (this.atencao() || this.planos.saiuParaTrocar(a.codigo) === a.marcaDoPagamento))
      void this.planos.conferir(a.codigo).catch(() => undefined);
  }

  protected async trocarPagamento(): Promise<void> {
    await this.fazer(
      async () => {
        this.documento.defaultView?.location.assign(await this.planos.trocarPagamento());
      },
      'Não deu para abrir a página do pagamento agora. Tente de novo.',
      this.atencao() ? this.falha : this.falhaDaTroca,
    );
  }

  protected async voltarARenovar(): Promise<void> {
    await this.fazer(async () => {
      await this.planos.voltarARenovar();
      this.feito.set(null);
    }, 'Não deu para reativar agora. Tente de novo.');
  }

  protected async alternarAviso(ligar: boolean): Promise<void> {
    await this.fazer(
      () => this.planos.querSaber(ligar, null),
      'Não deu para guardar agora. Tente de novo.',
    );
  }

  private async fazer(o: () => Promise<void>, padrao: string, falha = this.falha): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.falha.set('');
    this.falhaDaTroca.set('');
    try {
      await o();
    } catch (erro) {
      falha.set(falhaDe(erro, padrao));
    } finally {
      this.ocupado.set(false);
    }
  }
}
