import { Component, computed, DOCUMENT, effect, inject, signal, untracked } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { CartaoDeContestacao } from './cartao-de-contestacao';
import { CartaoDeDenuncia } from './cartao-de-denuncia';
import { ContasSuspensas } from './contas-suspensas';
import {
  ContestacaoNoPainel,
  DenunciaNoPainel,
  SituacaoDasDenuncias,
} from './dados-do-painel-da-comunidade';
import { PainelDaComunidade } from './painel-da-comunidade';
import { PlantaoDaComunidade } from './plantao-da-comunidade';
import { QuemFoiBloqueado } from './quem-foi-bloqueado';

/**
 * Denúncias: do prazo mais curto para o mais longo (GET /api/admin/comunidade/denuncias), as do mural e as das mensagens
 * entre líderes na mesma fila. Nos motivos graves (criança ou adolescente, conteúdo íntimo e risco de vida, 2 h; crime
 * contra a mulher e crime ou conteúdo ilegal, 6 h) o alvo some na hora e a revisão vem depois; nos outros (24 h) fica visível
 * até a decisão. "Para decidir" traz também as contestações de quem teve algo removido ou pausado e quem foi bloqueado;
 * "Decididas", o registro do que já foi decidido. As contas suspensas aparecem nas duas. Ao lado, os prazos e o plantão (quem
 * recebe o e-mail das denúncias graves).
 */
@Component({
  selector: 'app-denuncias-da-comunidade',
  imports: [
    CartaoDeDenuncia,
    CartaoDeContestacao,
    ContasSuspensas,
    PlantaoDaComunidade,
    QuemFoiBloqueado,
  ],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './comunidade.css', './denuncias.css'],
  host: { class: 'block' },
  template: `
    <!-- No computador, o resumo, os prazos e o plantão ficam presos à esquerda enquanto a lista rola. -->
    <div class="colunas mt-6">
      <div class="lateral">
        <h2
          id="denuncias-titulo"
          class="display text-[30px] leading-tight font-bold sm:text-[34px]"
        >
          Denúncias
        </h2>
        <p class="mt-1 text-[16px] text-abeto-2" aria-live="polite">{{ resumo() }}</p>
        @if (bloqueios(); as n) {
          <button type="button" class="botao-texto text-left" (click)="irParaOsBloqueados()">
            {{
              n === 1 ? '1 pessoa com bloqueio novo' : numero(n) + ' pessoas com bloqueios novos'
            }}
          </button>
        }

        <div class="segmentado mt-4" role="group" aria-label="Mostrar">
          <button
            type="button"
            [attr.aria-pressed]="situacao() === 'abertas'"
            (click)="escolher('abertas')"
          >
            Para decidir
          </button>
          <button
            type="button"
            [attr.aria-pressed]="situacao() === 'decididas'"
            (click)="escolher('decididas')"
          >
            Decididas
          </button>
        </div>

        <div class="caixa mt-4">
          <h3 class="text-[16px] font-bold">Prazos da revisão</h3>
          <ul class="prazos mt-3">
            <li>
              <span class="horas">2 h</span
              ><span>Envolve criança ou adolescente. Some para todos na hora.</span>
            </li>
            <li>
              <span class="horas">2 h</span
              ><span>Conteúdo íntimo sem consentimento. Some para todos na hora.</span>
            </li>
            <li>
              <span class="horas">2 h</span
              ><span
                >Risco de vida. Some para todos na hora; quem denunciou vê o CVV (188) e o
                192.</span
              >
            </li>
            <li>
              <span class="horas">6 h</span
              ><span>Crime contra a mulher. Some para todos na hora.</span>
            </li>
            <li>
              <span class="horas">6 h</span
              ><span>Crime ou conteúdo ilegal. Some para todos na hora.</span>
            </li>
            <li>
              <span class="horas">24 h</span
              ><span
                >Os outros motivos. Fica visível até a decisão (some só para quem denunciou).</span
              >
            </li>
            <li>
              <span class="horas">24 h</span
              ><span>A contestação de quem teve algo removido ou pausado.</span>
            </li>
          </ul>
          <p class="ajuda mt-3">
            Prazos do Decreto 12.976/2026; o de risco de vida e o de criança ou adolescente são
            escolha da plataforma. Quem denuncia violência contra a mulher vê o Ligue 180 na tela da
            denúncia.
          </p>
          <p class="ajuda mt-3">
            Nas mensagens entre líderes, os prazos são os mesmos. No motivo grave, ou com 3 pessoas
            denunciando, a pessoa não começa conversas novas até a decisão.
          </p>
        </div>

        <app-plantao-da-comunidade class="mt-4" />
      </div>

      <div class="min-w-0">
        <section class="mt-4 lg:mt-0" aria-labelledby="denuncias-titulo">
          @if (carregando() && !denuncias().length) {
            <div class="grid place-items-center py-16" aria-busy="true">
              <span
                class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
                aria-hidden="true"
              ></span>
              <span class="sr-only">Carregando as denúncias…</span>
            </div>
          } @else if (erro(); as e) {
            <div class="caixa" role="alert">
              <p class="text-[16px] font-semibold">{{ e }}</p>
              <button type="button" class="botao-pequeno mt-3" (click)="ler()">
                Tentar de novo
              </button>
            </div>
          } @else if (!denuncias().length) {
            <p class="caixa text-center text-[15.5px] text-abeto-2">
              {{
                situacao() === 'abertas'
                  ? 'Nenhuma denúncia para decidir.'
                  : 'Nenhuma denúncia decidida ainda.'
              }}
            </p>
          } @else {
            <ul class="grid gap-3">
              @for (d of denuncias(); track d.id) {
                <li><app-cartao-de-denuncia [denuncia]="d" (decidiu)="decidiu()" /></li>
              }
            </ul>
          }
        </section>

        @if (situacao() === 'abertas') {
          <section class="mt-10" aria-labelledby="contestacoes-titulo">
            <h2 id="contestacoes-titulo" class="bloco-titulo">Contestações</h2>
            <p class="ajuda mt-1">
              Quem teve algo removido ou pausado pediu para rever a decisão. Prazo de 24 h.
            </p>
            @if (carregandoContestacoes() && !contestacoes().length) {
              <p class="ajuda mt-4" role="status">Carregando as contestações…</p>
            } @else if (erroDasContestacoes(); as e) {
              <div class="caixa mt-4" role="alert">
                <p class="text-[16px] font-semibold">{{ e }}</p>
                <button type="button" class="botao-pequeno mt-3" (click)="lerContestacoes()">
                  Tentar de novo
                </button>
              </div>
            } @else if (!contestacoes().length) {
              <p class="caixa mt-4 text-center text-[15.5px] text-abeto-2">
                Nenhuma contestação para decidir.
              </p>
            } @else {
              <ul class="mt-4 grid gap-3">
                @for (c of contestacoes(); track c.id) {
                  <li>
                    <app-cartao-de-contestacao [contestacao]="c" (decidiu)="decidiu()" />
                  </li>
                }
              </ul>
            }
          </section>

          <app-quem-foi-bloqueado class="mt-10" />
        }

        <app-contas-suspensas class="mt-10" />

        <p class="ajuda mt-10">
          Registro de cada decisão guardado: quem decidiu, quando e por quê.
        </p>
      </div>
    </div>
  `,
})
export class DenunciasDaComunidade {
  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  protected readonly numero = numero;

