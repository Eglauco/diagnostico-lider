import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength, validate } from '@angular/forms/signals';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import {
  CadastroDaOpcao,
  deCampoDeDataEHora,
  inteiroDe,
  ItemNoPainel,
  ItensApi,
  OpcaoNoPainel,
  paraCampoDeDataEHora,
} from './itens-api';

type Campo = 'inicio' | 'vagas' | 'linkDaSala';

interface FormularioDaOpcao {
  inicio: string;
  vagas: string;
  linkDaSala: string;
}

const VAZIO: FormularioDaOpcao = { inicio: '', vagas: '', linkDaSala: '' };
/** Os pedidos de uma turma fecham um dia antes do início (RegrasDaLoja.TURMA_FECHA_ANTES). */
const FECHA_ANTES = 24 * 60 * 60 * 1000;

interface OpcaoNaTela {
  opcao: OpcaoNoPainel;
  titulo: string;
  /** O link da sala, ou que ele ainda falta. */
  detalhe: string;
  ocupacao: string;
  estado: { rotulo: string; aberta: boolean };
}

/** O que a opção já é, para mandar de volta numa mudança (o servidor troca tudo de uma vez). */
function cadastroDe(o: OpcaoNoPainel, ativa = o.ativa): CadastroDaOpcao {
  return {
    rotulo: o.rotulo,
    detalhe: o.detalhe,
    inicio: o.inicio,
    vagas: o.vagas,
    linkDaSala: o.linkDaSala,
    ativa,
  };
}

function plural(n: number, um: string, muitos: string): string {
  return n === 1 ? `1 ${um}` : `${numero(n)} ${muitos}`;
}

/**
 * As turmas e horários, quando o líder escolhe uma turma no pedido (as datas, com vagas e o link da sala):
 * criar, editar, desativar e remover. Uma turma que já tem pedidos não some ao remover: fica inativa, e os
 * pedidos continuam mostrando a turma.
 */
