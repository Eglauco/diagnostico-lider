import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { dataCompleta, numero, quando } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { motivoDe } from '../../portal/comunidade/motivos-da-denuncia';
import { Icone } from '../../portal/icone';
import {
  ChavesDasMensagens,
  MudancaNasChaves,
  NumerosDasMensagens,
  PessoaPausada,
  QuemComeca,
} from './dados-do-painel-da-comunidade';
import { PainelDaComunidade } from './painel-da-comunidade';

/** As chaves de liga e desliga (a primeira pede confirmação para desligar). */
type Chave = 'ligadas' | 'pedidos' | 'links';

/** Um número da aba: o que é, quanto e o detalhe embaixo. */
interface NumeroDaAba {
  nome: string;
  valor: number;
  detalhe: string;
}

const NAO_DEU = 'Não deu para salvar. Confira a internet e tente de novo.';

/**
 * As Mensagens entre líderes no painel (?aba=mensagens): as chaves que valem para todos, quem está pausado pela equipe e os
 * números. A equipe não lê conversas: aqui só há contagens, e o que foi escrito só aparece numa denúncia, com as mensagens
 * que alguém marcou.
 */
@Component({
  selector: 'app-mensagens-no-painel',
  imports: [Icone, RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './comunidade.css', './denuncias.css'],
  host: { class: 'block' },
  styles: `
    .chaves {
      display: grid;
    }
    .chave {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 14px 0;
    }
    .chave + .chave,
    .quem-comeca {
      border-top: 1px solid var(--color-linha);
    }
    .chave:first-child {
      padding-top: 0;
    }
    .chave-texto {
      flex: 1;
      min-width: 0;
    }
    .chave-nome {
      font-size: 16px;
      font-weight: 700;
      line-height: 1.3;
    }
    /* O interruptor: 52 × 32 na tela, 56 × 48 no toque (a borda invisível do ::before). */
    .interruptor {
      position: relative;
      flex: none;
      width: 52px;
      height: 32px;
      border-radius: 999px;
      background: var(--color-linha);
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
      cursor: pointer;
      transition: background-color 200ms;
    }
    .interruptor::before {
      content: '';
      position: absolute;
      inset: -8px -2px;
    }
    .interruptor::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgb(15 43 38 / 0.3);
      transition: transform 220ms var(--ease-mola);
    }
    .interruptor[aria-checked='true'] {
      background: var(--color-ascensao);
      box-shadow: none;
    }
    .interruptor[aria-checked='true']::after {
      transform: translateX(20px);
    }
    .interruptor:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 3px;
    }
    .interruptor[aria-disabled='true'] {
      opacity: 0.5;
      cursor: default;
    }
    .quem-comeca {
      margin-top: 0;
      padding-top: 16px;
    }
    .quem-comeca legend {
      float: left;
      width: 100%;
    }
    .quem-comeca legend + * {
      clear: both;
    }
    .privacidade {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }
    .privacidade app-icone {
      flex: none;
      margin-top: 2px;
    }
    .pessoas {
      display: grid;
      gap: 10px;
    }
    .pausada {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 20px;
      padding: 14px 16px;
      border-radius: 16px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.6);
    }
    .pausada-quem {
      flex: 1 1 16rem;
      min-width: 0;
    }
    .pausada .confirmar {
      flex-basis: 100%;
      margin-top: 0;
      background: #fff;
    }
    .numeros {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    @media (min-width: 768px) {
      .numeros {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
    .numero {
      padding: 14px 14px 16px;
      border-radius: 18px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.6);
    }
    .numero dt {
      font-size: 14px;
      font-weight: 700;
      line-height: 1.25;
    }
    .numero .valor {
      margin-top: 8px;
      font-family: var(--font-display);
      font-size: 34px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }
    .numero .detalhe {
      margin-top: 6px;
      color: var(--color-abeto-2);
      font-size: 13.5px;
      line-height: 1.35;
    }
    @media (prefers-reduced-motion: reduce) {
      .interruptor,
      .interruptor::after {
        transition: none;
      }
    }
  `,
  template: `
    <div class="colunas mt-6">
      <div class="lateral">
        <h2
          id="mensagens-titulo"
          class="display text-[30px] leading-tight font-bold sm:text-[34px]"
        >
          Mensagens
        </h2>
        <p class="mt-1 text-[16px] font-semibold" aria-live="polite">{{ resumo() }}</p>
        <p class="mt-4 text-[15px] leading-snug">
          Conversas particulares entre dois líderes, no site e no aplicativo. Cada pessoa liga ou
          desliga as dela, e a primeira mensagem chega como um pedido.
        </p>

        <div class="caixa privacidade mt-4">
          <app-icone nome="cadeado" [tamanho]="20" />
          <div>
            <h3 class="text-[16px] font-bold">A equipe não lê as conversas</h3>
            <p class="ajuda mt-1">
              Você vê só as mensagens que alguém marcou ao denunciar. Cada abertura fica registrada
              com o nome de quem abriu.
            </p>
            <a
              routerLink="/administrador/comunidade"
              [queryParams]="{ aba: 'denuncias' }"
              [state]="manter"
              class="botao-texto mt-1"
              >Ver as denúncias</a
            >
          </div>
        </div>
      </div>

      <div class="min-w-0">
        <section class="caixa mt-5 lg:mt-0" aria-labelledby="chaves-titulo">
          <h3 id="chaves-titulo" class="bloco-titulo">Chaves gerais</h3>
          <p class="ajuda mt-1">Valem na hora para todos os líderes e mentores.</p>

          @if (chaves(); as c) {
            <div class="chaves mt-5">
              <div class="chave">
                <div class="chave-texto">
                  <p id="chave-ligadas" class="chave-nome">Mensagens</p>
                  <p id="chave-ligadas-ajuda" class="ajuda mt-0.5">
                    {{
                      c.ligadas
                        ? 'Os líderes conversam no site e no aplicativo.'
                        : 'Ninguém vê as mensagens. As conversas estão guardadas e voltam quando você ligar.'
                    }}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  id="interruptor-ligadas"
                  class="interruptor"
                  aria-labelledby="chave-ligadas"
                  aria-describedby="chave-ligadas-ajuda"
                  [attr.aria-checked]="c.ligadas"
                  (click)="c.ligadas ? pedirParaDesligar() : trocar('ligadas', true)"
                ></button>
              </div>

              @if (desligando()) {
                <div
                  class="confirmar mt-0 mb-4"
                  role="group"
                  tabindex="-1"
                  id="confirmar-desligar"
                  aria-labelledby="pergunta-desligar"
                  (keydown.escape)="desistir()"
                >
                  <p id="pergunta-desligar" class="text-[16.5px] leading-snug font-bold">
                    Desligar as mensagens para todos?
                  </p>
                  <p class="mt-1.5 text-[15px] leading-snug">
                    As conversas somem na hora para todos, no site e no aplicativo. Nada é apagado:
                    tudo volta quando você ligar de novo.
                  </p>
                  <div class="botoes">
                    <button
                      type="button"
                      class="botao-primario"
                      [attr.aria-busy]="salvando() || null"
                      (click)="trocar('ligadas', false)"
                    >
                      {{ salvando() ? 'Desligando…' : 'Desligar para todos' }}
                    </button>
                    <button type="button" class="botao-secundario" (click)="desistir()">
                      Cancelar
                    </button>
                  </div>
                </div>
              }

              <div class="chave">
                <div class="chave-texto">
                  <p id="chave-pedidos" class="chave-nome">Conversas novas</p>
                  <p id="chave-pedidos-ajuda" class="ajuda mt-0.5">
                    {{
                      c.pedidos
                        ? 'Dá para mandar pedidos de conversa.'
                        : 'Ninguém começa conversas novas. As que já existem continuam.'
                    }}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  class="interruptor"
                  aria-labelledby="chave-pedidos"
                  aria-describedby="chave-pedidos-ajuda"
                  [attr.aria-checked]="c.pedidos"
                  [attr.aria-disabled]="!c.ligadas || null"
                  (click)="trocar('pedidos', !c.pedidos)"
                ></button>
              </div>

              <div class="chave">
                <div class="chave-texto">
                  <p id="chave-links" class="chave-nome">Links nas mensagens</p>
                  <p id="chave-links-ajuda" class="ajuda mt-0.5">
                    {{
                      c.links
                        ? 'Dá para mandar links depois que o pedido é aceito.'
                        : 'Uma mensagem com link não é enviada.'
                    }}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  class="interruptor"
                  aria-labelledby="chave-links"
                  aria-describedby="chave-links-ajuda"
                  [attr.aria-checked]="c.links"
                  [attr.aria-disabled]="!c.ligadas || null"
                  (click)="trocar('links', !c.links)"
                ></button>
              </div>

              <fieldset class="pausas quem-comeca" [disabled]="!c.ligadas || !c.pedidos">
                <legend class="chave-nome">Quem pode começar uma conversa</legend>
                @for (q of quem; track q.id) {
                  <label>
                    <input
                      type="radio"
                      name="quem-comeca"
                      [value]="q.id"
                      [checked]="c.quemComeca === q.id"
                      (click)="segurar($event)"
                      (change)="escolherQuem(q.id)"
                    />
                    <span
                      ><strong>{{ q.nome }}</strong> <small>{{ q.explica }}</small></span
                    >
                  </label>
                }
              </fieldset>
            </div>

            @if (erroAoSalvar(); as e) {
              <p class="erro-campo mt-4" role="alert">
                <app-icone nome="alerta" [tamanho]="16" /> {{ e }}
              </p>
            }
            <p class="ajuda mt-4" role="status">{{ registro() }}</p>
          } @else if (erroDasChaves(); as e) {
            <div class="mt-4" role="alert">
              <p class="erro-campo"><app-icone nome="alerta" [tamanho]="16" /> {{ e }}</p>
              <button type="button" class="botao-pequeno mt-2" (click)="lerChaves()">
                Tentar de novo
              </button>
            </div>
          } @else {
            <p class="ajuda mt-4" role="status">Carregando as chaves…</p>
          }
        </section>

        <section class="caixa mt-4" aria-labelledby="pausadas-titulo">
          <h3 id="pausadas-titulo" tabindex="-1" class="bloco-titulo focavel rounded-md">
            Pausadas pela equipe
          </h3>
          @if (pausadas(); as lista) {
            <p class="ajuda mt-1" aria-live="polite">
              {{
                lista.length
                  ? 'Leem as conversas, mas não escrevem até a pausa acabar.'
                  : 'Ninguém está com as mensagens pausadas.'
              }}
            </p>
            @if (lista.length) {
              <ul class="pessoas mt-4">
                @for (p of lista; track p.denuncia) {
                  <li class="pausada">
                    <div class="pausada-quem">
                      <p class="text-[16px] leading-snug font-bold">{{ p.nome }}</p>
                      <p class="ajuda">
                        {{ motivo(p) }}. Desde {{ quando(p.desde).toLowerCase()
                        }}{{ p.por ? ', por ' + p.por : '' }}.
                      </p>
                      <p class="mt-1 text-[14.5px] font-semibold">{{ ate(p) }}</p>
                    </div>
                    @if (liberando() === p.denuncia) {
                      <div
                        class="confirmar"
                        role="group"
                        tabindex="-1"
                        [id]="'liberar-' + p.denuncia"
                        [attr.aria-labelledby]="'pergunta-liberar-' + p.denuncia"
                        (keydown.escape)="desistirDeLiberar(p)"
                      >
                        <p
                          [id]="'pergunta-liberar-' + p.denuncia"
                          class="text-[16.5px] leading-snug font-bold"
                        >
                          Liberar as mensagens de {{ primeiroNome(p) }}?
                        </p>
                        <p class="mt-1.5 text-[15px] leading-snug">
                          {{ primeiroNome(p) }} volta a conversar agora e recebe um aviso no sino.
                          Fica registrado que foi você.
                        </p>
                        @if (erroAoLiberar(); as e) {
                          <p class="erro-campo" role="alert">
                            <app-icone nome="alerta" [tamanho]="16" /> {{ e }}
                          </p>
                        }
                        <div class="botoes">
                          <button
                            type="button"
                            class="botao-primario"
                            [attr.aria-busy]="salvando() || null"
                            (click)="liberar(p)"
                          >
                            {{ salvando() ? 'Liberando…' : 'Liberar agora' }}
                          </button>
                          <button
                            type="button"
                            class="botao-secundario"
                            (click)="desistirDeLiberar(p)"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    } @else {
                      <button
                        type="button"
                        class="botao-pequeno"
                        [id]="'pedir-liberar-' + p.denuncia"
                        [attr.aria-label]="'Liberar as mensagens de ' + p.nome"
                        (click)="pedirParaLiberar(p)"
                      >
                        Liberar
                      </button>
                    }
                  </li>
                }
              </ul>
            }
          } @else if (erroDasPausadas(); as e) {
            <div class="mt-3" role="alert">
              <p class="erro-campo"><app-icone nome="alerta" [tamanho]="16" /> {{ e }}</p>
              <button type="button" class="botao-pequeno mt-2" (click)="lerPausadas()">
                Tentar de novo
              </button>
            </div>
          } @else {
            <p class="ajuda mt-3" role="status">Carregando…</p>
          }
        </section>

        <section class="caixa mt-4" aria-labelledby="numeros-titulo">
          <h3 id="numeros-titulo" class="bloco-titulo">Números</h3>
          <p class="ajuda mt-1">Só contagens: não mostram quem fala com quem.</p>
          @if (numeros().length) {
            <dl class="numeros mt-4">
              @for (n of numeros(); track n.nome) {
                <div class="numero">
                  <dt>{{ n.nome }}</dt>
                  <dd class="valor">{{ numero(n.valor) }}</dd>
                  <dd class="detalhe">{{ n.detalhe }}</dd>
                </div>
              }
            </dl>
          } @else if (erroDosNumeros(); as e) {
            <div class="mt-3" role="alert">
              <p class="erro-campo"><app-icone nome="alerta" [tamanho]="16" /> {{ e }}</p>
              <button type="button" class="botao-pequeno mt-2" (click)="lerNumeros()">
                Tentar de novo
              </button>
            </div>
          } @else {
            <p class="ajuda mt-3" role="status">Carregando os números…</p>
          }
        </section>
      </div>
    </div>
  `,
})
export class MensagensNoPainel {
  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly manter = MANTER_ROLAGEM;
  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly quem: readonly { id: QuemComeca; nome: string; explica: string }[] = [
    {
      id: 'TODOS',
      nome: 'Qualquer líder',
      explica: 'Com um pedido, que a outra pessoa aceita ou recusa.',
    },
    {
      id: 'JA_SE_FALARAM',
      nome: 'Só quem já se falou no mural',
      explica: 'Um dos dois respondeu ao outro na comunidade.',
    },
  ];

