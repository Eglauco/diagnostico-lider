import { afterNextRender, Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { dia, diaEHora, EventoDoPedido, PedidoNoPainel, PedidosDaLojaApi, situacaoDoPedido } from './pedidos-api';

type Desfazer = 'recusar' | 'cancelar' | null;

/** O nome do evento antes do texto, quando o texto sozinho não diz o que foi (a etapa, a nota, o motivo). */
const NOME_DO_EVENTO: Record<string, string> = {
  etapa: 'Etapa',
  nota: 'Nota da equipe',
  cancelado: 'Cancelado',
  recusado: 'Recusado',
};

/**
 * Um pedido da Loja, para a equipe: o líder, a escolha, o endereço (só aqui e na planilha de quem entrega),
 * as etapas e o histórico, com o que dá para fazer agora: aprovar ou recusar (os itens que passam pela
 * equipe), avançar a etapa com o rastreio e a previsão, anotar e cancelar. Recusar e cancelar pedem o motivo,
 * que o líder recebe; os créditos voltam na hora. No celular, folha de baixo para cima; no computador, no meio.
 */
@Component({
  selector: 'app-pedido-detalhe',
  imports: [RouterLink],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './loja.css'],
  template: `
    <dialog #dialogo class="dialogo dialogo-largo dialogo-medio" aria-labelledby="pedido-titulo" (close)="fechou.emit()">
      <div class="flex flex-col">
        <header class="flex items-start justify-between gap-4 border-b border-linha px-5 pt-5 pb-4 sm:px-7 sm:pt-6">
          <div class="min-w-0">
            @if (pedido(); as p) {
              @let s = situacao()!;
              <span class="inline-flex min-h-7 items-center rounded-full px-2.5 text-[13px] font-semibold" [class]="s.classe">{{ s.texto }}</span>
              <h2 id="pedido-titulo" class="display mt-2 text-[26px] leading-tight font-bold break-words">{{ p.resumo.item }}</h2>
              <p class="mt-0.5 text-[14px] text-abeto-2">
                Pedido {{ p.resumo.numero }} · {{ diaEHora(p.resumo.feitoEm) }} · {{ numero(p.resumo.preco) }} créditos
              </p>
            } @else {
              <h2 id="pedido-titulo" class="display text-[26px] leading-tight font-bold">Pedido {{ numeroDoPedido() }}</h2>
            }
          </div>
          <button type="button" class="-mt-1 -mr-2 grid size-12 shrink-0 place-items-center rounded-full text-abeto-2 hover:bg-nevoa hover:text-abeto" aria-label="Fechar" (click)="fechar()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
          </button>
        </header>

        <div class="relative min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
          @if (erroAoAbrir(); as e) {
            <div role="alert">
              <p class="text-[16px] font-semibold">{{ e }}</p>
              <button type="button" class="botao-pequeno mt-3" (click)="carregar()">Tentar de novo</button>
            </div>
          } @else if (!pedido()) {
            <div class="grid place-items-center py-16" aria-busy="true">
              <span class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
              <span class="sr-only">Abrindo o pedido…</span>
            </div>
          } @else {
            @let p = pedido()!;
            @let r = p.resumo;
            @if (aviso(); as a) {
              <p class="rounded-2xl bg-ascensao-suave px-4 py-3 text-[15px] text-[#17714A]" role="status" tabindex="-1" #avisoFeito>{{ a }}</p>
            }
            @if (erro(); as e) {
              <p class="rounded-2xl bg-travada-suave px-4 py-3 text-[15px] text-[#A52B40]" role="alert">{{ e }}</p>
            }

            <!-- O que fazer agora. -->
            @if (p.podeAprovar) {
              <section class="acao-agora" aria-labelledby="agora-titulo">
                <h3 id="agora-titulo" class="text-[16px] font-semibold">Este pedido espera a sua confirmação</h3>
                <p class="ajuda mt-1">
                  Os {{ numero(r.preco) }} créditos estão reservados. Se você aprovar, ele segue para a próxima etapa; se recusar, os
                  créditos voltam na hora e o líder recebe o motivo.
                </p>
                <div class="mt-3 flex flex-col gap-2 sm:flex-row">
                  <button type="button" class="botao-primario" [attr.aria-busy]="fazendo() === 'aprovar'" [disabled]="!!fazendo()" (click)="aprovar()">
                    {{ fazendo() === 'aprovar' ? 'Aprovando…' : 'Aprovar o pedido' }}
                  </button>
                  <button type="button" class="botao-secundario" [disabled]="!!fazendo()" (click)="pedirMotivo('recusar')">Recusar</button>
                </div>
              </section>
            } @else if (p.podeAvancar && p.opcao) {
              <p class="acao-agora text-[15px]">
                Este pedido fica como “{{ r.etapas.at(-1) }}” sozinho, duas horas depois do fim do encontro.
              </p>
            } @else if (p.podeAvancar) {
              <section class="acao-agora" aria-labelledby="agora-titulo">
                <h3 id="agora-titulo" class="text-[16px] font-semibold">Próxima etapa: {{ p.proximaEtapa }}</h3>
                <p class="ajuda mt-1">O líder recebe o aviso no sino{{ r.fisico ? ' e, quando sair para entrega, por e-mail com o rastreio' : '' }}.</p>
                <div class="mt-3 grid gap-3 sm:grid-cols-2 sm:items-end">
                  @if (r.fisico) {
                    <div>
                      <label class="campo-rotulo" for="avanco-rastreio">Rastreio <span class="font-normal text-abeto-2">(opcional)</span></label>
                      <input id="avanco-rastreio" class="campo" type="text" maxlength="60" autocapitalize="characters" spellcheck="false" [value]="r.rastreio ?? ''" />
                    </div>
                  }
                  @if (r.etapas[r.etapa + 2]; as depois) {
                    <div>
                      <label class="campo-rotulo" for="avanco-previsto">Quando deve ficar "{{ depois }}" <span class="font-normal text-abeto-2">(opcional)</span></label>
                      <input id="avanco-previsto" class="campo" type="date" />
                    </div>
                  }
                </div>
                <button
                  type="button"
                  class="botao-primario mt-3"
                  [attr.aria-busy]="fazendo() === 'avancar'"
                  [disabled]="!!fazendo()"
                  (click)="avancar()"
                >
                  {{ fazendo() === 'avancar' ? 'Guardando…' : 'Marcar "' + p.proximaEtapa + '"' }}
                </button>
              </section>
            }

            <section aria-labelledby="lider-titulo">
              <h3 id="lider-titulo" class="titulo-bloco">Quem pediu</h3>
              <dl class="dados mt-2">
                <div><dt>Líder</dt><dd>{{ r.lider }}</dd></div>
                @if (r.email) {
                  <div><dt>E-mail</dt><dd class="break-all">{{ r.email }}</dd></div>
                }
                <div><dt>Saldo agora</dt><dd>{{ numero(p.saldoDoLider) }} créditos</dd></div>
              </dl>
              <a class="botao-pequeno mt-3" [routerLink]="['/administrador/loja/creditos']" [queryParams]="{ conta: r.contaId }">
                Ver os créditos de {{ primeiroNome(r.lider) }}
              </a>
            </section>

            @if (p.opcao || r.escolha || p.linkDaSala) {
              <section aria-labelledby="escolha-titulo">
                <h3 id="escolha-titulo" class="titulo-bloco">A escolha</h3>
                @if (r.escolha) {
                  <p class="mt-2 text-[15px] break-words">{{ r.escolha }}</p>
                }
                @if (p.linkDaSala; as sala) {
                  <p class="mt-2 text-[14px] text-abeto-2">
                    Sala: <a class="font-semibold text-abeto underline" [href]="sala" target="_blank" rel="noopener">{{ sala }}</a>
                    (o líder vê o link de um dia antes até uma hora depois do fim)
                  </p>
                }
              </section>
            }

            @if (r.fisico) {
              <section aria-labelledby="endereco-titulo">
                <h3 id="endereco-titulo" class="titulo-bloco">Endereço de entrega</h3>
                @if (p.endereco; as e) {
                  <address class="endereco mt-2">
                    <strong>{{ e.nome }}</strong><br />
                    {{ e.rua }}, {{ e.numero }}{{ e.complemento ? ', ' + e.complemento : '' }}<br />
                    {{ e.bairro }} · {{ e.cidade }}/{{ e.uf }}<br />
                    CEP {{ e.cep }}
                  </address>
                  <div class="mt-3 flex flex-wrap items-center gap-2">
                    <button type="button" class="botao-pequeno" (click)="copiarEndereco()">{{ copiado() ? 'Endereço copiado' : 'Copiar o endereço' }}</button>
                    <p class="ajuda">Só a equipe e quem entrega veem. Nenhuma empresa vê. Apagamos 90 dias depois da entrega.</p>
                  </div>
                } @else if (p.enderecoApagadoEm) {
                  <p class="ajuda mt-2">Endereço apagado em {{ dia(p.enderecoApagadoEm) }} (90 dias depois da entrega). Fica só a cidade: {{ r.cidade }}.</p>
                }
              </section>
            }

            @if (r.situacao === 'aberto' && !r.aguardaAprovacao && !p.opcao) {
              <section aria-labelledby="envio-titulo">
                <h3 id="envio-titulo" class="titulo-bloco">{{ r.fisico ? 'Rastreio e previsão' : 'Previsão' }}</h3>
                <div class="mt-2 grid gap-3 sm:grid-cols-2 sm:items-end">
                  @if (r.fisico) {
                    <form (submit)="salvarRastreio($event, rastreio.value)">
                      <label class="campo-rotulo" for="pedido-rastreio">Código de rastreio</label>
                      <div class="flex gap-2">
                        <input id="pedido-rastreio" class="campo" type="text" maxlength="60" autocapitalize="characters" spellcheck="false" [value]="r.rastreio ?? ''" #rastreio />
                        <button type="submit" class="botao-pequeno shrink-0" [disabled]="!!fazendo()">Guardar</button>
                      </div>
                    </form>
                  }
                  <form (submit)="salvarPrevisao($event, previsto.value)">
                    <label class="campo-rotulo" for="pedido-previsto">Quando deve ficar "{{ p.proximaEtapa ?? r.etapas.at(-1) }}"</label>
                    <div class="flex gap-2">
                      <input id="pedido-previsto" class="campo" type="date" [value]="r.previsto ? r.previsto.slice(0, 10) : ''" #previsto />
                      <button type="submit" class="botao-pequeno shrink-0" [disabled]="!!fazendo()">Guardar</button>
                    </div>
                  </form>
                </div>
              </section>
            }

            <section aria-labelledby="etapas-titulo">
              <h3 id="etapas-titulo" class="titulo-bloco">Etapas</h3>
              <ol class="etapas mt-2">
                @for (e of r.etapas; track $index; let i = $index) {
                  <li [class.feita]="r.situacao !== 'cancelado' && r.situacao !== 'recusado' && i <= r.etapa">
                    <span class="marca" aria-hidden="true"></span>{{ e }}
                    <span class="sr-only">{{ i <= r.etapa ? '(feita)' : '(a seguir)' }}</span>
                  </li>
                }
              </ol>
              @if (p.motivo) {
                <p class="mt-3 text-[15px]"><strong class="font-semibold">Motivo:</strong> {{ p.motivo }}</p>
              }
            </section>

            <section aria-labelledby="historico-titulo">
              <h3 id="historico-titulo" class="titulo-bloco">Histórico</h3>
              <ul class="historico mt-2">
                @for (ev of p.eventos; track $index) {
                  <li>
                    <p class="text-[15px] break-words">
                      @if (nomeDoEvento(ev); as nome) {
                        <strong class="font-semibold">{{ nome }}</strong> ·
                      }
                      {{ textoDoEvento(ev) }}
                    </p>
                    <p class="text-[13px] text-abeto-2">{{ diaEHora(ev.em) }}{{ ev.quem ? ' · ' + ev.quem : '' }}</p>
                  </li>
                }
              </ul>
              <form class="mt-4" (submit)="anotar($event, nota)">
                <label class="campo-rotulo" for="pedido-nota">Nota da equipe <span class="font-normal text-abeto-2">(o líder não vê)</span></label>
                <textarea id="pedido-nota" class="campo area" rows="2" maxlength="500" #nota></textarea>
                <button type="submit" class="botao-pequeno mt-2" [disabled]="!!fazendo()">Adicionar nota</button>
              </form>
            </section>
          }
        </div>

        @if ((pedido()?.podeCancelar && !pedido()?.podeAprovar) || desfazer()) {
          <footer class="border-t border-linha px-5 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-7">
            @if (desfazer(); as d) {
              <form (submit)="confirmarDesfazer($event, motivo.value)">
                <label class="campo-rotulo" for="pedido-motivo">
                  {{ d === 'recusar' ? 'Por que não dá para atender?' : 'Por que cancelar este pedido?' }}
                </label>
                <textarea
                  id="pedido-motivo"
                  class="campo area"
                  rows="2"
                  maxlength="300"
                  #motivo
                  [attr.aria-invalid]="!!erroDoMotivo()"
                  [attr.aria-describedby]="erroDoMotivo() ? 'pedido-motivo-erro' : 'pedido-motivo-ajuda'"
                ></textarea>
                @if (erroDoMotivo(); as e) {
                  <p id="pedido-motivo-erro" class="erro-campo">{{ e }}</p>
                } @else {
                  <p id="pedido-motivo-ajuda" class="ajuda mt-1">O líder recebe este texto no sino e por e-mail. Os créditos voltam na hora.</p>
                }
                <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <button type="button" class="botao-secundario" (click)="desfazer.set(null)">Voltar</button>
                  <button type="submit" class="botao-perigo" [attr.aria-busy]="fazendo() === d" [disabled]="!!fazendo()">
                    {{ d === 'recusar' ? 'Recusar e devolver os créditos' : 'Cancelar e devolver os créditos' }}
                  </button>
                </div>
              </form>
            } @else {
              <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p class="text-[14px] text-abeto-2">Cancelar devolve os créditos ao líder e avisa por e-mail.</p>
                <button type="button" class="botao-pequeno texto-perigo shrink-0" (click)="pedirMotivo('cancelar')">Cancelar o pedido</button>
              </div>
            }
          </footer>
        }
      </div>
    </dialog>
  `,
})
export class PedidoDetalhe {
  private readonly api = inject(PedidosDaLojaApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  /** O número do pedido aberto. */
  readonly numeroDoPedido = input.required<string>();
  readonly fechou = output<void>();
  /** O pedido mudou (a fila e o resumo releem). */
  readonly mudou = output<void>();

  protected readonly numero = numero;
  protected readonly dia = dia;
  protected readonly diaEHora = diaEHora;

  protected readonly pedido = signal<PedidoNoPainel | null>(null);
  protected readonly erroAoAbrir = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly fazendo = signal<string | null>(null);
  protected readonly desfazer = signal<Desfazer>(null);
  protected readonly erroDoMotivo = signal<string | null>(null);
  protected readonly copiado = signal(false);
  protected readonly situacao = computed(() => {
    const p = this.pedido();
    return p ? situacaoDoPedido(p.resumo) : null;
  });

  constructor() {
    afterNextRender(() => {
      this.dialogo().nativeElement.showModal();
      void this.carregar();
    });
  }

  protected async carregar(): Promise<void> {
    this.erroAoAbrir.set(null);
    try {
      this.pedido.set(await this.api.pedido(this.numeroDoPedido()));
    } catch (e) {
      this.erroAoAbrir.set(problemaDe(e).detail ?? 'Não deu para abrir o pedido.');
    }
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  protected primeiroNome(nome: string): string {
    return nome.split(' ')[0];
  }

  protected nomeDoEvento(ev: EventoDoPedido): string | null {
    if (ev.tipo === 'cancelado' && !ev.quem) return null;
    return NOME_DO_EVENTO[ev.tipo] ?? null;
  }

  /** O texto do evento para a equipe (o cancelamento do próprio líder vem escrito para ele). */
  protected textoDoEvento(ev: EventoDoPedido): string {
    if (ev.tipo === 'cancelado' && !ev.quem) return 'Cancelado pelo líder; créditos devolvidos';
    return ev.texto;
  }

  /** Faz a ação, mostra o resultado e avisa a fila. */
  private async fazer(qual: string, acao: () => Promise<PedidoNoPainel>, feito: string): Promise<boolean> {
    if (this.fazendo()) return false;
    this.fazendo.set(qual);
    this.erro.set(null);
    this.aviso.set(null);
    try {
      this.pedido.set(await acao());
      this.aviso.set(feito);
      this.mudou.emit();
      return true;
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para guardar agora. Tente de novo.');
      return false;
    } finally {
      this.fazendo.set(null);
    }
  }

  protected aprovar(): void {
    void this.fazer('aprovar', () => this.api.aprovar(this.numeroDoPedido()), 'Pedido aprovado. O líder já foi avisado.');
  }

  protected avancar(): void {
    const rastreio = (document.getElementById('avanco-rastreio') as HTMLInputElement | null)?.value ?? null;
    const previsto = (document.getElementById('avanco-previsto') as HTMLInputElement | null)?.value ?? null;
    const etapa = this.pedido()?.proximaEtapa;
    void this.fazer(
      'avancar',
      () => this.api.avancar(this.numeroDoPedido(), rastreio?.trim() || null, previsto || null),
      `Etapa "${etapa}" marcada. O líder já foi avisado.`,
    );
  }

  protected salvarRastreio(evento: Event, rastreio: string): void {
    evento.preventDefault();
    void this.fazer('rastreio', () => this.api.rastreio(this.numeroDoPedido(), rastreio.trim() || null), 'Rastreio guardado.');
  }

  protected salvarPrevisao(evento: Event, previsto: string): void {
    evento.preventDefault();
    void this.fazer('previsao', () => this.api.previsao(this.numeroDoPedido(), previsto || null), 'Previsão guardada.');
  }

  protected async anotar(evento: Event, campo: HTMLTextAreaElement): Promise<void> {
    evento.preventDefault();
    const texto = campo.value.trim();
    if (!texto) {
      this.erro.set('Escreva a nota antes de adicionar.');
      return;
    }
    if (await this.fazer('nota', () => this.api.nota(this.numeroDoPedido(), texto), 'Nota adicionada ao histórico.')) {
      campo.value = '';
    }
  }

  protected pedirMotivo(qual: Desfazer): void {
    this.erroDoMotivo.set(null);
    this.desfazer.set(qual);
    setTimeout(() => document.getElementById('pedido-motivo')?.focus());
  }

  protected async confirmarDesfazer(evento: Event, motivo: string): Promise<void> {
    evento.preventDefault();
    const qual = this.desfazer();
    if (!qual) return;
    const m = motivo.trim();
    if (m.length < 5) {
      this.erroDoMotivo.set('Escreva o motivo, com pelo menos 5 letras. O líder vai ler.');
      document.getElementById('pedido-motivo')?.focus();
      return;
    }
    this.erroDoMotivo.set(null);
    const ok = await this.fazer(
      qual,
      () => (qual === 'recusar' ? this.api.recusar(this.numeroDoPedido(), m) : this.api.cancelar(this.numeroDoPedido(), m)),
      qual === 'recusar' ? 'Pedido recusado. Os créditos voltaram para o líder.' : 'Pedido cancelado. Os créditos voltaram para o líder.',
    );
    if (ok) this.desfazer.set(null);
  }

  protected async copiarEndereco(): Promise<void> {
    const e = this.pedido()?.endereco;
    if (!e) return;
    const texto = `${e.nome}\n${e.rua}, ${e.numero}${e.complemento ? ', ' + e.complemento : ''}\n${e.bairro} · ${e.cidade}/${e.uf}\nCEP ${e.cep}`;
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2500);
    } catch {
      this.copiado.set(false);
    }
  }
}
