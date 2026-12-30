import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import { PlanosAbas } from './planos-abas';
import { dia, ondeSeAssina, PainelDosPlanos, PlanosApi, Procurado, SITUACOES } from './planos-api';

/**
 * Planos › Visão geral: o que vale agora para os líderes, o que falta para vender, os números, o que espera a equipe (as contestações para
 * responder, o dinheiro por devolver, o que o provedor não respondeu) e os exclusivos que mais chamam. O que só a equipe resolve também
 * chega por e-mail (AvisosAEquipe.java).
 */
@Component({
  selector: 'app-planos-pagina',
  imports: [Icone, PlanosAbas, RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', '../loja/loja.css', './planos.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:px-8">
      <app-planos-abas atual="geral" />

      <div class="mt-6 max-w-2xl">
        <p class="rotulo-secao">Portal do Líder</p>
        <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Planos</h1>
        <p class="mt-3 text-[16px] leading-snug text-abeto-2">
          Uma parte dos conteúdos é aberta a todos, e a outra é de quem assina. Comunidade,
          mensagens, ranking e todo o resto da plataforma são iguais nos dois planos.
        </p>
      </div>

      @if (painel(); as p) {
        @let s = situacoes[p.situacao];
        <section class="cartao mt-6 p-5 sm:p-6" aria-labelledby="titulo-hoje">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 id="titulo-hoje" class="text-[18px] leading-snug font-semibold">
                  {{ hoje().titulo }}
                </h2>
                <span class="situacao" [class]="s.classe">{{ s.texto }}</span>
              </div>
              <p class="mt-1 max-w-3xl text-[14.5px] leading-snug text-abeto-2">
                {{ hoje().texto }}
              </p>
            </div>
            @if (p.situacao !== 'DESLIGADO') {
              <a routerLink="/administrador/planos/ajustes" class="botao-pequeno shrink-0"
                >Abrir os ajustes</a
              >
            }
          </div>
          @if (p.deMentira) {
            <p class="nota nota-atencao mt-4">
              <app-icone nome="alerta" [tamanho]="20" />
              <span
                >Os pagamentos deste servidor são de teste: nenhum dinheiro de verdade passa por
                eles.</span
              >
            </p>
          }
        </section>

        @if (passos().length) {
          <section class="bloco mt-4" aria-labelledby="titulo-falta">
            <h2 id="titulo-falta" class="bloco-titulo">Para começar a vender</h2>
            <ol class="mt-2">
              @for (passo of passos(); track passo.titulo; let i = $index) {
                <li class="passo" [class.feito]="passo.feito">
                  <span class="marca" aria-hidden="true">
                    @if (passo.feito) {
                      <app-icone nome="ok" [tamanho]="18" />
                    } @else {
                      {{ i + 1 }}
                    }
                  </span>
                  <div class="min-w-0">
                    <h3 class="text-[16px] leading-snug font-semibold">
                      {{ passo.titulo
                      }}<span class="sr-only">{{ passo.feito ? ' (feito)' : ' (falta)' }}</span>
                    </h3>
                    <p class="text-[14.5px] leading-snug text-abeto-2">{{ passo.texto }}</p>
                  </div>
                  @if (passo.rota) {
                    <a [routerLink]="passo.rota" class="botao-pequeno">{{ passo.botao }}</a>
                  }
                </li>
              }
            </ol>
          </section>
        }

        @let n = p.numeros;
        <h2 class="bloco-titulo mt-10">Os números</h2>
        <dl class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div class="cartao kpi">
            <dt>
              <a
                routerLink="/administrador/planos/assinantes"
                [queryParams]="{ filtro: 'assinando' }"
                >Assinando</a
              >
            </dt>
            <dd>{{ numero(n.assinando) }}</dd>
            <dd class="apoio">{{ movimentoDoMes() }}</dd>
          </div>
          <div class="cartao kpi">
            <dt>Entra por mês</dt>
            <dd class="valor">{{ n.receitaPorMes }}</dd>
            <dd class="apoio">Antes das tarifas de quem cobra</dd>
          </div>
          <div class="cartao kpi">
            <dt>
              <a
                routerLink="/administrador/planos/assinantes"
                [queryParams]="{ filtro: 'em-atraso' }"
                >Em atraso</a
              >
            </dt>
            <dd [class.kpi-alerta]="n.emAtraso > 0">{{ numero(n.emAtraso) }}</dd>
            <dd class="apoio">{{ tolerancia() }}</dd>
          </div>
          <div class="cartao kpi">
            <dt>
              <a
                routerLink="/administrador/planos/assinantes"
                [queryParams]="{ filtro: 'cancelando' }"
                >Não renovam mais</a
              >
            </dt>
            <dd>{{ numero(n.cancelando) }}</dd>
            <dd class="apoio">Assistem até o fim do período pago</dd>
          </div>
          <div class="cartao kpi">
            <dt>
              <a
                routerLink="/administrador/planos/assinantes"
                [queryParams]="{ filtro: 'cortesias' }"
                >Cortesias</a
              >
            </dt>
            <dd>{{ numero(n.cortesias) }}</dd>
            <dd class="apoio">Assistem a tudo sem pagar</dd>
          </div>
          <div class="cartao kpi">
            <dt>
              <a
                routerLink="/administrador/planos/assinantes"
                [queryParams]="{ filtro: 'interessados' }"
                >Querem ser avisados</a
              >
            </dt>
            <dd>{{ numero(n.interessados) }}</dd>
            <dd class="apoio">Pediram um aviso para assinar</dd>
          </div>
          <div class="cartao kpi">
            <dt><a routerLink="/administrador/planos/conteudos">Conteúdos exclusivos</a></dt>
            <dd>{{ numero(n.exclusivos) }}</dd>
            <dd class="apoio">{{ conteudosAbertos() }}</dd>
          </div>
          <div class="cartao kpi">
            <dt>
              <a
                routerLink="/administrador/planos/assinantes"
                [queryParams]="{ filtro: 'nao-pagaram' }"
                >Não pagaram</a
              >
            </dt>
            <dd>{{ numero(n.naoPagaram) }}</dd>
            <dd class="apoio">Abriram o pagamento e saíram, em 90 dias</dd>
          </div>
        </dl>

        @if (esperando()) {
          <section class="bloco mt-6" aria-labelledby="titulo-espera">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                <h2 id="titulo-espera" class="bloco-titulo">Espera a equipe</h2>
                <p class="ajuda mt-1">
                  @if (p.pendencias.semResposta.length || p.pendencias.devolucoes.length) {
                    Cancelar e devolver valem aqui na hora. O pedido ao provedor se repete sozinho
                    até ele confirmar.
                  }
                  O que não se resolve sozinho também chega por e-mail, na caixa de contato.
                </p>
              </div>
              @if (p.pendencias.semResposta.length || p.pendencias.devolucoes.length) {
                <button
                  type="button"
                  class="botao-pequeno"
                  [disabled]="pedindo()"
                  (click)="pedirDeNovo()"
                >
                  {{ pedindo() ? 'Pedindo…' : 'Pedir de novo agora' }}
                </button>
              }
            </div>
            @if (erroDaEspera(); as e) {
              <p class="erro-campo" role="alert">{{ e }}</p>
            }
            <ul class="mt-3 divide-y divide-linha">
              @for (c of p.pendencias.contestadas; track c.referencia) {
                <li class="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <div class="min-w-0 flex-1">
                    <p class="text-[15.5px] font-semibold break-words">
                      Responder à contestação de {{ c.valor }} de
                      {{ c.nome ?? 'quem excluiu a conta' }}{{ c.teste ? ' (teste)' : '' }}
                    </p>
                    <p class="text-[14px] text-abeto-2 break-words">
                      <span class="font-semibold text-[#7A4D00]">Até {{ c.ate }}</span
                      >, no painel do provedor ({{ c.provedor }}), nas cobranças contestadas
                      (chargeback) · {{ c.referencia }}
                    </p>
                  </div>
                  @if (c.conta) {
                    <a
                      class="botao-pequeno"
                      routerLink="/administrador/planos/assinantes"
                      [queryParams]="{ conta: c.conta }"
                      >Abrir</a
                    >
                  }
                </li>
              }
              @for (d of p.pendencias.devolucoes; track d.assinatura) {
                <li class="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <div class="min-w-0 flex-1">
                    <p class="text-[15.5px] font-semibold break-words">
                      Devolver {{ d.valor }} para {{ d.nome ?? 'quem excluiu a conta'
                      }}{{ d.teste ? ' (teste)' : '' }}
                    </p>
                    <p class="text-[14px] text-abeto-2 break-words">
                      {{ d.provedor }} · {{ d.referencia ?? 'sem código' }} · desde
                      {{ dia(d.desde) }}
                      @if (d.naMao) {
                        <span class="block font-semibold text-[#7A4D00]"
                          >Este provedor não devolve por aqui: faça no painel dele, com o código
                          acima.</span
                        >
                      } @else if (d.erro) {
                        <span class="block">Respondeu: {{ d.erro }}</span>
                      }
                    </p>
                  </div>
                  @if (d.conta) {
                    <a
                      class="botao-pequeno"
                      routerLink="/administrador/planos/assinantes"
                      [queryParams]="{ conta: d.conta }"
                      >Abrir</a
                    >
                  }
                </li>
              }
              @for (d of p.pendencias.semResposta; track d.assinatura) {
                <li class="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <div class="min-w-0 flex-1">
                    <p class="text-[15.5px] font-semibold break-words">
                      {{ d.provedor }} ainda não parou a cobrança de
                      {{ d.nome ?? 'quem excluiu a conta' }}{{ d.teste ? ' (teste)' : '' }}
                    </p>
                    <p class="text-[14px] text-abeto-2 break-words">
                      {{ d.referencia ?? 'sem código' }} · {{ numero(d.tentativas) }} tentativas
                      @if (d.erro) {
                        <span class="block">Respondeu: {{ d.erro }}</span>
                      }
                    </p>
                  </div>
                  @if (d.conta) {
                    <a
                      class="botao-pequeno"
                      routerLink="/administrador/planos/assinantes"
                      [queryParams]="{ conta: d.conta }"
                      >Abrir</a
                    >
                  }
                </li>
              }
              @for (a of p.pendencias.avisos; track a.id) {
                <li class="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <div class="min-w-0 flex-1">
                    <p class="text-[15.5px] font-semibold break-words">
                      Um aviso de {{ a.provedor }} não foi tratado
                    </p>
                    <p class="text-[14px] text-abeto-2 break-words">
                      {{ a.tipo }} · recebido em {{ dia(a.recebidoEm) }} ·
                      {{ numero(a.tentativas) }} tentativas
                      @if (a.erro) {
                        <span class="block">{{ a.erro }}</span>
                      }
                    </p>
                  </div>
                  <button
                    type="button"
                    class="botao-pequeno"
                    [disabled]="pedindo()"
                    (click)="repetir(a.id)"
                  >
                    Tentar de novo
                  </button>
                </li>
              }
            </ul>
          </section>
        }

        @if (p.procurados.length || p.levaram.length) {
          <div class="mt-6 grid gap-4 lg:grid-cols-2 lg:items-start">
            @for (l of listas(); track l.titulo) {
              @if (l.itens.length) {
                <section class="bloco" [attr.aria-label]="l.titulo">
                  <h2 class="bloco-titulo">{{ l.titulo }}</h2>
                  <p class="ajuda mt-1">{{ l.texto }}</p>
                  <ol class="mt-4 grid gap-4">
                    @for (i of l.itens; track i.conteudo) {
                      <li>
                        <p class="flex items-baseline justify-between gap-4 text-[15.5px]">
                          <span class="min-w-0 font-semibold break-words">{{ i.conteudo }}</span>
                          <span class="shrink-0 text-abeto-2 tabular-nums">{{
                            i.pessoas === 1 ? '1 pessoa' : numero(i.pessoas) + ' pessoas'
                          }}</span>
                        </p>
                        <div class="barra" aria-hidden="true">
                          <span [style.width.%]="(i.pessoas / l.itens[0].pessoas) * 100"></span>
                        </div>
                      </li>
                    }
                  </ol>
                </section>
              }
            }
          </div>
        }
      } @else if (erro(); as e) {
        <div class="bloco mt-6" role="alert">
          <p class="text-[16px] font-semibold">{{ e }}</p>
          <button type="button" class="botao-pequeno mt-3" (click)="carregar()">
            Tentar de novo
          </button>
        </div>
      } @else {
        <div class="grid place-items-center py-24" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando os planos…</span>
        </div>
      }
    </main>
  `,
})
export class PlanosPagina {
  private readonly api = inject(PlanosApi);

  protected readonly numero = numero;
  protected readonly dia = dia;
  protected readonly situacoes = SITUACOES;

  protected readonly painel = signal<PainelDosPlanos | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly pedindo = signal(false);
  protected readonly erroDaEspera = signal<string | null>(null);

  private readonly pago = computed(() => this.painel()?.planos.find((p) => p.pago) ?? null);
  private readonly preco = computed(() => {
    const precos = this.pago()?.precos ?? [];
    return precos.find((p) => p.periodo === 'MENSAL') ?? precos[0] ?? null;
  });

  /** O que vale agora para quem usa o portal, numa frase. */
  protected readonly hoje = computed(() => {
    const p = this.painel()!;
    if (p.situacao === 'DESLIGADO') {
      return {
        titulo: 'Hoje, todos assistem a tudo',
        texto:
          'Nenhuma tela do portal fala de plano. Você prepara tudo aqui, e nada muda para os líderes até ligar.',
      };
    }
    if (p.situacao === 'SEM_VENDA') {
      return {
        titulo: 'Os exclusivos estão fechados, e ainda não dá para assinar',
        texto:
          'Quem toca num exclusivo vê o trailer e a lista de aulas e pode pedir para ser avisado. Você pode dar o acesso como cortesia.',
      };
    }
    return {
      titulo: 'Os líderes podem assinar',
      texto: `O plano ${this.pago()?.nome} custa ${this.preco()?.texto}, ${ondeSeAssina(p)}.`,
    };
  });

  protected readonly passos = computed(() => {
    const p = this.painel();
    if (!p || p.situacao === 'VENDENDO') return [];
    const n = p.numeros;
    const preco = this.preco();
    return [
      {
        feito: n.exclusivos > 0,
        titulo: 'Escolha os conteúdos exclusivos',
        texto: n.exclusivos
          ? `${numero(n.exclusivos)} de quem assina e ${numero(n.abertos)} abertos a todos.`
          : 'Nenhum ainda: todos estão abertos.',
        rota: '/administrador/planos/conteudos',
        botao: n.exclusivos ? 'Rever' : 'Escolher',
      },
      {
        feito: !!preco,
        titulo: 'Confira o nome e defina o preço',
        texto: preco
          ? `${this.pago()?.nome}: ${preco.texto}.`
          : `O plano pago se chama ${this.pago()?.nome} e ainda não tem preço.`,
        rota: '/administrador/planos/ajustes',
        botao: preco ? 'Rever' : 'Definir',
      },
      {
        feito: !!ondeSeAssina(p),
        titulo: 'Ligue quem recebe os pagamentos',
        texto: ondeSeAssina(p)
          ? `Pronto para vender ${ondeSeAssina(p)}.`
          : 'No site, um provedor de pagamentos. No aplicativo, a App Store e o Google Play. Liga-se no servidor, com as contas da empresa.',
        rota: '/administrador/planos/ajustes',
        botao: 'Ver',
      },
      {
        feito: p.configuracao.exclusivosValem,
        titulo: 'Ligue os conteúdos exclusivos',
        texto: 'Eles fecham para quem está no plano gratuito. Quem já começou um continua.',
        rota: '/administrador/planos/ajustes',
        botao: p.configuracao.exclusivosValem ? 'Rever' : 'Ligar',
      },
      {
        feito: false,
        titulo: 'Abra as vendas',
        texto: 'O botão de assinar aparece, e quem pediu um aviso recebe um e-mail.',
        rota: '/administrador/planos/ajustes',
        botao: 'Abrir',
      },
    ];
  });

  protected readonly movimentoDoMes = computed(() => {
    const n = this.painel()!.numeros;
    const entraram = n.comecaramNoMes === 1 ? '1 começou' : `${numero(n.comecaramNoMes)} começaram`;
    const sairam =
      n.cancelaramNoMes === 1 ? '1 cancelou' : `${numero(n.cancelaramNoMes)} cancelaram`;
    return `No mês: ${entraram} e ${sairam}`;
  });

  protected readonly tolerancia = computed(() => {
    const dias = this.painel()!.configuracao.diasDeTolerancia;
    if (!dias) return 'O acesso fecha no dia do vencimento';
    return `O acesso fecha depois de ${dias === 1 ? '1 dia' : dias + ' dias'}`;
  });

  protected readonly conteudosAbertos = computed(() => {
    const n = this.painel()!.numeros.abertos;
    return n === 1 ? '1 aberto a todos' : `${numero(n)} abertos a todos`;
  });

  protected readonly esperando = computed(() => {
    const e = this.painel()!.pendencias;
    return [e.contestadas, e.devolucoes, e.semResposta, e.avisos].some((lista) => lista?.length);
  });

  protected readonly listas = computed<{ titulo: string; texto: string; itens: Procurado[] }[]>(
    () => {
      const p = this.painel()!;
      return [
        {
          titulo: 'Os mais procurados',
          texto: 'Os exclusivos que mais gente do plano gratuito tentou abrir.',
          itens: p.procurados,
        },
        {
          titulo: 'O que levou a assinar',
          texto: 'De onde as pessoas saíram para a página de pagamento.',
          itens: p.levaram,
        },
      ];
    },
  );

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      this.painel.set(await this.api.painel());
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para carregar os planos.');
    }
  }

  protected pedirDeNovo(): Promise<void> {
    return this.resolver(() => this.api.pedirDeNovo());
  }

  protected repetir(aviso: number): Promise<void> {
    return this.resolver(() => this.api.repetirAviso(aviso));
  }

  private async resolver(pedido: () => Promise<PainelDosPlanos>): Promise<void> {
    this.pedindo.set(true);
    this.erroDaEspera.set(null);
    try {
      this.painel.set(await pedido());
    } catch (e) {
      this.erroDaEspera.set(problemaDe(e).detail ?? 'Não deu para pedir agora. Tente de novo.');
    } finally {
      this.pedindo.set(false);
    }
  }
}
