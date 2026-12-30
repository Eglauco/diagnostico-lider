import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import { Interruptor } from '../suporte/interruptor';
import { PlanoEditor } from './plano-editor';
import { PlanosAbas } from './planos-abas';
import {
  diaEHora,
  LIMITES_DOS_PLANOS,
  ondeSeAssina,
  PainelDosPlanos,
  PlanosApi,
} from './planos-api';

type Chave = 'exclusivosValem' | 'vendasAbertas';

/**
 * Planos › Ajustes: as duas chaves (os exclusivos fecham, as vendas abrem), os textos e os preços, e por quantos dias um pagamento em
 * atraso mantém o acesso. Toda chave pergunta antes, com o que muda para as pessoas.
 */
@Component({
  selector: 'app-ajustes-dos-planos-pagina',
  imports: [Icone, Interruptor, PlanoEditor, PlanosAbas],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', '../loja/loja.css', './planos.css'],
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:px-8">
      <app-planos-abas atual="ajustes" />

      <div class="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div class="max-w-2xl">
          <p class="rotulo-secao">Planos</p>
          <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">Ajustes</h1>
          <p class="mt-3 text-[16px] leading-snug text-abeto-2">
            O que está ligado, o que as pessoas leem e quanto custa.
          </p>
        </div>
        <a
          href="/portal-lider/planos"
          target="_blank"
          rel="noopener"
          class="botao-pequeno w-full sm:w-auto"
        >
          Ver a tela dos planos
          <app-icone nome="externo" [tamanho]="17" /><span class="sr-only"
            >(abre em outra aba)</span
          >
        </a>
      </div>

      @if (painel(); as p) {
        @let c = p.configuracao;
        <section class="bloco mt-6" aria-labelledby="titulo-chaves">
          <h2 id="titulo-chaves" class="bloco-titulo">O que está ligado</h2>
          <div class="mt-2 divide-y divide-linha">
            <app-interruptor
              class="block py-1"
              nome="Conteúdos exclusivos"
              [ajuda]="
                c.exclusivosValem
                  ? 'Os exclusivos estão fechados para quem está no plano gratuito.'
                  : 'Desligados: todos assistem a tudo, e nenhuma tela do portal fala de plano.'
              "
              [ligado]="c.exclusivosValem"
              [ocupado]="mudando()"
              (mudou)="perguntar('exclusivosValem', $event)"
            />
            <app-interruptor
              class="block py-1"
              nome="Vendas"
              [ajuda]="ajudaDasVendas()"
              [ligado]="c.vendasAbertas"
              [ocupado]="mudando()"
              (mudou)="perguntar('vendasAbertas', $event)"
            />
          </div>
          @if (p.deMentira) {
            <p class="nota nota-atencao mt-3">
              <app-icone nome="alerta" [tamanho]="20" />
              <span
                >Os pagamentos deste servidor são de teste: nenhum dinheiro de verdade passa por
                eles.</span
              >
            </p>
          }
          @if (erroDaChave() && !pergunta()) {
            <p class="erro-campo" role="alert">{{ erroDaChave() }}</p>
          }
          @if (c.alteradaEm) {
            <p class="ajuda mt-3">
              Última mudança em {{ diaEHora(c.alteradaEm)
              }}{{ c.alteradaPor ? ', por ' + c.alteradaPor : '' }}.
            </p>
          }
        </section>

        <section class="bloco mt-5" aria-labelledby="titulo-onde">
          <h2 id="titulo-onde" class="bloco-titulo">Onde dá para assinar</h2>
          <p class="ajuda mt-1 max-w-3xl">
            Com as vendas abertas, cada lugar vende por si. No aplicativo, quem cobra é a loja do
            celular da pessoa.
          </p>
          <ul class="mt-2 divide-y divide-linha">
            @for (l of lugares(); track l.nome) {
              <li class="flex items-start justify-between gap-4 py-4">
                <div class="min-w-0">
                  <h3 class="text-[16px] leading-snug font-semibold">{{ l.nome }}</h3>
                  <p class="mt-0.5 text-[14.5px] leading-snug text-abeto-2">{{ l.texto }}</p>
                </div>
                <span
                  class="situacao shrink-0"
                  [class]="l.ligado ? 'bg-ascensao-suave text-[#17714A]' : 'bg-nevoa text-abeto-2'"
                  >{{ l.ligado ? 'Pronto' : 'Falta ligar' }}</span
                >
              </li>
            }
          </ul>
        </section>

        <div class="mt-5 grid gap-5 lg:grid-cols-2 lg:items-start">
          @for (plano of planos(); track plano.codigo) {
            <app-plano-editor
              [plano]="plano"
              [lojas]="lojasLigadas()"
              (mudou)="painel.set($event)"
            />
          }
        </div>

        <section class="bloco mt-5" aria-labelledby="titulo-tolerancia">
          <h2 id="titulo-tolerancia" class="bloco-titulo">Quando o pagamento não passa</h2>
          <p class="ajuda mt-1 max-w-3xl">
            O provedor tenta de novo sozinho, e a pessoa recebe um e-mail para acertar o pagamento.
            Enquanto isso, ela continua assistindo pelos dias abaixo.
          </p>
          <form
            class="mt-4 flex flex-wrap items-end gap-3"
            (submit)="$event.preventDefault(); salvarDias(campoDias.value)"
            novalidate
          >
            <div class="w-40">
              <label for="dias-de-tolerancia" class="campo-rotulo">Dias de acesso</label>
              <input
                #campoDias
                id="dias-de-tolerancia"
                class="campo tabular-nums"
                inputmode="numeric"
                autocomplete="off"
                maxlength="2"
                [value]="c.diasDeTolerancia"
                (input)="diasMexidos.set(campoDias.value.trim() !== '' + c.diasDeTolerancia)"
                [attr.aria-invalid]="!!erroDosDias()"
                [attr.aria-describedby]="erroDosDias() ? 'dias-erro' : null"
              />
            </div>
            @if (diasMexidos()) {
              <button type="submit" class="botao-pequeno min-h-14!" [disabled]="mudando()">
                Salvar
              </button>
            }
          </form>
          @if (erroDosDias(); as e) {
            <p id="dias-erro" class="erro-campo" role="alert">{{ e }}</p>
          }
        </section>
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
          <span class="sr-only">Carregando os ajustes…</span>
        </div>
      }
    </main>

    <dialog #dialogo class="dialogo" aria-labelledby="chave-titulo" (close)="chave.set(null)">
      @if (pergunta(); as q) {
        <div class="dialogo-corpo">
          <h2 id="chave-titulo" class="display text-[24px] leading-tight font-bold">
            {{ q.titulo }}
          </h2>
          @for (t of q.textos; track t) {
            <p class="mt-2 text-[15px] leading-snug text-abeto-2">{{ t }}</p>
          }
          @if (q.atencao) {
            <p class="nota nota-atencao mt-4">
              <app-icone nome="alerta" [tamanho]="20" />
              <span>{{ q.atencao }}</span>
            </p>
          }
          @if (erroDaChave(); as e) {
            <p class="erro-campo" role="alert">{{ e }}</p>
          }
          <div class="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              class="botao-primario"
              [attr.aria-busy]="mudando()"
              [disabled]="mudando()"
              (click)="mudar()"
            >
              {{ q.botao }}
            </button>
            <button type="button" class="botao-secundario" (click)="dialogo.close()">Voltar</button>
          </div>
        </div>
      }
    </dialog>
  `,
})
export class AjustesDosPlanosPagina {
  private readonly api = inject(PlanosApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly diaEHora = diaEHora;

  protected readonly painel = signal<PainelDosPlanos | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly mudando = signal(false);
  protected readonly erroDaChave = signal<string | null>(null);
  protected readonly diasMexidos = signal(false);
  protected readonly erroDosDias = signal<string | null>(null);

  /** O pago primeiro: é nele que está o preço. */
  protected readonly planos = computed(() =>
    [...(this.painel()?.planos ?? [])].sort((a, b) => Number(b.pago) - Number(a.pago)),
  );
  private readonly pago = computed(() => this.painel()!.planos.find((p) => p.pago)!);

  /** "na App Store e no Google Play": as que já vendem pelo app (vazio: nenhuma). */
  protected readonly lojasLigadas = computed(() => {
    const p = this.painel();
    return p ? ondeSeAssina({ ...p, provedor: null }) : '';
  });

  /** O site e as duas lojas: o que já recebe os pagamentos, e o que falta. */
  protected readonly lugares = computed(() => {
    const p = this.painel()!;
    return [
      {
        nome: 'No site',
        ligado: !!p.provedor,
        texto: p.provedor
          ? `Pagamentos: ${p.provedor}.`
          : 'Falta o provedor de pagamentos, que se liga no servidor com a conta da empresa.',
      },
      ...p.lojas.map((l) => ({
        nome: l.codigo === 'apple' ? 'No iPhone, pela App Store' : 'No Android, pelo Google Play',
        ligado: l.ligada,
        texto: l.ligada
          ? `Assinatura ${l.produto}, com o preço cadastrado na loja.`
          : 'Falta criar a assinatura na loja e ligar as chaves dela no servidor.',
      })),
    ];
  });

  /** O que falta para as vendas valerem, ou o que elas fazem. */
  protected readonly ajudaDasVendas = computed(() => {
    const p = this.painel()!;
    const onde = ondeSeAssina(p);
    if (p.configuracao.vendasAbertas) {
      if (!p.configuracao.exclusivosValem) return 'Ligadas, e valem quando os exclusivos valerem.';
      if (!this.pago().precos.length)
        return 'Ligadas, mas falta o preço: ninguém consegue assinar.';
      return onde
        ? `Os líderes podem assinar ${onde}.`
        : 'Ligadas, mas nada recebe os pagamentos ainda: ninguém consegue assinar.';
    }
    const falta = [
      ...(p.configuracao.exclusivosValem ? [] : ['ligar os exclusivos']),
      ...(onde ? [] : ['ligar quem recebe os pagamentos']),
      ...(this.pago().precos.length ? [] : ['definir o preço']),
    ];
    return falta.length
      ? `Para abrir, falta ${falta.join(' e ')}.`
      : 'Fechadas: ninguém novo assina. Quem já assina continua.';
  });

  /** A chave que espera a confirmação, e a pergunta dela. */
  protected readonly chave = signal<{ qual: Chave; ligar: boolean } | null>(null);
  protected readonly pergunta = computed(() => {
    const c = this.chave();
    const p = this.painel();
    if (!c || !p) return null;
    const n = p.numeros;
    const nome = this.pago().nome;
    if (c.qual === 'exclusivosValem' && c.ligar) {
      return {
        titulo: 'Ligar os conteúdos exclusivos?',
        textos: n.exclusivos
          ? [
              `${n.exclusivos === 1 ? '1 conteúdo fecha' : `${numero(n.exclusivos)} conteúdos fecham`} para quem está no plano gratuito. As pessoas continuam vendo o trailer e a lista de aulas.`,
              'Quem já começou um deles continua assistindo.',
            ]
          : ['Nenhum conteúdo é exclusivo ainda: nada fecha até você marcar algum em Conteúdos.'],
        atencao:
          'Antes, publique nas lojas a versão do aplicativo que mostra os planos. Nas versões antigas, a aula fechada só não abre, sem explicar por quê.',
        botao: 'Ligar os exclusivos',
      };
    }
    if (c.qual === 'exclusivosValem') {
      const pagam = n.assinando + n.emAtraso;
      return {
        titulo: 'Abrir tudo para todos?',
        textos: ['Todos voltam a assistir a tudo, e as telas do portal deixam de falar de plano.'],
        atencao: pagam
          ? `${pagam === 1 ? '1 pessoa continua pagando' : `${numero(pagam)} pessoas continuam pagando`} pelo que todos vão ter. Cancele a renovação delas em Assinantes.`
          : null,
        botao: 'Abrir tudo',
      };
    }
    if (c.ligar) {
      return {
        titulo: 'Abrir as vendas?',
        textos: [
          `Quem está no plano gratuito passa a poder assinar o ${nome}.`,
          ...(n.interessados
            ? [
                `${n.interessados === 1 ? '1 pessoa pediu' : `${numero(n.interessados)} pessoas pediram`} para ser avisada: o e-mail sai aos poucos, a partir de agora.`,
              ]
            : []),
        ],
        atencao: p.deMentira
          ? 'O provedor deste servidor é o de teste: nenhum dinheiro de verdade passa por ele.'
          : null,
        botao: 'Abrir as vendas',
      };
    }
    return {
      titulo: 'Fechar as vendas?',
      textos: [
        'Ninguém novo assina até você abrir de novo. Quem já assina continua, com as renovações de sempre.',
      ],
      atencao: null,
      botao: 'Fechar as vendas',
    };
  });

  constructor() {
    void this.carregar();
  }

  protected async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      this.painel.set(await this.api.painel());
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para carregar os ajustes.');
    }
  }

  protected perguntar(qual: Chave, ligar: boolean): void {
    this.chave.set({ qual, ligar });
    this.erroDaChave.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected async mudar(): Promise<void> {
    const c = this.chave();
    if (!c || this.mudando()) return;
    this.mudando.set(true);
    this.erroDaChave.set(null);
    try {
      this.painel.set(await this.api.configurar({ [c.qual]: c.ligar }));
      this.dialogo().nativeElement.close();
    } catch (e) {
      this.erroDaChave.set(problemaDe(e).detail ?? 'Não deu para mudar. Tente de novo.');
    } finally {
      this.mudando.set(false);
    }
  }

  protected async salvarDias(texto: string): Promise<void> {
    const limite = LIMITES_DOS_PLANOS.tolerancia;
    if (!/^\d+$/.test(texto.trim()) || Number(texto) > limite) {
      this.erroDosDias.set(`Use de 0 a ${limite} dias.`);
      return;
    }
    this.mudando.set(true);
    this.erroDosDias.set(null);
    try {
      this.painel.set(await this.api.configurar({ diasDeTolerancia: Number(texto) }));
      this.diasMexidos.set(false);
    } catch (e) {
      const p = problemaDe(e);
      this.erroDosDias.set(
        p.campos?.['diasDeTolerancia'] ?? p.detail ?? 'Não deu para salvar. Tente de novo.',
      );
    } finally {
      this.mudando.set(false);
    }
  }
}