  protected readonly chaves = signal<ChavesDasMensagens | null>(null);
  protected readonly erroDasChaves = signal<string | null>(null);
  protected readonly erroAoSalvar = signal<string | null>(null);
  protected readonly salvando = signal(false);
  /** A pergunta "Desligar as mensagens para todos?" está aberta. */
  protected readonly desligando = signal(false);

  protected readonly pausadas = signal<PessoaPausada[] | null>(null);
  protected readonly erroDasPausadas = signal<string | null>(null);
  /** De quem é a pergunta "Liberar as mensagens de…?" aberta (o id da denúncia). */
  protected readonly liberando = signal<string | null>(null);
  protected readonly erroAoLiberar = signal<string | null>(null);

  private readonly contagens = signal<NumerosDasMensagens | null>(null);
  protected readonly erroDosNumeros = signal<string | null>(null);

  protected readonly resumo = computed(() => {
    const c = this.chaves();
    if (!c) return '';
    if (!c.ligadas) return 'Desligadas para todos';
    return c.pedidos ? 'Ligadas' : 'Ligadas, sem conversas novas';
  });
  /** Quem mexeu por último nas chaves. */
  protected readonly registro = computed(() => {
    const c = this.chaves();
    if (this.salvando()) return 'Salvando…';
    return c?.alteradoPor && c.alteradoEm
      ? `Última mudança: ${c.alteradoPor}, ${quando(c.alteradoEm).toLowerCase()}.`
      : '';
  });