@Component({
  selector: 'app-opcoes-secao',
  imports: [FormField],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css'],
  template: `
    <section class="bloco" aria-labelledby="titulo-opcoes">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-opcoes" class="bloco-titulo" tabindex="-1">Turmas e horários</h2>
        <button type="button" class="botao-pequeno" (click)="abrir(null)">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" stroke-linecap="round" />
          </svg>
          Nova turma
        </button>
      </div>
      <p class="ajuda mt-1">
        O líder escolhe uma das turmas ativas com vaga. Os pedidos de cada turma fecham um dia antes
        do início, e o link da sala aparece para quem reservou a partir de um dia antes.
      </p>

      <ul class="mt-4 grid gap-3">
        @for (v of lista(); track v.opcao.id) {
          <li class="opcao-linha" [class.inativa]="!v.opcao.ativa">
            <div class="min-w-0 flex-1">
              <p class="text-[16px] leading-snug font-semibold first-letter:uppercase">
                {{ v.titulo }}
              </p>
              <p class="mt-0.5 text-[14px] leading-snug break-words text-abeto-2">
                {{ v.detalhe }}
              </p>
              <p
                class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-abeto-2"
              >
                <span class="chip-opcao" [class.aberta]="v.estado.aberta">
                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                    @if (v.estado.aberta) {
                      <circle cx="5" cy="5" r="4" fill="currentColor" />
                    } @else {
                      <circle
                        cx="5"
                        cy="5"
                        r="3.4"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.4"
                      />
                    }
                  </svg>
                  {{ v.estado.rotulo }}
                </span>
                <span class="tabular-nums">{{ v.ocupacao }}</span>
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="botao-pequeno"
                [attr.data-opcao]="v.opcao.id"
                data-acao="editar"
                (click)="abrir(v.opcao)"
                [attr.aria-label]="'Editar ' + v.titulo"
              >
                Editar
              </button>
              <button
                type="button"
                class="botao-pequeno"
                [disabled]="alternando() === v.opcao.id"
                (click)="alternar(v.opcao)"
                [attr.aria-label]="(v.opcao.ativa ? 'Desativar ' : 'Reativar ') + v.titulo"
              >
                {{ v.opcao.ativa ? 'Desativar' : 'Reativar' }}
              </button>
              <button
                type="button"
                class="botao-pequeno perigo"
                (click)="pedirRemocao(v.opcao)"
                [attr.aria-label]="'Remover ' + v.titulo"
              >
                Remover
              </button>
            </div>
          </li>
        } @empty {
          <li class="rounded-2xl bg-[#FBF0DC] px-4 py-3 text-[14.5px] leading-snug text-[#6b4300]">
            Nenhuma turma ainda: sem turmas, o cartão diz “Sem datas abertas” e ninguém consegue
            fazer o pedido.
          </li>
        }
      </ul>
      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }
      <p class="sr-only" aria-live="polite">{{ aviso() }}</p>
    </section>

    <!-- Criar ou editar uma turma. -->
    <dialog #dialogo class="dialogo" aria-labelledby="titulo-opcao" (close)="fechou()">
      <form class="dialogo-corpo" (submit)="$event.preventDefault(); salvar()" novalidate>
        <h2 id="titulo-opcao" class="display text-[26px] leading-tight font-bold">
          {{ editando() ? 'Editar a turma' : 'Nova turma' }}
        </h2>

        <label for="opcao-inicio" class="campo-rotulo mt-5">Dia e hora do início</label>
        <input
          id="opcao-inicio"
          type="datetime-local"
          class="campo"
          [formField]="opcao.inicio"
          [attr.aria-invalid]="!!erroDo('inicio')"
          [attr.aria-describedby]="
            'opcao-inicio-ajuda' + (erroDo('inicio') ? ' opcao-inicio-erro' : '')
          "
        />
        <p id="opcao-inicio-ajuda" class="ajuda mt-1.5">No horário de Brasília.</p>
        @if (erroDo('inicio'); as m) {
          <p id="opcao-inicio-erro" class="erro-campo">{{ m }}</p>
        }

        <label for="opcao-vagas" class="campo-rotulo mt-5"
          >Vagas <span class="font-normal text-abeto-2">(opcional)</span></label
        >
        <input
          id="opcao-vagas"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          class="campo tabular-nums"
          [formField]="opcao.vagas"
          [attr.aria-invalid]="!!erroDo('vagas')"
          [attr.aria-describedby]="
            'opcao-vagas-ajuda' + (erroDo('vagas') ? ' opcao-vagas-erro' : '')
          "
        />
        <p id="opcao-vagas-ajuda" class="ajuda mt-1.5">
          De 1 a 10.000. Vazio: sem limite.
          @if (editando(); as o) {
            @if (o.ocupadas > 0) {
              Já
              {{ o.ocupadas === 1 ? 'há 1 reserva' : 'há ' + numero(o.ocupadas) + ' reservas' }}:
              com menos vagas que isso, ninguém sai, mas a turma fica lotada.
            }
          }
        </p>
        @if (erroDo('vagas'); as m) {
          <p id="opcao-vagas-erro" class="erro-campo">{{ m }}</p>
        }

        <label for="opcao-sala" class="campo-rotulo mt-5"
          >Link da sala <span class="font-normal text-abeto-2">(opcional)</span></label
        >
        <input
          id="opcao-sala"
          type="url"
          inputmode="url"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          class="campo"
          placeholder="https://meet.google.com/…"
          [formField]="opcao.linkDaSala"
          [attr.aria-invalid]="!!erroDo('linkDaSala')"
          [attr.aria-describedby]="
            'opcao-sala-ajuda' + (erroDo('linkDaSala') ? ' opcao-sala-erro' : '')
          "
        />
        <p id="opcao-sala-ajuda" class="ajuda mt-1.5">
          Zoom, Meet ou Teams. Dá para colar depois; quem reservou vê o link um dia antes.
        </p>
        @if (erroDo('linkDaSala'); as m) {
          <p id="opcao-sala-erro" class="erro-campo">{{ m }}</p>
        }

        @if (mudouADataComReservas()) {
          <p
            class="mt-4 rounded-2xl bg-[#FBF0DC] px-4 py-3 text-[14px] leading-snug text-[#6b4300]"
          >
            {{
              editando()!.ocupadas === 1
                ? 'Uma pessoa já reservou'
                : numero(editando()!.ocupadas) + ' pessoas já reservaram'
            }}
            esta turma. A Loja não avisa a mudança de data: combine com elas antes.
          </p>
        }

        @if (erroGeral(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogo.close()">Cancelar</button>
          <button
            type="submit"
            class="botao-primario"
            [disabled]="salvando()"
            [attr.aria-busy]="salvando()"
          >
            {{
              salvando()
                ? 'Salvando…'
                : editando()
                  ? 'Salvar'
                  : 'Criar a turma'
            }}
          </button>
        </div>
      </form>
    </dialog>

    <!-- Remover: com pedidos, a opção fica inativa em vez de sumir. -->
    <dialog
      #dialogoRemover
      class="dialogo"
      aria-labelledby="titulo-remover-opcao"
      aria-describedby="texto-remover-opcao"
      (close)="aRemover.set(null)"
    >
      <div class="dialogo-corpo">
        <h2 id="titulo-remover-opcao" class="display text-[24px] leading-tight font-bold">
          Remover esta turma?
        </h2>
        @if (aRemover(); as o) {
          <p class="mt-3 text-[16px] font-semibold first-letter:uppercase">{{ o.descricao }}</p>
          <p id="texto-remover-opcao" class="ajuda mt-2">
            @if (o.ocupadas > 0) {
              {{
                o.ocupadas === 1
                  ? 'Ela tem 1 pedido'
                  : 'Ela tem ' + numero(o.ocupadas) + ' pedidos'
              }}, então não some: fica inativa e sai da escolha do líder. Os pedidos continuam como
              estão.
            } @else {
              Sai da lista. Se algum pedido antigo (cancelado ou recusado) usou esta turma, ela fica
              só inativa, para o histórico do pedido.
            }
          </p>
        }
        @if (erroDaRemocao(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogoRemover.close()">
            Cancelar
          </button>
          <button
            type="button"
            class="botao-retirar"
            [disabled]="removendo()"
            [attr.aria-busy]="removendo()"
            (click)="remover()"
          >
            {{ removendo() ? 'Removendo…' : aRemover()?.ocupadas ? 'Desativar' : 'Remover' }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    .opcao-linha {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 18px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    @media (min-width: 640px) {
      .opcao-linha {
        flex-direction: row;
        align-items: center;
      }
    }
    .opcao-linha.inativa {
      background: var(--color-nevoa-2);
    }
    .chip-opcao {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--color-nevoa);
      color: var(--color-abeto-2);
      font-size: 12.5px;
      font-weight: 700;
    }
    .chip-opcao.aberta {
      background: var(--color-ascensao-suave);
      color: #17714a;
    }
  `,
})
export class OpcoesSecao {
  readonly item = input.required<ItemNoPainel>();
  readonly mudou = output<ItemNoPainel>();

