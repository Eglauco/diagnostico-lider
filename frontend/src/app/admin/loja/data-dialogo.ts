import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { form, FormField, maxLength, validate } from '@angular/forms/signals';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { diaPorExtenso, faixa, maiuscula } from '../../portal/loja/encontros';
import {
  CadastroDaOpcao,
  deCampoDeDataEHora,
  inteiroDe,
  ItemNoPainel,
  ItensApi,
  OpcaoNoPainel,
  paraCampoDeDataEHora,
} from './itens-api';
import { PedidosDaLojaApi } from './pedidos-api';

type Campo = 'item' | 'inicio' | 'vagas' | 'linkDaSala';

interface FormularioDaData {
  item: string;
  inicio: string;
  vagas: string;
  linkDaSala: string;
}

const VAZIO: FormularioDaData = { item: '', inicio: '', vagas: '', linkDaSala: '' };
const IDS: Record<Campo, string> = {
  item: 'data-item',
  inicio: 'data-inicio',
  vagas: 'data-vagas',
  linkDaSala: 'data-sala',
};
const UM_DIA = 24 * 60 * 60 * 1000;

/** O que abrir: uma data nova (de um encontro só, ou escolhendo entre os temas) ou uma data que já existe. */
export interface AberturaDaData {
  item?: ItemNoPainel;
  opcao?: OpcaoNoPainel;
  temas?: { id: number; nome: string }[];
  /** Onde o cursor começa ("Pôr o link da sala" vai direto ao campo do link). */
  campo?: Campo;
}

/**
 * Marcar ou mudar a data de um encontro: o dia e a hora, as vagas e o link da sala. A janela diz a que horas termina e o
 * que acontece com quem já tem vaga, antes de salvar. A mesma na aba Encontros e no editor do item.
 */
@Component({
  selector: 'app-data-dialogo',
  imports: [FormField],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css'],
  template: `
    <dialog #dialogo class="dialogo" aria-labelledby="titulo-data" (close)="erroGeral.set(null)">
      <form class="dialogo-corpo" (submit)="$event.preventDefault(); salvar()" novalidate>
        <h2 id="titulo-data" class="display text-[26px] leading-tight font-bold">
          {{ opcao() ? 'Mudar o encontro' : 'Nova data' }}
        </h2>
        @if (!temas().length && item(); as i) {
          <p class="ajuda mt-1">{{ i.nome }}</p>
        }

        @if (temas().length) {
          <label for="data-item" class="campo-rotulo mt-5">Qual encontro?</label>
          <select
            #campoItem
            id="data-item"
            class="campo"
            [attr.aria-invalid]="!!erroDo('item')"
            [attr.aria-describedby]="erroDo('item') ? 'data-item-erro' : null"
            (change)="escolherItem(campoItem.value)"
          >
            <option value="" [selected]="!modelo().item">Escolha o tema</option>
            @for (t of temas(); track t.id) {
              <option [value]="t.id" [selected]="modelo().item === '' + t.id">{{ t.nome }}</option>
            }
          </select>
          @if (erroDo('item'); as m) {
            <p id="data-item-erro" class="erro-campo">{{ m }}</p>
          }
        }

        <label for="data-inicio" class="campo-rotulo mt-5">Dia e hora do início</label>
        <input
          id="data-inicio"
          type="datetime-local"
          class="campo"
          [formField]="formulario.inicio"
          [attr.aria-invalid]="!!erroDo('inicio')"
          [attr.aria-describedby]="
            'data-inicio-ajuda' + (erroDo('inicio') ? ' data-inicio-erro' : '')
          "
        />
        <p id="data-inicio-ajuda" class="ajuda mt-1.5" aria-live="polite">
          @if (porExtenso(); as t) {
            <strong class="font-semibold text-abeto">{{ t }}</strong>, no horário de Brasília.
          } @else {
            No horário de Brasília.
          }
        </p>
        @if (erroDo('inicio'); as m) {
          <p id="data-inicio-erro" class="erro-campo">{{ m }}</p>
        }

        <label for="data-vagas" class="campo-rotulo mt-5"
          >Vagas <span class="font-normal text-abeto-2">(opcional)</span></label
        >
        <input
          id="data-vagas"
          type="text"
          inputmode="numeric"
          autocomplete="off"
          class="campo tabular-nums"
          [formField]="formulario.vagas"
          [attr.aria-invalid]="!!erroDo('vagas')"
          [attr.aria-describedby]="'data-vagas-ajuda' + (erroDo('vagas') ? ' data-vagas-erro' : '')"
        />
        <p id="data-vagas-ajuda" class="ajuda mt-1.5">
          Vazio: sem limite. Com 1 vaga, vira um horário a sós, e os pedidos fecham um dia antes.
        </p>
        @if (erroDo('vagas'); as m) {
          <p id="data-vagas-erro" class="erro-campo">{{ m }}</p>
        }

        <label for="data-sala" class="campo-rotulo mt-5"
          >Link da sala <span class="font-normal text-abeto-2">(dá para pôr depois)</span></label
        >
        <input
          id="data-sala"
          type="url"
          inputmode="url"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          class="campo"
          placeholder="https://zoom.us/j/…"
          [formField]="formulario.linkDaSala"
          [attr.aria-invalid]="!!erroDo('linkDaSala')"
          [attr.aria-describedby]="
            'data-sala-ajuda' + (erroDo('linkDaSala') ? ' data-sala-erro' : '')
          "
        />
        <p id="data-sala-ajuda" class="ajuda mt-1.5">
          Zoom, Meet ou Teams. Quem tem vaga recebe o link um dia antes.
        </p>
        @if (erroDo('linkDaSala'); as m) {
          <p id="data-sala-erro" class="erro-campo">{{ m }}</p>
        }

        @for (r of recados(); track r) {
          <p
            class="mt-4 rounded-2xl bg-[#FBF0DC] px-4 py-3 text-[14px] leading-snug text-[#6b4300]"
          >
            {{ r }}
          </p>
        }

        @if (erroGeral(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="botao-secundario" (click)="dialogo.close()">Voltar</button>
          <button
            type="submit"
            class="botao-primario"
            [disabled]="salvando()"
            [attr.aria-busy]="salvando()"
          >
            {{ salvando() ? 'Salvando…' : opcao() ? 'Salvar' : 'Marcar a data' }}
          </button>
        </div>
      </form>
    </dialog>
  `,
})
export class DataDialogo {
  /** A data foi criada ou mudou: o item inteiro, como ficou, e o que dizer para a equipe. */
  readonly salvou = output<{ item: ItemNoPainel; recado: string }>();

