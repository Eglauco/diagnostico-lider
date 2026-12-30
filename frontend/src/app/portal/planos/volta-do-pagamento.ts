import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { diaDoPlano } from '../../compartilhado/planos';
import { aulasDe, disponivel, minutosTotais, umVideoSo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PortalEstado } from '../portal-estado';
import { CadeadoDeLuz } from './cadeado-de-luz';
import { CapasAcesas } from './capas-acesas';
import { CartaoNovo } from './cartao-novo';
import { muralDe } from './o-que-abre';
import { PlanosDoPortal, Volta } from './planos-do-portal';

/** O servidor pergunta ao provedor no máximo a cada 4 s: a tela espera um pouco mais que isso. */
const ENTRE = 4_300;
/** Depois de um minuto e meio, a tela conta que está demorando e pergunta com mais calma. */
const COM_CALMA = 15_000;
const PRESSA_ATE = 90_000;
/** Aí ela para de perguntar: o acesso abre sozinho de qualquer jeito, e a pessoa recebe o aviso. */
const DESISTE_EM = 10 * 60_000;
/** Começou há menos que isso: é a assinatura que ela acabou de fazer. Antes, ela só foi acertar o pagamento. */
const NOVA = 60 * 60_000;
/** Quanto a tela espera o cartão novo aparecer. Num provedor que não conta que mudou, quem digitou o mesmo número não vê diferença. */
const CARTAO_ATE = 45_000;

/** Quantas capas cabem no mural de trás. */
const NO_MURAL = 18;

const FALTA_CONFIRMAR = new Set(['PENDENTE', 'ATRASADA', 'SUSPENSA']);
/** As telas de quem já pode assistir a tudo: a parede de trás está acesa. */
const TUDO_ABERTO = new Set(['ativa', 'em-dia', 'em-dobro']);
/** Na troca, as telas em que já se sabe qual é o cartão: o novo ou, se ele não foi aprovado, o de antes. */
const MOSTRA_O_CARTAO: ReadonlySet<string> = new Set(['trocou', 'em-dia', 'nao-aprovado']);

/**
 * A volta da página do pagamento. Enquanto ele não se confirma, a tela espera junto e diz que dá para sair. Confirmado, o cadeado se abre,
 * as capas do plano se acendem uma a uma, e o botão leva a pessoa direto ao conteúdo que a trouxe. Se não passou, mostra o caminho para tentar
 * de novo. Quem já assinava e foi só acertar o pagamento vê como ficou, sem comemoração; quem foi trocar o cartão, o cartão novo.
 *
 * Às vezes, o provedor segura o pagamento para analisar antes de aprovar, e ninguém sabe dizer quanto demora: a tela conta isso, diz que não
 * precisa pagar de novo e muda sozinha quando a resposta chega.
 *
 * Atrás do texto há sempre uma imagem: a do conteúdo que a trouxe ou a parede do catálogo, no escuro até tudo se abrir. Só a troca do
 * cartão não tem cenário: a tela fica do tamanho do texto, com o cartão novo desenhado ao lado.
 */