  private readonly api = inject(ItensApi);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly dialogoRemover =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRemover');

  protected readonly numero = numero;

  protected readonly lista = computed<OpcaoNaTela[]>(() => {
    const agora = Date.now();
    return [...this.item().opcoes]
      .sort((a, b) => (a.inicio ?? '').localeCompare(b.inicio ?? '') || a.id - b.id)
      .map((o) => {
        const inicio = o.inicio ? new Date(o.inicio).getTime() : 0;
        const lotada = o.vagas !== null && o.ocupadas >= o.vagas;
        const estado = !o.ativa
          ? { rotulo: 'Inativa', aberta: false }
          : inicio <= agora
            ? { rotulo: 'Já aconteceu', aberta: false }
            : inicio - FECHA_ANTES <= agora
              ? { rotulo: 'Pedidos encerrados', aberta: false }
              : lotada
                ? { rotulo: 'Lotada', aberta: false }
                : { rotulo: 'Aberta', aberta: true };
        return {
          opcao: o,
          titulo: o.descricao,
          detalhe: o.linkDaSala ? `Sala: ${o.linkDaSala}` : 'Sem o link da sala ainda',
          ocupacao:
            o.vagas === null
              ? `${plural(o.ocupadas, 'reserva', 'reservas')} · sem limite de vagas`
              : `${numero(o.ocupadas)} de ${plural(o.vagas, 'vaga ocupada', 'vagas ocupadas')}`,
          estado,
        };
      });
  });

  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal('');
  protected readonly alternando = signal<number | null>(null);