  private readonly api = inject(ItensApi);
  private readonly loja = inject(PedidosDaLojaApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly item = signal<ItemNoPainel | null>(null);
  protected readonly opcao = signal<OpcaoNoPainel | null>(null);
  protected readonly temas = signal<{ id: number; nome: string }[]>([]);
  /** Os pedidos na Loja estão ligados? (nulo: ainda não sabemos) */
  private readonly aberta = signal<boolean | null>(null);
  private readonly agora = signal(Date.now());

  protected readonly modelo = signal<FormularioDaData>({ ...VAZIO });
  protected readonly formulario = form(this.modelo, (c) => {
    validate(c.item, ({ value }) =>
      this.temas().length && !value()
        ? { kind: 'obrigatorio', message: 'Escolha qual encontro é.' }
        : null,
    );
    validate(c.inicio, ({ value }) =>
      deCampoDeDataEHora(value())
        ? null
        : { kind: 'obrigatorio', message: 'Escolha o dia e a hora.' },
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
  protected readonly erroGeral = signal<string | null>(null);
  private readonly falha = signal<{
    campos: Record<string, string>;
    modelo: FormularioDaData;
  } | null>(null);
  /** Só a última escolha de tema vale, se a equipe trocar enquanto a anterior carrega. */
  private leitura = 0;

  private readonly inicio = computed(() => {
    const iso = deCampoDeDataEHora(this.modelo().inicio);
    return iso ? new Date(iso) : null;
  });

  /** "Terça, 5 de janeiro, das 19h às 20h": o dia da semana e a hora de acabar confirmam a data para quem marca. */
  protected readonly porExtenso = computed(() => {
    const inicio = this.inicio();
    if (!inicio) return null;
    const dia = maiuscula(diaPorExtenso(inicio));
    const minutos = this.item()?.duracao;
    return minutos
      ? `${dia}, ${faixa(inicio, new Date(inicio.getTime() + minutos * 60_000))}`
      : dia;
  });

  /** O que acontece ao salvar, antes de salvar. */
  protected readonly recados = computed(() => {
    const [item, opcao, inicio] = [this.item(), this.opcao(), this.inicio()];
    const lista: string[] = [];
    if (!item) return lista;
    const gente = opcao?.ocupadas ?? 0;
    const mudouAData =
      !!opcao && !!inicio && inicio.getTime() !== new Date(opcao.inicio ?? 0).getTime();
    if (gente > 0 && mudouAData) {
      lista.push(
        `${gente === 1 ? 'A pessoa com vaga recebe' : `As ${numero(gente)} pessoas com vaga recebem`} a data nova no sino e por e-mail, com o convite da agenda. Quem não puder cancela até a hora do encontro, e os créditos voltam.`,
      );
    } else if (
      gente > 0 &&
      inicio &&
      this.linkMudou() &&
      inicio.getTime() - this.agora() <= UM_DIA
    ) {
      lista.push(
        `Falta menos de um dia: ${gente === 1 ? 'a pessoa com vaga recebe' : `as ${numero(gente)} pessoas com vaga recebem`} o link novo assim que você salvar.`,
      );
    }
    if (item.situacao !== 'publicado') {
      lista.push(
        'Este encontro ainda não está publicado: os líderes só veem as datas depois disso.',
      );
    } else if (!opcao && item.avisos > 0) {
      const quem =
        item.avisos === 1 ? 'Uma pessoa pediu' : `${numero(item.avisos)} pessoas pediram`;
      const sabem = item.avisos === 1 ? 'Ela fica sabendo' : 'Elas ficam sabendo';
      lista.push(
        `${quem} “Avise-me” neste encontro. ${sabem} da data ${this.aberta() === false ? 'quando você ligar os pedidos na Loja' : 'na mesma hora'}.`,
      );
    }
    return lista;
  });

  private linkMudou(): boolean {
    const link = this.modelo().linkDaSala.trim();
    return !!link && link !== (this.opcao()?.linkDaSala ?? '');
  }

  abrir(a: AberturaDaData): void {
    this.leitura++;
    this.agora.set(Date.now());
    this.temas.set(a.temas ?? []);
    this.item.set(a.item ?? null);
    this.opcao.set(a.opcao ?? null);
    this.modelo.set(
      a.opcao
        ? {
            item: '',
            inicio: paraCampoDeDataEHora(a.opcao.inicio),
            vagas: a.opcao.vagas === null ? '' : String(a.opcao.vagas),
            linkDaSala: a.opcao.linkDaSala ?? '',
          }
        : { ...VAZIO, vagas: this.vagasDeSempre(a.item) },
    );
    this.formulario().reset();
    this.tentou.set(false);
    this.falha.set(null);
    this.erroGeral.set(null);
    this.dialogo().nativeElement.showModal();
    if (a.campo) document.getElementById(IDS[a.campo])?.focus();
    if (!a.opcao && this.aberta() === null) {
      void this.loja.resumo().then(
        (r) => this.aberta.set(r.trocasLigadas),
        () => undefined,
      );
    }
  }

  /** A data nova já vem com as vagas da última: quase sempre se repetem. */
  private vagasDeSempre(item: ItemNoPainel | null | undefined): string {
    const ultima = item?.opcoes.at(-1)?.vagas;
    return ultima ? String(ultima) : '';
  }

  protected async escolherItem(id: string): Promise<void> {
    const minha = ++this.leitura;
    this.modelo.update((m) => ({ ...m, item: id }));
    this.item.set(null);
    this.erroGeral.set(null);
    if (!id) return;
    try {
      const item = await this.api.item(Number(id));
      if (minha !== this.leitura) return;
      this.item.set(item);
      if (!this.modelo().vagas)
        this.modelo.update((m) => ({ ...m, vagas: this.vagasDeSempre(item) }));
    } catch (e) {
      if (minha === this.leitura)
        this.erroGeral.set(problemaDe(e).detail ?? 'Não deu para abrir este encontro.');
    }
  }

  /** O erro de um campo: o do servidor (até o campo mudar) ou o da conferência na tela. */
  protected erroDo(campo: Campo): string | null {
    const f = this.falha();
    if (f?.campos[campo] && f.modelo[campo] === this.modelo()[campo]) return f.campos[campo];
    const estado = this.formulario[campo]();
    if (!this.tentou() && !estado.touched()) return null;
    return estado.errors()[0]?.message ?? null;
  }

  protected async salvar(): Promise<void> {
    if (this.salvando()) return;
    this.tentou.set(true);
    const campos: Campo[] = ['item', 'inicio', 'vagas', 'linkDaSala'];
    const primeiro = campos.find((c) => this.erroDo(c));
    if (primeiro) {
      document.getElementById(IDS[primeiro])?.focus();
      return;
    }
    const m = this.modelo();
    const o = this.opcao();
    const id = this.item()?.id ?? Number(m.item);
    const dados: CadastroDaOpcao = {
      rotulo: null,
      detalhe: o?.detalhe ?? null,
      inicio: deCampoDeDataEHora(m.inicio),
      vagas: inteiroDe(m.vagas),
      linkDaSala: m.linkDaSala.trim() || null,
      ativa: o?.ativa ?? true,
    };
    const mudouAData =
      !!o && new Date(dados.inicio!).getTime() !== new Date(o.inicio ?? 0).getTime();
    this.salvando.set(true);
    this.falha.set(null);
    this.erroGeral.set(null);
    try {
      const novo = o
        ? await this.api.salvarOpcao(id, o.id, dados)
        : await this.api.criarOpcao(id, dados);
      this.dialogo().nativeElement.close();
      this.salvou.emit({
        item: novo,
        recado: !o
          ? 'Data marcada.'
          : mudouAData && o.ocupadas > 0
            ? 'Data mudada. Quem tem vaga já recebeu o aviso.'
            : 'Alterações salvas.',
      });
    } catch (e) {
      const p = problemaDe(e);
      const doFormulario = campos.find((c) => p.campos?.[c]);
      if (doFormulario) {
        this.falha.set({ campos: p.campos ?? {}, modelo: m });
        document.getElementById(IDS[doFormulario])?.focus();
      } else {
        this.erroGeral.set(p.detail ?? 'Não deu para salvar. Tente de novo.');
      }
    } finally {
      this.salvando.set(false);
    }
  }
}