  protected readonly numeros = computed<NumeroDaAba[]>(() => {
    const n = this.contagens();
    if (!n) return [];
    const v = numero;
    return [
      {
        nome: 'Combinados feitos',
        valor: n.combinadosFeitos,
        detalhe: `${n.combinadosAbertos ? v(n.combinadosAbertos) : 'nenhum'} em aberto`,
      },
      {
        nome: 'Conversas ativas',
        valor: n.conversasComMensagemEm30Dias,
        detalhe: `em 30 dias, de ${v(n.conversas)} ${n.conversas === 1 ? 'aceita' : 'aceitas'}`,
      },
      {
        nome: 'Pedidos aceitos',
        valor: n.aceitosEm30Dias,
        detalhe: `de ${v(n.pedidosEm30Dias)} em 30 dias; ${n.pedidosEsperando ? v(n.pedidosEsperando) : 'nenhum'} esperando`,
      },
      {
        nome: 'Mensagens',
        valor: n.mensagensEm30Dias,
        detalhe: `em 30 dias; ${v(n.mensagensEm7Dias)} nos últimos 7`,
      },
      {
        nome: 'Aulas enviadas',
        valor: n.aulasEm30Dias,
        detalhe: 'em 30 dias, de um líder para outro',
      },
      {
        nome: 'Dois olhares',
        valor: n.olharesAbertos,
        detalhe: 'aulas com as duas respostas abertas',
      },
      {
        nome: 'Com mensagens ligadas',
        valor: n.ligadas,
        detalhe: !n.desligadas
          ? 'ninguém desligou'
          : `${v(n.desligadas)} ${n.desligadas === 1 ? 'pessoa desligou' : 'pessoas desligaram'}`,
      },
      {
        nome: 'Denúncias',
        valor: n.denunciasEm30Dias,
        detalhe: 'de mensagens, em 30 dias',
      },
    ];
  });