  protected readonly situacao = signal<SituacaoDasDenuncias>('abertas');
  private readonly lista = signal<DenunciaNoPainel[]>([]);
  protected readonly carregando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly contestacoes = signal<ContestacaoNoPainel[]>([]);
  protected readonly carregandoContestacoes = signal(false);
  protected readonly erroDasContestacoes = signal<string | null>(null);
  private leitura = 0;

  /** Para decidir: do prazo mais curto para o mais longo. Decididas: na ordem do servidor. */
  protected readonly denuncias = computed(() =>
    this.situacao() === 'abertas'
      ? [...this.lista()].sort((a, b) => Date.parse(a.prazo) - Date.parse(b.prazo))
      : this.lista(),
  );

  protected readonly resumo = computed(() => {
    const c = this.painel.contagens();
    if (this.situacao() === 'decididas') return 'O registro do que já foi decidido.';
    if (!c) return 'Do prazo mais curto para o mais longo.';
    const n = c.denunciasAbertas + c.contestacoesAbertas;
    if (!n) return 'Tudo decidido. O registro de cada decisão fica guardado.';
    return `${n === 1 ? '1 para decidir' : numero(n) + ' para decidir'}, do prazo mais curto para o mais longo.`;
  });
  /** As pessoas com bloqueio que a equipe ainda não viu: a lista delas fica no fim, depois das contestações. */
  protected readonly bloqueios = computed(() =>
    this.situacao() === 'abertas' ? (this.painel.contagens()?.bloqueios ?? 0) : 0,
  );

  constructor() {
    // O que mudou numa visita anterior o servidor já conta: a lista vai ser lida agora.
    this.painel.suspensoes.set(new Map());
    effect(() => {
      this.situacao();
      untracked(() => void this.ler());
    });
    void this.lerContestacoes();
  }

  protected escolher(s: SituacaoDasDenuncias): void {
    if (s === this.situacao()) return;
    this.lista.set([]);
    this.situacao.set(s);
    if (s === 'abertas') void this.lerContestacoes();
  }

  protected async ler(): Promise<void> {
    const minha = ++this.leitura;
    const situacao = this.situacao();
    const suspensoes = this.painel.suspensoes();
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const lista = await this.painel.denuncias(situacao);
      if (minha !== this.leitura) return;
      this.lista.set(lista);
      // A lista nova já diz quem está suspenso (a não ser que isso tenha mudado enquanto ela chegava).
      if (suspensoes.size && this.painel.suspensoes() === suspensoes) {
        this.painel.suspensoes.set(new Map());
      }
    } catch (e) {
      if (minha !== this.leitura) return;
      this.erro.set(
        falhaDe(e, 'Não deu para carregar as denúncias. Confira a internet e tente de novo.'),
      );
    } finally {
      if (minha === this.leitura) this.carregando.set(false);
    }
  }

  protected async lerContestacoes(): Promise<void> {
    this.carregandoContestacoes.set(true);
    this.erroDasContestacoes.set(null);
    try {
      this.contestacoes.set(await this.painel.contestacoes());
    } catch (e) {
      this.erroDasContestacoes.set(
        falhaDe(e, 'Não deu para carregar as contestações. Confira a internet e tente de novo.'),
      );
    } finally {
      this.carregandoContestacoes.set(false);
    }
  }

  /** A lista fica longe no celular: o foco vai com a rolagem. */
  protected irParaOsBloqueados(): void {
    const titulo = this.documento.getElementById('bloqueados-titulo');
    titulo?.scrollIntoView({ block: 'start' });
    titulo?.focus({ preventScroll: true });
  }

  /** Uma decisão saiu: o cartão fica com a confirmação; as contagens das abas são lidas de novo. */
  protected decidiu(): void {
    void this.painel.atualizarContagens();
  }
}