@Component({
  selector: 'app-volta-do-pagamento',
  imports: [CadeadoDeLuz, CapasAcesas, CartaoNovo, FocoDaFoto, Icone, NgOptimizedImage, RouterLink],
  template: `
    <section class="volta" [class.troca]="!!troca()" aria-labelledby="volta-titulo">
      @if (troca()) {
        <app-cartao-novo
          class="cartao-novo"
          [pagamento]="mostraOCartao.has(tela()) ? volta()?.meu?.assinatura?.pagamento : null"
          [trocado]="tela() === 'trocou'"
        />
      } @else if (conteudo() && !acesa()) {
        @let t = conteudo()!;
        <img class="foto" [ngSrc]="t.foto" [focoDe]="t.foto" fill priority sizes="100vw" alt="" />
        <div class="veu"></div>
      } @else {
        <app-capas-acesas
          class="capas"
          [titulos]="mural()"
          [apagadas]="!acesa()"
          [atraso]="260"
          primeiro
        />
        <div class="veu das-capas"></div>
      }
      <div class="texto" role="status">
        @switch (tela()) {
          @case ('esperando') {
            <span class="girando" aria-hidden="true"></span>
            <h1 id="volta-titulo">Confirmando o pagamento</h1>
            <p>
              Costuma levar alguns segundos. Você pode sair desta tela: o acesso abre sozinho, e a
              gente avisa.
            </p>
          }
          @case ('demorou') {
            <h1 id="volta-titulo">O pagamento ainda não se confirmou</h1>
            <p>
              Assim que a confirmação chegar, os conteúdos se abrem sozinhos e você recebe um e-mail
              e um aviso no sino. Não precisa pagar de novo.
            </p>
          }
          @case ('ativa') {
            <app-cadeado-de-luz class="cadeado" [tamanho]="72" />
            <h1 id="volta-titulo">Tudo aberto, {{ conta.primeiroNome() }}</h1>
            <p class="agora">
              São {{ numero(abertos().length) }} conteúdos{{
                horas() > 1 ? ' e ' + numero(horas()) + ' horas de aulas' : ''
              }}
              no seu plano {{ volta()?.meu?.nome }}.
            </p>
            <p>
              @if (volta()?.meu?.assinatura; as a) {
                Próxima cobrança em <b>{{ dia(a.valeAte) }}</b>:
                {{ a.preco.replace(porPeriodo, '') }}. Para cancelar, abra Meu plano no menu da sua
                conta.
              }
            </p>
          }
          @case ('trocando') {
            <span class="girando" aria-hidden="true"></span>
            <h1 id="volta-titulo">Conferindo o cartão novo</h1>
            <p>
              Costuma levar alguns segundos. Você pode sair desta tela: a troca termina sozinha.
            </p>
          }
          @case ('trocou') {
            <h1 id="volta-titulo">Cartão trocado</h1>
            <p>
              @if (volta()?.meu?.assinatura; as a) {
                Pagamento: <b>{{ a.pagamento }}</b>{{
                  adiantada() ? ', que já pagou a cobrança de ' + dia(adiantada()) : ''
                }}. Próxima cobrança em <b>{{ dia(a.valeAte) }}</b>:
                {{ a.preco.replace(porPeriodo, '') }}. O cartão de antes não é mais cobrado.
              }
            </p>
          }
          @case ('em-dia') {
            <h1 id="volta-titulo">Sua assinatura está em dia</h1>
            <p>
              @if (volta()?.meu?.assinatura; as a) {
                @if (a.pagamento) {
                  Pagamento: <b>{{ a.pagamento }}</b>.
                }
                @if (a.renova) {
                  Próxima cobrança em <b>{{ dia(a.valeAte) }}</b>:
                  {{ a.preco.replace(porPeriodo, '') }}.
                }
              } @else {
                Todos os conteúdos estão abertos para você.
              }
            </p>
            @if (troca() === 'igual') {
              <p>Se você digitou outro cartão agora, ele aparece em Meu plano daqui a pouco.</p>
            }
          }
          @case ('em-atraso') {
            <h1 id="volta-titulo">O pagamento ainda não se confirmou</h1>
            <p>
              Se você acabou de pagar, a confirmação pode levar alguns minutos: esta tela muda
              sozinha, e a gente avisa. Se não, atualize a forma de pagamento em Meu plano.
            </p>
          }
          @case ('em-analise') {
            <h1 id="volta-titulo">Seu pagamento está em análise</h1>
            <p>
              Alguns pagamentos passam por uma conferência de segurança antes de serem aprovados.
              @if (jaAssinava()) {
                Até a resposta chegar, o seu plano continua como está. Se este não passar, a gente
                avisa por e-mail e no sino.
              } @else {
                Quando a resposta chegar, os conteúdos se abrem sozinhos, e a gente avisa por e-mail
                e no sino.
              }
            </p>
            <p class="agora">Não precisa pagar de novo, e você pode sair desta tela.</p>
          }
          @case ('nao-aprovado') {
            <h1 id="volta-titulo">
              {{ troca() ? 'O cartão novo não foi aprovado' : 'O pagamento não foi aprovado' }}
            </h1>
            <p>
              @if (troca()) {
                O seu plano continua como estava, com o cartão de antes. Se quiser, tente com outro
                em Meu plano.
              } @else if (jaAssinava()) {
                Ele passou por uma análise de segurança e não foi aprovado. Tente com outro cartão
                em Meu plano.
              } @else {
                Ele passou por uma análise de segurança e não foi aprovado. Se o valor chegou a sair
                do seu cartão, ele volta inteiro. Tente de novo com outro cartão.
              }
            </p>
          }
          @case ('em-dobro') {
            <h1 id="volta-titulo">Você já tinha uma assinatura</h1>
            <p>
              Este pagamento era repetido, então o valor volta inteiro para você. A sua assinatura
              de antes continua igual.
            </p>
          }
          @case ('nao-passou') {
            <h1 id="volta-titulo">O pagamento não foi concluído</h1>
            <p>Nada foi cobrado. Tente de novo, com a mesma ou com outra forma de pagamento.</p>
          }
          @case ('falhou') {
            <h1 id="volta-titulo">Não deu para conferir agora</h1>
            <p>
              Verifique a sua conexão.
              {{
                troca()
                  ? 'Se o cartão novo foi aprovado, a troca termina sozinha'
                  : 'Se o pagamento foi aprovado, o acesso abre sozinho'
              }}
              mesmo sem esta tela.
            </p>
          }
        }
        <div class="acoes">
          @switch (tela()) {
            @case ('ativa') {
              @if (conteudo(); as t) {
                <a
                  class="m-botao m-ouro brilha"
                  [routerLink]="['/portal-lider/assistir', t.id]"
                  [queryParams]="aula() ? { aula: aula() } : {}"
                  ><app-icone nome="play" [tamanho]="22" />Assistir a {{ t.nome }}</a
                >
                <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
              } @else {
                <a class="m-botao m-ouro brilha" routerLink="/portal-lider"
                  >Escolher o que assistir</a
                >
                <a class="m-botao m-cinza" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
              }
            }
            @case ('nao-passou') {
              <a
                class="m-botao m-claro"
                routerLink="/portal-lider/planos"
                [queryParams]="conteudo() ? { conteudo: conteudo()!.id } : {}"
                >Tentar de novo</a
              >
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
            @case ('nao-aprovado') {
              @if (jaAssinava()) {
                <a class="m-botao m-claro" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
              } @else {
                <a
                  class="m-botao m-claro"
                  routerLink="/portal-lider/planos"
                  [queryParams]="conteudo() ? { conteudo: conteudo()!.id } : {}"
                  >Tentar de novo</a
                >
              }
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
            @case ('em-analise') {
              <a class="m-botao m-claro" routerLink="/portal-lider">Ir para o início</a>
              <a class="m-botao m-cinza" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
            }
            @case ('falhou') {
              <button type="button" class="m-botao m-claro" (click)="recomecar()">
                Tentar de novo
              </button>
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
            @case ('demorou') {
              <button type="button" class="m-botao m-claro" (click)="recomecar()">
                Conferir agora
              </button>
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
            @case ('em-dobro') {
              <a class="m-botao m-claro" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
            }
            @case ('trocou') {
              <a class="m-botao m-claro" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
            @case ('em-dia') {
              <a class="m-botao m-claro" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
            @case ('em-atraso') {
              <a class="m-botao m-claro" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
            @default {
              <a class="m-botao m-cinza" routerLink="/portal-lider">Ir para o início</a>
            }
          }
        </div>
      </div>
    </section>
  `,
  styleUrls: ['../mensagens/mensagens-base.css', './volta-do-pagamento.css'],
})
export class VoltaDoPagamento {
  readonly codigo = input.required<string>();