  constructor() {
    void this.lerChaves();
    void this.lerPausadas();
    void this.lerNumeros();
  }

  protected motivo(p: PessoaPausada): string {
    return motivoDe(p.motivo)?.rotulo ?? 'Outro motivo';
  }

  protected ate(p: PessoaPausada): string {
    return p.ate ? `Até ${dataCompleta(p.ate)}` : 'Até a equipe liberar';
  }

  protected primeiroNome(p: PessoaPausada): string {
    return p.nome.split(' ')[0];
  }

  protected async lerChaves(): Promise<void> {
    this.erroDasChaves.set(null);
    try {
      this.chaves.set(await this.painel.chavesDasMensagens());
    } catch (e) {
      this.erroDasChaves.set(
        falhaDe(e, 'Não deu para carregar as chaves. Confira a internet e tente de novo.'),
      );
    }
  }

  protected async lerPausadas(): Promise<void> {
    this.erroDasPausadas.set(null);
    try {
      this.pausadas.set(await this.painel.pessoasPausadas());
    } catch (e) {
      this.erroDasPausadas.set(
        falhaDe(e, 'Não deu para carregar a lista. Confira a internet e tente de novo.'),
      );
    }
  }

  protected async lerNumeros(): Promise<void> {
    this.erroDosNumeros.set(null);
    try {
      this.contagens.set(await this.painel.numerosDasMensagens());
    } catch (e) {
      this.erroDosNumeros.set(
        falhaDe(e, 'Não deu para carregar os números. Confira a internet e tente de novo.'),
      );
    }
  }

