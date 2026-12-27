import { httpResource } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  DOCUMENT,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { BotaoDeCopiar } from '../../compartilhado/botao-de-copiar';
import { falhaDe, situacaoDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { campoRecusado } from '../campo-recusado';
import { acessoEDados, ContaDosRevisores, quandoVolta } from './dados-dos-revisores';
import { JanelaDaSenhaDosRevisores } from './janela-da-senha-dos-revisores';
import { API_DOS_REVISORES, RevisoresApi } from './revisores-api';
import { SenhaDosRevisores } from './senha-dos-revisores';

/**
 * A conta com que a Apple e o Google entram no app para conferir cada versão (/api/admin/revisores): criar, copiar o que vai nas fichas
 * das lojas, ver o que há nela, refazer os dados e trocar a senha. A senha nunca volta do servidor: quem a perdeu troca por outra.
 */
@Component({
  selector: 'app-pagina-dos-revisores',
  imports: [BotaoDeCopiar, Icone, JanelaDaSenhaDosRevisores, RouterLink, SenhaDosRevisores],
  styleUrl: '../admin.css',
  host: { class: 'block' },
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:px-8">
      <div class="max-w-4xl">
        <a
          routerLink="/administrador/usuarios"
          class="inline-flex min-h-12 items-center gap-2 rounded-full pr-3 text-[15px] font-semibold text-abeto-2 hover:text-abeto lg:min-h-11"
        >
          <app-icone nome="seta-esquerda" [tamanho]="18" /> Usuários
        </a>
        <h1
          class="display mt-2 max-w-2xl text-[36px] leading-[1.02] font-bold text-balance sm:text-[52px]"
        >
          Conta dos revisores das lojas
        </h1>
        <p class="mt-3 max-w-xl text-[16px] text-abeto-2">
          Antes de liberar cada versão do app, a Apple e o Google entram nele com esta conta. O que
          ela faz só aparece entre as contas de teste: nenhum líder vê.
        </p>
        <div
          class="mt-5 flex items-start gap-3 rounded-2xl bg-plato-suave p-4 text-[#5C3B00] sm:p-5"
          role="note"
        >
          <app-icone class="mt-0.5 shrink-0" nome="alerta" [tamanho]="22" />
          <div>
            <p class="text-[17px] leading-snug font-bold">
              Não mexa nesta conta: a Apple e o Google entram com ela.
            </p>
            <p class="mt-1 text-[15px] leading-snug">
              Se o login falhar, a loja pode recusar a próxima versão do app.
            </p>
          </div>
        </div>

        <div role="status">
          @if (feito(); as f) {
            <p
              class="mt-4 flex items-start gap-2 rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] font-semibold text-[#135C3D]"
            >
              <app-icone class="mt-0.5 shrink-0" nome="ok" [tamanho]="18" /> {{ f }}
            </p>
          }
          @if (jaExistia()) {
            <p
              class="mt-4 flex items-start gap-2 rounded-2xl bg-plato-suave px-4 py-3 text-[15px] font-semibold text-[#5C3B00]"
            >
              <app-icone class="mt-0.5 shrink-0" nome="alerta" [tamanho]="18" />
              A conta já tinha sido criada. Se você não tem certeza de qual é a senha dela, troque
              por outra.
            </p>
          }
        </div>

        @if (conta.error()) {
          <div class="cartao mt-8 p-6" role="alert">
            <p class="font-semibold">Não foi possível carregar a conta dos revisores.</p>
            <button type="button" class="botao-secundario mt-4" (click)="conta.reload()">
              Tentar de novo
            </button>
          </div>
        } @else if (conta.hasValue()) {
          @let c = conta.value();
          @let criada = c.situacao !== 'NAO_CRIADA';
          @if (c.aviso) {
            <p
              class="mt-4 flex items-start gap-2 rounded-2xl bg-plato-suave px-4 py-3 text-[15px] text-[#5C3B00]"
            >
              <app-icone class="mt-0.5 shrink-0" nome="calendario" [tamanho]="18" /> {{ c.aviso }}
            </p>
          }

          <section class="cartao mt-6 p-4 sm:p-6" aria-labelledby="conta-titulo">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2
                id="conta-titulo"
                tabindex="-1"
                class="display rounded-md text-[24px] leading-tight font-bold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-abeto"
              >
                {{ c.nome }}
              </h2>
              @switch (c.situacao) {
                @case ('PRONTA') {
                  <span
                    class="rounded-full bg-ascensao-suave px-2.5 py-0.5 text-[13px] font-semibold text-[#135C3D]"
                    >Pronta</span
                  >
                }
                @case ('VOLTA') {
                  <span
                    class="rounded-full bg-plato-suave px-2.5 py-0.5 text-[13px] font-semibold text-[#5C3B00]"
                    >Excluída</span
                  >
                }
              }
            </div>
            <p class="mt-1 max-w-2xl text-[15px] leading-snug text-pretty text-abeto-2">
              Conta completa: a de um líder com tudo preenchido, que também é mentor. Com um login
              só, o revisor vê todas as telas do app.
            </p>

            @if (c.situacao === 'VOLTA') {
              <p
                class="mt-3 max-w-2xl rounded-2xl bg-plato-suave px-4 py-3 text-[15px] leading-snug text-[#5C3B00]"
              >
                O revisor excluiu esta conta. Ela volta sozinha {{ quandoVolta(c.voltaEm) }}.
              </p>
            }

            <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div class="min-w-0 flex-[1_1_14rem]">
                <p class="text-[15px] font-semibold break-all">{{ c.email }}</p>
                @if (c.situacao === 'PRONTA') {
                  <p class="mt-0.5 text-[14px] text-abeto-2">
                    @for (frase of acessoEDados(c); track $index) {
                      <span class="inline-block">{{ frase }}</span>&ngsp;
                    }
                  </p>
                }
              </div>
              @if (criada) {
                <app-botao-de-copiar
                  [texto]="c.email"
                  rotulo="Copiar e-mail"
                  feito="E-mail copiado"
                  classe="w-full sm:w-auto"
                />
              }
            </div>
            @if (c.resumo?.length) {
              <ul
                class="mt-4 list-disc gap-x-10 space-y-1 pl-5 text-[15px] leading-snug marker:text-abeto-3 sm:columns-2"
                aria-label="O que há na conta"
              >
                @for (item of c.resumo; track $index) {
                  <li class="break-inside-avoid">{{ item }}</li>
                }
              </ul>
            }
          </section>

          @if (!criada) {
            <section class="cartao mt-4 p-4 sm:p-6" aria-labelledby="criar-titulo">
              <h2 id="criar-titulo" class="text-[18px] leading-snug font-bold">Criar a conta</h2>
              <p class="mt-1 mb-5 max-w-xl text-[15px] text-abeto-2">
                Você só escolhe a senha: os dados já vêm prontos.
              </p>
              <app-senha-dos-revisores class="max-w-xl" idCampo="senha-dos-revisores" />
              <button
                type="button"
                class="botao-primario mt-6 w-full sm:w-auto"
                [attr.aria-busy]="fazendo() === 'criar' || null"
                (click)="criar()"
              >
                {{ fazendo() === 'criar' ? 'Criando a conta…' : 'Criar a conta' }}
              </button>
              <div role="status">
                @if (fazendo() === 'criar') {
                  <p class="mt-3 text-[14px] text-abeto-2">
                    Leva alguns segundos. Não feche esta página.
                  </p>
                }
              </div>
              @if (falha(); as f) {
                <p class="mt-3 text-[15px] font-medium text-[#A52B40]" role="alert">{{ f }}</p>
              }
            </section>
          } @else {
            @if (c.codigo; as codigo) {
              <section class="cartao mt-4 p-4 sm:p-6" aria-labelledby="codigo-titulo">
                <h2 id="codigo-titulo" class="text-[18px] leading-snug font-bold">
                  Código para excluir a conta
                </h2>
                <p class="mt-1 max-w-2xl text-[15px] leading-snug text-pretty text-abeto-2">
                  O app pede este código quando o revisor testa a exclusão da conta. Ele iria por
                  e-mail, mas este endereço não recebe: escreva nas fichas das duas lojas.
                </p>
                <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                  <p
                    class="font-mono text-[28px] leading-none font-semibold tracking-[0.12em] select-all"
                  >
                    {{ codigo }}
                  </p>
                  <app-botao-de-copiar
                    [texto]="codigo"
                    rotulo="Copiar código"
                    feito="Código copiado"
                  />
                </div>
              </section>
            }

            <section class="cartao mt-4 divide-y divide-linha" aria-label="Cuidar da conta">
              <div class="p-4 sm:p-6">
                <h2 class="text-[18px] leading-snug font-bold">Refazer os dados</h2>
                <p class="mt-1 max-w-2xl text-[15px] leading-snug text-pretty text-abeto-2">
                  Deixa a conta como nova, com datas de hoje. Vale fazer antes de mandar uma versão
                  do app para as lojas.
                </p>
                @if (confirmando()) {
                  <div
                    id="confirmar-refazer"
                    class="mt-4 rounded-2xl bg-nevoa-2 p-4 ring-[1.5px] ring-abeto-3 ring-inset focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-abeto"
                    role="group"
                    tabindex="-1"
                    aria-labelledby="pergunta-refazer"
                    (keydown.escape)="desistir()"
                  >
                    <p id="pergunta-refazer" class="text-[16.5px] leading-snug font-bold">
                      Refazer os dados da conta?
                    </p>
                    <p class="mt-1.5 max-w-2xl text-[15px] leading-snug">
                      O que os revisores fizeram nela é apagado, e quem estiver no app agora precisa
                      entrar de novo. O e-mail, a senha e o código continuam os mesmos.
                    </p>
                    @if (falha(); as f) {
                      <p class="mt-3 text-[15px] font-medium text-[#A52B40]" role="alert">
                        {{ f }}
                      </p>
                    }
                    <div class="mt-4 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        class="botao-primario"
                        [attr.aria-busy]="fazendo() === 'refazer' || null"
                        (click)="refazer()"
                      >
                        {{ fazendo() === 'refazer' ? 'Refazendo…' : 'Refazer os dados' }}
                      </button>
                      @if (fazendo() !== 'refazer') {
                        <button type="button" class="botao-secundario" (click)="desistir()">
                          Cancelar
                        </button>
                      }
                    </div>
                    <div role="status">
                      @if (fazendo() === 'refazer') {
                        <p class="mt-3 text-[14px] text-abeto-2">
                          Leva alguns segundos. Não feche esta página.
                        </p>
                      }
                    </div>
                  </div>
                } @else {
                  <button
                    id="pedir-refazer"
                    type="button"
                    class="botao-secundario mt-4 w-full sm:w-auto"
                    (click)="pedir()"
                  >
                    Refazer os dados
                  </button>
                }
              </div>
              <div class="p-4 sm:p-6">
                <h2 class="text-[18px] leading-snug font-bold">Trocar a senha</h2>
                <p class="mt-1 max-w-2xl text-[15px] leading-snug text-pretty text-abeto-2">
                  A senha de agora não aparece aqui. Se ela se perdeu, troque por outra e atualize
                  as fichas das duas lojas.
                </p>
                <div role="status">
                  @if (senhaTrocada()) {
                    <p
                      class="mt-4 flex max-w-2xl items-start gap-2 rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] font-semibold text-[#135C3D]"
                    >
                      <app-icone class="mt-0.5 shrink-0" nome="ok" [tamanho]="18" /> Senha trocada.
                      Atualize agora as fichas das duas lojas.
                    </p>
                  }
                </div>
                <button
                  id="trocar-a-senha"
                  type="button"
                  class="botao-secundario mt-4 w-full sm:w-auto"
                  [disabled]="!!fazendo()"
                  (click)="senhaTrocada.set(false); trocando.set(true)"
                >
                  Trocar a senha
                </button>
              </div>
            </section>
          }
        } @else {
          <p class="sr-only" role="status">Carregando a conta…</p>
          <div class="cartao mt-6 overflow-hidden" aria-hidden="true">
            <div class="h-[260px] animate-pulse bg-nevoa-2/60"></div>
          </div>
        }
      </div>
    </main>

    @if (trocando()) {
      <app-janela-da-senha-dos-revisores (trocou)="trocou($event)" (fechou)="fechou()" />
    }
  `,
})
export class PaginaDosRevisores {
  private readonly api = inject(RevisoresApi);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly campo = viewChild(SenhaDosRevisores);

  protected readonly conta = httpResource<ContaDosRevisores>(() => API_DOS_REVISORES);
  protected readonly quandoVolta = quandoVolta;
  protected readonly acessoEDados = acessoEDados;

  protected readonly fazendo = signal<'criar' | 'refazer' | null>(null);
  protected readonly falha = signal<string | null>(null);
  /** O que acabou de dar certo: aparece em cima da conta. */
  protected readonly feito = signal<string | null>(null);
  /** Ao criar, ela já existia: a senha que vale pode ser a de outra pessoa da equipe. */
  protected readonly jaExistia = signal(false);
  protected readonly senhaTrocada = signal(false);
  protected readonly confirmando = signal(false);
  protected readonly trocando = signal(false);

  protected async criar(): Promise<void> {
    const campo = this.campo();
    if (this.fazendo() || !campo?.confere()) return;
    this.fazendo.set('criar');
    this.falha.set(null);
    try {
      this.conta.set(await this.api.criar(campo.senha()));
      this.feito.set(
        'Conta criada. A senha não aparece mais: se você não guardou, troque por outra.',
      );
      this.focar('conta-titulo');
    } catch (e) {
      if (situacaoDe(e) === 409) {
        this.jaExistia.set(true);
        this.conta.reload();
        this.focar('conta-titulo');
        return;
      }
      const recusado = campoRecusado(e) ?? undefined;
      const texto = falhaDe(
        e,
        'Não deu para criar a conta. Confira a internet e tente de novo.',
        recusado,
      );
      if (recusado === 'senha') campo.recusar(texto);
      else this.falha.set(texto);
    } finally {
      this.fazendo.set(null);
    }
  }

  protected pedir(): void {
    this.falha.set(null);
    this.feito.set(null);
    this.confirmando.set(true);
    this.focar('confirmar-refazer');
  }

  protected desistir(): void {
    if (this.fazendo()) return;
    this.confirmando.set(false);
    this.focar('pedir-refazer');
  }

  protected async refazer(): Promise<void> {
    if (this.fazendo()) return;
    this.fazendo.set('refazer');
    this.falha.set(null);
    try {
      this.conta.set(await this.api.refazer());
      this.confirmando.set(false);
      this.feito.set('Dados refeitos. A conta está como nova.');
      this.focar('conta-titulo');
    } catch (e) {
      this.falha.set(
        falhaDe(e, 'Não deu para refazer os dados. Confira a internet e tente de novo.'),
      );
    } finally {
      this.fazendo.set(null);
    }
  }

  protected trocou(conta: ContaDosRevisores): void {
    this.conta.set(conta);
    this.jaExistia.set(false);
    this.senhaTrocada.set(true);
  }

  protected fechou(): void {
    this.trocando.set(false);
    this.focar('trocar-a-senha');
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus(), { injector: this.injector });
  }
}
