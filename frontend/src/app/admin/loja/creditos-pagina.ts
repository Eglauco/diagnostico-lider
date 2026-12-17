import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { LojaAbas } from './loja-abas';
import { CreditosDaConta, diaEHora, MovimentoDaConta, PedidosDaLojaApi, SaldoDaConta, situacaoDoPedido } from './pedidos-api';

type Sentido = 'dar' | 'tirar';

/** O nome de cada tipo de movimento no extrato da equipe. */
const TIPO: Record<string, string> = {
  ganho: 'Ganho',
  'boas-vindas': 'Boas-vindas',
  troca: 'Troca',
  devolucao: 'Devolução',
  ajuste: 'Ajuste da equipe',
};

/**
 * Store › Créditos: o saldo de cada pessoa (busca por nome ou e-mail) e, aberta uma conta (?conta=), o extrato,
 * os pedidos e o ajuste da equipe. O ajuste entra no extrato do líder com o motivo e o nome de quem fez; o
 * saldo nunca fica negativo. Os créditos são 1 a cada 10 pontos do ranking, mais as boas-vindas e os ajustes,
 * menos as trocas.
 */
@Component({
  selector: 'app-creditos-pagina',
  imports: [LojaAbas, RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './loja.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-loja-abas atual="creditos" />

      @if (!conta()) {
        <div class="mt-6 max-w-2xl">
          <p class="rotulo-secao">Store</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Créditos</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            Cada 10 pontos do ranking viram 1 crédito, e os créditos não vencem. Abra uma pessoa para ver o extrato, os pedidos e
            fazer um ajuste.
          </p>
        </div>

        <div class="mt-6 max-w-xl">
          <label for="busca-creditos" class="sr-only">Buscar por nome ou e-mail</label>
          <input
            id="busca-creditos"
            class="campo"
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            placeholder="Buscar por nome ou e-mail"
            [value]="busca()"
            (input)="buscar($any($event.target).value)"
          />
        </div>

        @if (carregandoLista() && !saldos().length) {
          <div class="grid place-items-center py-16" aria-busy="true">
            <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
            <span class="sr-only">Carregando os saldos…</span>
          </div>
        } @else if (erroDaLista(); as e) {
          <div class="bloco mt-4" role="alert">
            <p class="text-[16px] font-semibold">{{ e }}</p>
            <button type="button" class="botao-pequeno mt-3" (click)="carregarLista()">Tentar de novo</button>
          </div>
        } @else if (!saldos().length) {
          <div class="bloco mt-4 text-center">
            <p class="text-[16px] font-semibold">{{ busca() ? 'Ninguém com esta busca.' : 'Ninguém tem créditos ainda.' }}</p>
          </div>
        } @else {
          <p class="ajuda mt-4" aria-live="polite">
            {{ saldos().length === 1 ? '1 pessoa' : numero(saldos().length) + ' pessoas' }}{{ busca() ? '' : ', do maior saldo para o menor' }}
          </p>
          <ul class="mt-2 grid gap-2">
            @for (s of saldos(); track s.contaId) {
              <li>
                <button type="button" class="pedido-linha conta-linha" (click)="abrir(s.contaId)" [attr.aria-label]="s.nome + ': ' + numero(s.saldo) + ' créditos. Abrir o extrato'">
                  <span class="avatar-letra" aria-hidden="true">{{ inicial(s.nome) }}</span>
                  <span class="min-w-0">
                    <span class="block truncate text-[15.5px] font-semibold">{{ s.nome }}</span>
                    <span class="block truncate text-[13.5px] text-abeto-2">{{ s.email }}</span>
                  </span>
                  <span class="text-right">
                    <span class="block text-[17px] font-bold tabular-nums">{{ numero(s.saldo) }}</span>
                    <span class="block text-[12.5px] text-abeto-2">créditos</span>
                  </span>
                </button>
              </li>
            }
          </ul>
        }
      } @else {
        <button type="button" class="botao-pequeno mt-6" (click)="voltar()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M15 6l-6 6 6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          Todos os saldos
        </button>

        @if (erroDaConta(); as e) {
          <div class="bloco mt-4" role="alert">
            <p class="text-[16px] font-semibold">{{ e }}</p>
            <button type="button" class="botao-pequeno mt-3" (click)="carregarConta()">Tentar de novo</button>
          </div>
        } @else if (!detalhe()) {
          <div class="grid place-items-center py-16" aria-busy="true">
            <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
            <span class="sr-only">Abrindo o extrato…</span>
          </div>
        } @else {
          @let c = detalhe()!;
          <div class="mt-5">
            <p class="rotulo-secao">{{ c.empresa ?? 'Sem empresa' }}</p>
            <h1 class="display mt-2 text-[34px] leading-none font-bold break-words sm:text-[44px]">{{ c.nome }}</h1>
            <p class="mt-2 text-[15px] break-all text-abeto-2">{{ c.email }}</p>
          </div>

          <dl class="mt-5 grid grid-cols-3 gap-3 lg:max-w-3xl">
            <div class="cartao kpi">
              <dt>Saldo</dt>
              <dd>{{ numero(c.saldo) }}</dd>
            </div>
            <div class="cartao kpi">
              <dt>Ganhos</dt>
              <dd>{{ numero(c.ganhos) }}</dd>
            </div>
            <div class="cartao kpi">
              <dt>Trocados</dt>
              <dd>{{ numero(c.trocados) }}</dd>
            </div>
          </dl>

          <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
            <div class="grid gap-6">
              <section class="bloco" aria-labelledby="extrato-titulo">
                <h2 id="extrato-titulo" class="bloco-titulo">Extrato</h2>
                @if (!c.movimentos.length) {
                  <p class="ajuda mt-2">Nenhum movimento ainda.</p>
                } @else {
                  <ul class="mt-3 divide-y divide-linha">
                    @for (m of c.movimentos; track m.id) {
                      <li class="flex items-start justify-between gap-4 py-3">
                        <div class="min-w-0">
                          <p class="text-[15px] font-semibold break-words">{{ m.titulo }}</p>
                          <p class="text-[13.5px] text-abeto-2 break-words">
                            {{ tipo(m) }}{{ diaEHora(m.quando) }}{{ m.detalhe ? ' · ' + m.detalhe : '' }}
                          </p>
                          @if (m.pedido) {
                            <a class="mt-1 inline-flex min-h-11 items-center text-[14px] font-semibold underline" [routerLink]="['/administrador/store']" [queryParams]="{ pedido: m.pedido }">
                              Pedido {{ m.pedido }}
                            </a>
                          }
                        </div>
                        <p class="shrink-0 text-[16px] font-bold tabular-nums" [class.valor-negativo]="m.valor < 0" [class.valor-positivo]="m.valor > 0">
                          {{ m.valor > 0 ? '+' : '' }}{{ numero(m.valor) }}
                        </p>
                      </li>
                    }
                  </ul>
                }
              </section>

              @if (c.pedidos.length) {
                <section class="bloco" aria-labelledby="pedidos-conta-titulo">
                  <h2 id="pedidos-conta-titulo" class="bloco-titulo">Pedidos</h2>
                  <ul class="mt-3 grid gap-2">
                    @for (p of c.pedidos; track p.numero) {
                      @let s = situacao(p);
                      <li>
                        <a class="pedido-linha pedido-simples" [routerLink]="['/administrador/store']" [queryParams]="{ pedido: p.numero }">
                          <span class="min-w-0">
                            <span class="block truncate text-[15px] font-semibold">{{ p.item }}</span>
                            <span class="block truncate text-[13.5px] text-abeto-2">nº {{ p.numero }} · {{ diaEHora(p.feitoEm) }} · {{ numero(p.preco) }} créditos</span>
                          </span>
                          <span class="inline-flex min-h-7 items-center rounded-full px-2.5 text-[12.5px] font-semibold whitespace-nowrap" [class]="s.classe">{{ s.texto }}</span>
                        </a>
                      </li>
                    }
                  </ul>
                </section>
              }
            </div>

            <!-- O ajuste da equipe. -->
            <section class="bloco -order-1 lg:sticky lg:top-24 lg:order-none" aria-labelledby="ajuste-titulo">
              <h2 id="ajuste-titulo" class="bloco-titulo">Ajustar o saldo</h2>
              <p class="ajuda mt-1">
                Para corrigir um erro ou dar um bônus combinado. Entra no extrato de {{ primeiroNome(c.nome) }} com o motivo e o seu nome.
              </p>
              @if (avisoDoAjuste(); as a) {
                <p class="mt-3 rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] text-[#17714A]" role="status">{{ a }}</p>
              }
              <form class="mt-4 grid gap-4" (submit)="ajustar($event)" novalidate>
                <div class="segmentado" role="group" aria-label="Dar ou tirar créditos">
                  <button type="button" [attr.aria-pressed]="sentido() === 'dar'" (click)="mudarSentido('dar')">Dar créditos</button>
                  <button type="button" [attr.aria-pressed]="sentido() === 'tirar'" (click)="mudarSentido('tirar')">Tirar créditos</button>
                </div>
                <div>
                  <label class="campo-rotulo" for="ajuste-valor">Quantos créditos</label>
                  <input
                    id="ajuste-valor"
                    class="campo"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    maxlength="7"
                    [value]="valorTexto()"
                    (input)="mudarValor($any($event.target))"
                    [attr.aria-invalid]="!!erroDoValor()"
                    [attr.aria-describedby]="erroDoValor() ? 'ajuste-valor-erro' : null"
                  />
                  @if (erroDoValor(); as e) {
                    <p id="ajuste-valor-erro" class="erro-campo">{{ e }}</p>
                  }
                </div>
                <div>
                  <label class="campo-rotulo" for="ajuste-motivo">Motivo</label>
                  <textarea
                    id="ajuste-motivo"
                    class="campo area"
                    rows="3"
                    maxlength="300"
                    [value]="motivo()"
                    (input)="motivo.set($any($event.target).value); erroDoMotivo.set(null)"
                    [attr.aria-invalid]="!!erroDoMotivo()"
                    [attr.aria-describedby]="erroDoMotivo() ? 'ajuste-motivo-erro' : 'ajuste-motivo-ajuda'"
                  ></textarea>
                  @if (erroDoMotivo(); as e) {
                    <p id="ajuste-motivo-erro" class="erro-campo">{{ e }}</p>
                  } @else {
                    <p id="ajuste-motivo-ajuda" class="ajuda mt-1">{{ primeiroNome(c.nome) }} lê este texto no extrato.</p>
                  }
                </div>
                @if (erroDoAjuste(); as e) {
                  <p class="erro-campo" role="alert">{{ e }}</p>
                }
                <button type="submit" class="botao-primario" [attr.aria-busy]="ajustando()" [disabled]="ajustando()">{{ textoDoBotao() }}</button>
              </form>
            </section>
          </div>
        }
      }
    </main>
  `,
  styles: `
    .conta-linha {
      grid-template-columns: 44px minmax(0, 1fr) auto;
    }
    .pedido-simples {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .avatar-letra {
      display: grid;
      width: 44px;
      height: 44px;
      place-items: center;
      border-radius: 999px;
      background: var(--color-nevoa);
      color: var(--color-abeto);
      font-size: 17px;
      font-weight: 700;
    }
    .valor-positivo {
      color: #17714a;
    }
    .valor-negativo {
      color: #a52b40;
    }
  `,
})
export class CreditosPagina {
  private readonly api = inject(PedidosDaLojaApi);
  private readonly router = inject(Router);

  /** ?conta=: a conta aberta. */
  readonly conta = input<string | undefined>();

  protected readonly numero = numero;
  protected readonly diaEHora = diaEHora;
  protected readonly situacao = situacaoDoPedido;

  protected readonly busca = signal('');
  protected readonly saldos = signal<SaldoDaConta[]>([]);
  protected readonly carregandoLista = signal(false);
  protected readonly erroDaLista = signal<string | null>(null);
  protected readonly detalhe = signal<CreditosDaConta | null>(null);
  protected readonly erroDaConta = signal<string | null>(null);

  protected readonly sentido = signal<Sentido>('dar');
  protected readonly valorTexto = signal('');
  protected readonly motivo = signal('');
  protected readonly erroDoValor = signal<string | null>(null);
  protected readonly erroDoMotivo = signal<string | null>(null);
  protected readonly erroDoAjuste = signal<string | null>(null);
  protected readonly avisoDoAjuste = signal<string | null>(null);
  protected readonly ajustando = signal(false);
  private esperaDaBusca: ReturnType<typeof setTimeout> | undefined;
  private leitura = 0;

  protected readonly textoDoBotao = computed(() => {
    if (this.ajustando()) return 'Guardando…';
    const n = Number(this.valorTexto());
    const quantos = n > 0 ? `${numero(n)} ${n === 1 ? 'crédito' : 'créditos'}` : 'créditos';
    return this.sentido() === 'dar' ? `Dar ${quantos}` : `Tirar ${quantos}`;
  });

  constructor() {
    void this.carregarLista();
    // A conta da URL: abre e relê quando muda (o "voltar" do navegador também).
    effect(() => {
      const id = this.conta();
      untracked(() => {
        this.detalhe.set(null);
        this.limparAjuste();
        if (id) void this.carregarConta();
      });
    });
  }

  protected async carregarLista(): Promise<void> {
    const minha = ++this.leitura;
    this.carregandoLista.set(true);
    this.erroDaLista.set(null);
    try {
      const lista = await this.api.saldos(this.busca());
      if (minha === this.leitura) this.saldos.set(lista);
    } catch (e) {
      if (minha === this.leitura) this.erroDaLista.set(problemaDe(e).detail ?? 'Não deu para carregar os saldos.');
    } finally {
      if (minha === this.leitura) this.carregandoLista.set(false);
    }
  }

  protected async carregarConta(): Promise<void> {
    const id = Number(this.conta());
    if (!id) return;
    this.erroDaConta.set(null);
    try {
      this.detalhe.set(await this.api.creditos(id));
    } catch (e) {
      this.erroDaConta.set(problemaDe(e).detail ?? 'Não deu para abrir o extrato.');
    }
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.esperaDaBusca);
    this.esperaDaBusca = setTimeout(() => void this.carregarLista(), 300);
  }

  protected abrir(conta: number): void {
    void this.router.navigate([], { queryParams: { conta } });
  }

  protected voltar(): void {
    void this.router.navigate([], { queryParams: { conta: null } });
    void this.carregarLista();
  }

  protected inicial(nome: string): string {
    return (nome.trim()[0] ?? '?').toUpperCase();
  }

  protected primeiroNome(nome: string): string {
    return nome.split(' ')[0];
  }

  /** O tipo antes da data, quando o título não diz (o ajuste já se chama "Ajuste da equipe"). */
  protected tipo(m: MovimentoDaConta): string {
    const nome = TIPO[m.tipo] ?? m.tipo;
    return nome === m.titulo ? '' : nome + ' · ';
  }

  protected mudarSentido(sentido: Sentido): void {
    this.sentido.set(sentido);
    this.erroDoValor.set(null);
  }

  /** Só os algarismos ficam no campo. */
  protected mudarValor(campo: HTMLInputElement): void {
    const limpo = campo.value.replace(/\D/g, '');
    if (campo.value !== limpo) campo.value = limpo;
    this.valorTexto.set(limpo);
    this.erroDoValor.set(null);
  }

  private limparAjuste(): void {
    this.sentido.set('dar');
    this.valorTexto.set('');
    this.motivo.set('');
    this.erroDoValor.set(null);
    this.erroDoMotivo.set(null);
    this.erroDoAjuste.set(null);
    this.avisoDoAjuste.set(null);
  }

  protected async ajustar(evento: Event): Promise<void> {
    evento.preventDefault();
    const c = this.detalhe();
    if (!c || this.ajustando()) return;
    const n = Number(this.valorTexto());
    const m = this.motivo().trim();
    this.erroDoValor.set(!n ? 'Informe quantos créditos.' : n > 100_000 ? 'Até 100.000 créditos por ajuste.' : null);
    if (!this.erroDoValor() && this.sentido() === 'tirar' && n > c.saldo) {
      this.erroDoValor.set(`O saldo não pode ficar negativo: ${this.primeiroNome(c.nome)} tem ${numero(c.saldo)} créditos.`);
    }
    this.erroDoMotivo.set(m.length < 5 ? 'Escreva o motivo, com pelo menos 5 letras.' : null);
    if (this.erroDoValor()) {
      document.getElementById('ajuste-valor')?.focus();
      return;
    }
    if (this.erroDoMotivo()) {
      document.getElementById('ajuste-motivo')?.focus();
      return;
    }
    const valor = this.sentido() === 'dar' ? n : -n;
    this.ajustando.set(true);
    this.erroDoAjuste.set(null);
    this.avisoDoAjuste.set(null);
    try {
      this.detalhe.set(await this.api.ajustar(c.contaId, valor, m));
      this.valorTexto.set('');
      this.motivo.set('');
      this.avisoDoAjuste.set(
        `${valor > 0 ? 'Demos' : 'Tiramos'} ${numero(Math.abs(valor))} ${Math.abs(valor) === 1 ? 'crédito' : 'créditos'}. O ajuste já está no extrato.`,
      );
    } catch (e) {
      const p = problemaDe(e);
      const texto = p.detail ?? 'Não deu para guardar o ajuste. Tente de novo.';
      if (p.campos?.['valor']) this.erroDoValor.set(p.campos['valor']);
      else if (p.campos?.['motivo']) this.erroDoMotivo.set(p.campos['motivo']);
      else this.erroDoAjuste.set(texto);
    } finally {
      this.ajustando.set(false);
    }
  }
}