  // ---------------------------------------------------------------- o formulário
  protected readonly editando = signal<OpcaoNoPainel | null>(null);
  protected readonly modelo = signal<FormularioDaOpcao>({ ...VAZIO });
  protected readonly opcao = form(this.modelo, (c) => {
    validate(c.inicio, ({ value }) =>
      deCampoDeDataEHora(value()) ? null : { kind: 'obrigatorio', message: 'Escolha o dia e a hora.' },
    );
    validate(c.vagas, ({ value }) => {
      if (!value().trim()) return null;
      const n = inteiroDe(value());
      return /[^\d.\s]/.test(value()) || n === null || n < 1 || n > 10_000
        ? { kind: 'faixa', message: 'As vagas vão de 1 a 10.000 (vazio: sem limite).' }
        : null;
    });
    validate(c.linkDaSala, ({ value }) =>
      value().trim() && !value().trim().startsWith('https://')
        ? { kind: 'link', message: 'Use um link https:// para a sala.' }
        : null,
    );
    maxLength(c.linkDaSala, 500, { message: 'Use até 500 letras.' });
  });
  protected readonly tentou = signal(false);
  protected readonly salvando = signal(false);
  private readonly falha = signal<{
    campos: Record<string, string>;
    modelo: FormularioDaOpcao;
  } | null>(null);
  protected readonly erroGeral = signal<string | null>(null);

  /** A data de uma turma com reservas mudou: quem reservou precisa saber. */
  protected readonly mudouADataComReservas = computed(() => {
    const o = this.editando();
    return (
      !!o &&
      o.ocupadas > 0 &&
      deCampoDeDataEHora(this.modelo().inicio) !==
        (o.inicio ? new Date(o.inicio).toISOString() : null)
    );
  });

  // ---------------------------------------------------------------- remover
  protected readonly aRemover = signal<OpcaoNoPainel | null>(null);
  protected readonly removendo = signal(false);
  protected readonly erroDaRemocao = signal<string | null>(null);

  /** O erro de um campo: o do servidor (até o campo mudar) ou o da conferência na tela. */
  protected erroDo(campo: Campo): string | null {
    const f = this.falha();
    if (f?.campos[campo] && f.modelo[campo] === this.modelo()[campo]) return f.campos[campo];
    const estado = this.opcao[campo]();
    if (!this.tentou() && !estado.touched()) return null;
    return estado.errors()[0]?.message ?? null;
  }