  private readonly planos = inject(PlanosDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly estado = inject(PortalEstado);
  protected readonly conta = inject(ContaPortal);
  protected readonly numero = numero;
  protected readonly dia = diaDoPlano;
  protected readonly porPeriodo = / por (mês|ano)$/;
  protected readonly mostraOCartao = MOSTRA_O_CARTAO;

  protected readonly volta = signal<Volta | null>(null);
  private readonly parou = signal<'demorou' | 'falhou' | null>(null);
  /** Ela foi trocar o cartão (nulo: não foi): esperando o novo, já trocado, ou o mesmo de antes. */
  protected readonly troca = signal<'esperando' | 'feita' | 'igual' | null>(null);
  private antes: string | undefined;
  /** De quem já assinava: a análise acabou com esta tela aberta, e o pagamento não passou. */
  private readonly recusado = signal(false);

  protected readonly tela = computed(() => {
    const v = this.volta();
    if (v?.emDobro) return 'em-dobro';
    const emAnalise = !!v?.meu.emAnalise;
    switch (v?.estado) {
      case 'ATIVA':
      case 'CANCELADA':
        if (this.recusado()) return 'nao-aprovado';
        if (this.troca() === 'esperando') return emAnalise ? 'em-analise' : 'trocando';
        if (this.troca() === 'feita') return 'trocou';
        return this.nova() && !this.troca() ? 'ativa' : 'em-dia';
      case 'ATRASADA':
      case 'SUSPENSA':
        return emAnalise ? 'em-analise' : this.recusado() ? 'nao-aprovado' : 'em-atraso';
      case 'ENCERRADA':
        return v.meu.completo ? 'em-dia' : v.naoAprovado ? 'nao-aprovado' : 'nao-passou';
      default:
        if (emAnalise) return 'em-analise';
        if (v?.naoAprovado) return 'nao-aprovado';
        return this.parou() ?? (this.troca() ? 'trocando' : 'esperando');
    }
  });
  protected readonly acesa = computed(() => TUDO_ABERTO.has(this.tela()));
  /** O pagamento era de uma assinatura que já existia: a troca do cartão, ou o que estava em atraso. */
  protected readonly jaAssinava = computed(() => {
    const estado = this.volta()?.estado;
    return !!estado && estado !== 'PENDENTE' && estado !== 'ENCERRADA';
  });
  /** O dia da cobrança que o cartão novo pagou antes de vencer (nulo: trocar não pagou nada). */
  protected readonly adiantada = computed(
    () =>
      this.volta()?.meu.assinatura?.cobrancas.find((c) => c.estado === 'PAGA')?.venceria ?? null,
  );
  /** A assinatura começou agora. */
  private readonly nova = computed(() => {
    const comecou = this.volta()?.meu.assinatura?.comecouEm;
    return !comecou || Date.now() - Date.parse(comecou) < NOVA;
  });
  /** O conteúdo que levou a pessoa a assinar. */
  protected readonly conteudo = computed(() =>
    this.catalogo.titulo(this.volta()?.conteudo ?? null),
  );
  /** Tudo o que ela pode assistir agora. */
  protected readonly abertos = computed(() =>
    this.catalogo.titulos().filter((t) => disponivel(t) && !t.bloqueado),
  );
  protected readonly horas = computed(() =>
    Math.floor(this.abertos().reduce((soma, t) => soma + minutosTotais(t), 0) / 60),
  );
  /** As capas da parede: a do conteúdo que ela queria, as do plano e as mais vistas. Com poucas no ar, elas se repetem até enchê-la. */
  protected readonly mural = computed(() => {
    const peso = (t: { id: string; exclusivo?: boolean }) =>
      t.id === this.conteudo()?.id ? 2 : Number(!!t.exclusivo);
    const capas = [...this.catalogo.disponiveis()].sort(
      (a, b) => peso(b) - peso(a) || b.popularidade - a.popularidade,
    );
    return muralDe(capas, NO_MURAL);
  });
  /** A aula de onde ela segue: a que parou nela (de quando já assinou) ou a primeira. */
  protected readonly aula = computed(() => {
    const t = this.conteudo();
    if (!t || umVideoSo(t)) return null;
    const parou = this.estado.progressoDe(t.id)?.aula;
    return aulasDe(t).find((a) => a.id === parou)?.id ?? null;
  });

  private espera: ReturnType<typeof setTimeout> | undefined;
  /** Ela cansou de perguntar: daqui em diante, só confere quando o servidor avisar. */
  private parada = false;
  private desde = Date.now();
  private viva = true;

  constructor() {
    effect(() => {
      const codigo = this.codigo();
      untracked(() => {
        this.antes = this.planos.cartaoDeAntes(codigo);
        this.troca.set(this.antes === undefined ? null : 'esperando');
        this.recomecar();
      });
    });
    // O servidor avisou que o plano mudou: não espera a hora de perguntar de novo.
    let avisos = this.planos.avisos();
    effect(() => {
      const agora = this.planos.avisos();
      if (agora === avisos) return;
      avisos = agora;
      untracked(() => {
        if (!this.espera && !this.parada) return;
        clearTimeout(this.espera);
        void this.conferir(0);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.viva = false;
      clearTimeout(this.espera);
    });
  }

  protected recomecar(): void {
    clearTimeout(this.espera);
    this.desde = Date.now();
    this.parou.set(null);
    this.recusado.set(false);
    this.volta.set(null);
    void this.conferir(0);
  }

  private async conferir(falhas: number): Promise<void> {
    this.espera = undefined;
    this.parada = false;
    try {
      const v = await this.planos.conferir(this.codigo());
      if (!this.viva) return;
      if (this.parou() === 'falhou') this.parou.set(null);
      this.verARecusa(v);
      if (this.antes !== undefined && v.estado === 'ATIVA') this.verOCartao(v, this.antes);
      this.volta.set(v);
      if (!v.emDobro && (FALTA_CONFIRMAR.has(v.estado) || this.troca() === 'esperando'))
        this.marcar(0);
    } catch {
      if (!this.viva) return;
      // Uma oscilação da rede não vira erro na tela: só depois de três seguidas.
      if (falhas >= 2) {
        this.parou.set('falhou');
        this.parada = true;
      } else this.marcar(falhas + 1);
    }
  }

  /** Estava em análise e não está mais: ou o pagamento passou, ou o cartão (ou o que faltava pagar) continua como antes. */
  private verARecusa(v: Volta): void {
    if (v.meu.emAnalise) this.recusado.set(false);
    else if (this.volta()?.meu.emAnalise)
      this.recusado.set(
        v.estado === 'ATIVA'
          ? v.meu.assinatura?.marcaDoPagamento === this.antes
          : v.estado === 'ATRASADA' || v.estado === 'SUSPENSA',
      );
  }

  private verOCartao(v: Volta, antes: string): void {
    if (v.meu.assinatura?.marcaDoPagamento !== antes) this.troca.set('feita');
    else
      this.troca.set(
        v.meu.emAnalise || Date.now() - this.desde < CARTAO_ATE ? 'esperando' : 'igual',
      );
  }

  private marcar(falhas: number): void {
    const passou = Date.now() - this.desde;
    if (passou > PRESSA_ATE) this.parou.set('demorou');
    if (passou > DESISTE_EM) {
      this.parada = true;
      return;
    }
    this.espera = setTimeout(
      () => void this.conferir(falhas),
      passou > PRESSA_ATE ? COM_CALMA : ENTRE,
    );
  }
}