  protected pedirParaDesligar(): void {
    this.erroAoSalvar.set(null);
    this.desligando.set(true);
    this.focar('confirmar-desligar');
  }

  protected desistir(): void {
    if (this.salvando()) return;
    this.desligando.set(false);
    this.focar('interruptor-ligadas');
  }

  protected trocar(chave: Chave, ligada: boolean): void {
    const c = this.chaves();
    if (!c || (chave !== 'ligadas' && !c.ligadas)) return;
    void this.salvar({ [chave]: ligada });
  }

  /** Enquanto uma mudança é salva, a outra opção não pode parecer escolhida. */
  protected segurar(e: Event): void {
    if (this.salvando()) e.preventDefault();
  }

  protected escolherQuem(quemComeca: QuemComeca): void {
    void this.salvar({ quemComeca });
  }

  /** A tela muda na hora e volta atrás se o servidor não aceitar. */
  private async salvar(mudanca: MudancaNasChaves): Promise<void> {
    const antes = this.chaves();
    if (!antes || this.salvando()) return;
    const desligou = mudanca.ligadas === false;
    this.salvando.set(true);
    this.erroAoSalvar.set(null);
    if (!desligou) this.chaves.set({ ...antes, ...mudanca });
    try {
      this.chaves.set(await this.painel.trocarChavesDasMensagens(mudanca));
      if (desligou) {
        this.desligando.set(false);
        this.focar('interruptor-ligadas');
      }
    } catch (e) {
      this.chaves.set(antes);
      this.erroAoSalvar.set(falhaDe(e, NAO_DEU));
    } finally {
      this.salvando.set(false);
    }
  }

  protected pedirParaLiberar(p: PessoaPausada): void {
    this.erroAoLiberar.set(null);
    this.liberando.set(p.denuncia);
    this.focar(`liberar-${p.denuncia}`);
  }

  protected desistirDeLiberar(p: PessoaPausada): void {
    if (this.salvando()) return;
    this.liberando.set(null);
    this.focar(`pedir-liberar-${p.denuncia}`);
  }

  protected async liberar(p: PessoaPausada): Promise<void> {
    if (this.salvando()) return;
    this.salvando.set(true);
    this.erroAoLiberar.set(null);
    try {
      await this.painel.liberarMensagens(p.denuncia);
      this.liberando.set(null);
      this.pausadas.update((l) => (l ?? []).filter((x) => x.denuncia !== p.denuncia));
      this.focar('pausadas-titulo');
      void this.lerNumeros();
    } catch (e) {
      this.erroAoLiberar.set(falhaDe(e, NAO_DEU));
    } finally {
      this.salvando.set(false);
    }
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}