  protected abrir(o: OpcaoNoPainel | null): void {
    this.editando.set(o);
    if (o) {
      this.modelo.set({
        inicio: paraCampoDeDataEHora(o.inicio),
        vagas: o.vagas === null ? '' : String(o.vagas),
        linkDaSala: o.linkDaSala ?? '',
      });
    } else {
      // A turma nova já vem com as vagas da última: quase sempre se repetem.
      const ultima = this.item().opcoes.at(-1);
      this.modelo.set({ ...VAZIO, vagas: ultima?.vagas ? String(ultima.vagas) : '' });
    }
    this.opcao().reset();
    this.tentou.set(false);
    this.falha.set(null);
    this.erroGeral.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected fechou(): void {
    this.erroGeral.set(null);
  }

  protected async salvar(): Promise<void> {
    if (this.salvando()) return;
    this.tentou.set(true);
    const campos: Campo[] = ['inicio', 'vagas', 'linkDaSala'];
    const primeiro = campos.find((c) => this.erroDo(c));
    if (primeiro) {
      this.focar(primeiro);
      return;
    }
    const m = this.modelo();
    const o = this.editando();
    const dados: CadastroDaOpcao = {
      rotulo: null,
      detalhe: o?.detalhe ?? null,
      inicio: deCampoDeDataEHora(m.inicio),
      vagas: inteiroDe(m.vagas),
      linkDaSala: m.linkDaSala.trim() || null,
      ativa: o?.ativa ?? true,
    };
    this.salvando.set(true);
    this.falha.set(null);
    this.erroGeral.set(null);
    try {
      const novo = o
        ? await this.api.salvarOpcao(this.item().id, o.id, dados)
        : await this.api.criarOpcao(this.item().id, dados);
      this.dialogo().nativeElement.close();
      this.aviso.set(o ? 'Alterações salvas.' : 'Turma criada.');
      this.mudou.emit(novo);
    } catch (e) {
      const p = problemaDe(e);
      const doFormulario = campos.find((c) => p.campos?.[c]);
      if (doFormulario) {
        this.falha.set({ campos: p.campos ?? {}, modelo: m });
        this.focar(doFormulario);
      } else {
        this.erroGeral.set(p.detail ?? 'Não deu para salvar. Tente de novo.');
      }
    } finally {
      this.salvando.set(false);
    }
  }

  private focar(campo: Campo): void {
    const ids: Record<Campo, string> = {
      inicio: 'opcao-inicio',
      vagas: 'opcao-vagas',
      linkDaSala: 'opcao-sala',
    };
    document.getElementById(ids[campo])?.focus();
  }

  /** Desativar tira da escolha do líder sem apagar; reativar devolve. */
  protected async alternar(o: OpcaoNoPainel): Promise<void> {
    this.alternando.set(o.id);
    this.erro.set(null);
    try {
      const novo = await this.api.salvarOpcao(this.item().id, o.id, cadastroDe(o, !o.ativa));
      this.aviso.set(
        o.ativa
          ? 'Desativada: saiu da escolha do líder.'
          : 'Reativada: voltou para a escolha do líder.',
      );
      this.mudou.emit(novo);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para mudar. Tente de novo.');
    } finally {
      this.alternando.set(null);
    }
  }

  protected pedirRemocao(o: OpcaoNoPainel): void {
    this.aRemover.set(o);
    this.erroDaRemocao.set(null);
    this.dialogoRemover().nativeElement.showModal();
  }

  protected async remover(): Promise<void> {
    const o = this.aRemover();
    if (!o || this.removendo()) return;
    this.removendo.set(true);
    this.erroDaRemocao.set(null);
    try {
      const novo = await this.api.removerOpcao(this.item().id, o.id);
      const ficou = novo.opcoes.some((x) => x.id === o.id);
      this.dialogoRemover().nativeElement.close();
      this.aviso.set(
        ficou ? 'A turma tinha pedidos: ficou inativa e saiu da escolha do líder.' : 'Removida.',
      );
      this.mudou.emit(novo);
      afterNextRender(
        {
          write: () => {
            const editar = this.host.nativeElement.querySelector<HTMLElement>(
              `[data-opcao="${o.id}"][data-acao="editar"]`,
            );
            (
              editar ?? this.host.nativeElement.querySelector<HTMLElement>('#titulo-opcoes')
            )?.focus();
          },
        },
        { injector: this.injector },
      );
    } catch (e) {
      this.erroDaRemocao.set(problemaDe(e).detail ?? 'Não deu para remover. Tente de novo.');
    } finally {
      this.removendo.set(false);
    }
  }
}
