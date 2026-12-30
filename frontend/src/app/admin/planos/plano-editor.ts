import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import {
  DadosDoPlano,
  dia,
  escreverReais,
  lerReais,
  LIMITES_DOS_PLANOS,
  PainelDosPlanos,
  Periodo,
  PlanoNoPainel,
  PlanosApi,
} from './planos-api';

const PERIODOS: { id: Periodo; nome: string; ajuda: string }[] = [
  { id: 'MENSAL', nome: 'Por mês', ajuda: '' },
  { id: 'ANUAL', nome: 'Por ano (opcional)', ajuda: 'A tela mostra quanto dá por mês.' },
];

/** Os textos de um plano como a pessoa lê na tela dos planos e, no pago, os preços. Os textos e cada preço salvam em separado. */
@Component({
  selector: 'app-plano-editor',
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', '../loja/loja.css'],
  template: `
    @let p = plano();
    @let d = dados();
    <section class="bloco" [attr.aria-labelledby]="'plano-' + p.codigo">
      <h2 [id]="'plano-' + p.codigo" class="bloco-titulo">
        {{ p.pago ? 'Plano pago' : 'Plano gratuito' }}
      </h2>
      <p class="ajuda mt-1">
        {{
          p.pago
            ? 'Assiste a tudo. O nome aparece no aviso de cada exclusivo, na tela dos planos e nos e-mails.'
            : 'O de quem não assina. Assiste aos conteúdos abertos a todos e usa todo o resto.'
        }}
      </p>

      @if (p.pago) {
        <div class="mt-5 grid gap-4 sm:grid-cols-2">
          @for (x of periodos; track x.id) {
            @let atual = precoDe(x.id);
            @let erro = errosDoPreco()[x.id];
            <form (submit)="$event.preventDefault(); salvarPreco(x.id, campo)" novalidate>
              <label [for]="'preco-' + x.id" class="campo-rotulo">{{ x.nome }}</label>
              <div class="flex items-center gap-2">
                <div class="campo flex min-w-0 items-center gap-2 pr-2!">
                  <span class="text-abeto-2" aria-hidden="true">R$</span>
                  <input
                    #campo
                    [id]="'preco-' + x.id"
                    class="min-w-0 flex-1 bg-transparent tabular-nums"
                    inputmode="decimal"
                    autocomplete="off"
                    maxlength="12"
                    placeholder="0,00"
                    [value]="atual ? escreverReais(atual.centavos) : ''"
                    (input)="mexeuNoPreco(x.id, campo.value)"
                    [attr.aria-invalid]="!!erro"
                    [attr.aria-describedby]="'preco-' + x.id + (erro ? '-erro' : '-ajuda')"
                  />
                </div>
                @if (mexidos()[x.id]) {
                  <button
                    type="submit"
                    class="botao-pequeno shrink-0"
                    [disabled]="salvandoPreco() !== null"
                  >
                    {{ salvandoPreco() === x.id ? 'Salvando…' : 'Salvar' }}
                  </button>
                }
              </div>
              @if (erro) {
                <p [id]="'preco-' + x.id + '-erro'" class="erro-campo" role="alert">{{ erro }}</p>
              } @else {
                <p [id]="'preco-' + x.id + '-ajuda'" class="ajuda mt-1.5">
                  @if (atual) {
                    Desde {{ dia(atual.criadoEm)
                    }}{{ atual.criadoPor ? ', por ' + atual.criadoPor : '' }}.
                  }
                  {{ x.ajuda }}
                </p>
              }
              @if (atual) {
                <button
                  type="button"
                  class="-ml-2 inline-flex min-h-12 items-center rounded-full px-2 text-[14.5px] font-semibold underline decoration-linha underline-offset-4 hover:decoration-abeto"
                  [disabled]="salvandoPreco() !== null"
                  (click)="tirarPreco(x.id)"
                >
                  Tirar este preço
                </button>
              }
            </form>
          }
        </div>
        <p class="ajuda">
          Um preço novo vale para quem assinar daqui em diante. Quem já assina continua pagando o
          que aceitou.
          @if (lojas().length) {
            No aplicativo, o preço é o cadastrado {{ lojas() }}: mude lá também.
          }
        </p>
      }

      <form class="mt-5 grid gap-5" (submit)="$event.preventDefault(); salvar()" novalidate>
        <div>
          <label [for]="'nome-' + p.codigo" class="campo-rotulo">Nome</label>
          <input
            #campoNome
            [id]="'nome-' + p.codigo"
            class="campo"
            autocomplete="off"
            [attr.maxlength]="limites.nome"
            [value]="d.nome"
            (input)="alterar({ nome: campoNome.value })"
            [attr.aria-invalid]="!!erros()['nome']"
            [attr.aria-describedby]="erros()['nome'] ? 'nome-erro-' + p.codigo : null"
          />
          @if (erros()['nome']; as e) {
            <p [id]="'nome-erro-' + p.codigo" class="erro-campo">{{ e }}</p>
          }
        </div>
        <div>
          <label [for]="'frase-' + p.codigo" class="campo-rotulo">Frase</label>
          <textarea
            #campoFrase
            [id]="'frase-' + p.codigo"
            class="campo area"
            rows="2"
            [attr.maxlength]="limites.frase"
            [value]="d.frase"
            (input)="alterar({ frase: campoFrase.value })"
            [attr.aria-invalid]="!!erros()['frase']"
          ></textarea>
          @if (erros()['frase']; as e) {
            <p class="erro-campo">{{ e }}</p>
          }
        </div>
        <div>
          <label [for]="'beneficios-' + p.codigo" class="campo-rotulo">O que inclui</label>
          <textarea
            #campoBeneficios
            [id]="'beneficios-' + p.codigo"
            class="campo area"
            rows="6"
            [value]="linhas()"
            (input)="linhas.set(campoBeneficios.value)"
            [attr.aria-invalid]="!!erros()['beneficios']"
            [attr.aria-describedby]="
              'beneficios-' + p.codigo + (erros()['beneficios'] ? '-erro' : '-ajuda')
            "
          ></textarea>
          @if (erros()['beneficios']; as e) {
            <p [id]="'beneficios-' + p.codigo + '-erro'" class="erro-campo">{{ e }}</p>
          } @else {
            <p [id]="'beneficios-' + p.codigo + '-ajuda'" class="ajuda mt-1.5">
              Uma linha para cada coisa, até {{ limites.beneficios }} linhas.
            </p>
          }
        </div>
        @if (erro(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
        @if (sujo()) {
          <div class="barra-salvar" role="region" aria-label="Alterações não salvas">
            <span>Os textos mudaram: falta salvar.</span>
            <span class="flex gap-1">
              <button type="button" class="descartar" (click)="desfazer()">Desfazer</button>
              <button
                type="submit"
                class="salvar"
                [disabled]="salvando()"
                [attr.aria-busy]="salvando()"
              >
                {{ salvando() ? 'Salvando…' : 'Salvar' }}
              </button>
            </span>
          </div>
        } @else if (salvo()) {
          <p class="text-[14.5px] font-semibold text-[#17714A]" role="status">Salvo.</p>
        }
      </form>
    </section>
  `,
})
export class PlanoEditor {
  private readonly api = inject(PlanosApi);

  readonly plano = input.required<PlanoNoPainel>();
  /** "na App Store e no Google Play": onde o preço é cadastrado à parte (vazio: em nenhuma). */
  readonly lojas = input('');
  readonly mudou = output<PainelDosPlanos>();

  protected readonly periodos = PERIODOS;
  protected readonly limites = LIMITES_DOS_PLANOS;
  protected readonly dia = dia;
  protected readonly escreverReais = escreverReais;

  /** O que está sendo escrito aqui fica quando outra parte da tela salva: só muda com os textos do servidor. */
  private readonly doServidor = computed(
    () => {
      const { nome, frase, beneficios } = this.plano();
      return { nome, frase, beneficios };
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  protected readonly dados = linkedSignal<Pick<DadosDoPlano, 'nome' | 'frase'>>(() => {
    const { nome, frase } = this.doServidor();
    return { nome, frase };
  });
  protected readonly linhas = linkedSignal(() => this.doServidor().beneficios.join('\n'));
  private readonly beneficios = computed(() =>
    this.linhas()
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  );
  protected readonly sujo = computed(
    () =>
      JSON.stringify({ ...this.dados(), beneficios: this.beneficios() }) !==
      JSON.stringify(this.doServidor()),
  );
  protected readonly salvando = signal(false);
  protected readonly salvo = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly erros = signal<Record<string, string>>({});

  protected readonly mexidos = signal<Partial<Record<Periodo, boolean>>>({});
  protected readonly salvandoPreco = signal<Periodo | null>(null);
  protected readonly errosDoPreco = signal<Partial<Record<Periodo, string>>>({});

  protected precoDe(periodo: Periodo) {
    return this.plano().precos.find((x) => x.periodo === periodo) ?? null;
  }

  protected alterar(mudanca: Partial<DadosDoPlano>): void {
    this.dados.update((d) => ({ ...d, ...mudanca }));
  }

  protected desfazer(): void {
    const { nome, frase, beneficios } = this.doServidor();
    this.dados.set({ nome, frase });
    this.linhas.set(beneficios.join('\n'));
    this.erros.set({});
    this.erro.set(null);
  }

  protected async salvar(): Promise<void> {
    if (!this.sujo() || this.salvando()) return;
    const beneficios = this.beneficios();
    const l = LIMITES_DOS_PLANOS;
    const erros: Record<string, string> = {};
    if (!this.dados().nome.trim()) erros['nome'] = 'Dê um nome ao plano.';
    if (beneficios.length > l.beneficios)
      erros['beneficios'] = `São ${beneficios.length} linhas, e cabem ${l.beneficios}.`;
    else {
      const longa = beneficios.find((b) => b.length > l.beneficio);
      if (longa)
        erros['beneficios'] =
          `Cada linha tem até ${l.beneficio} caracteres. Encurte: “${longa.slice(0, 30)}…”`;
    }
    this.erros.set(erros);
    this.erro.set(null);
    if (Object.keys(erros).length) return;
    this.salvando.set(true);
    try {
      const novo = await this.api.salvarPlano(this.plano().codigo, { ...this.dados(), beneficios });
      this.mudou.emit(novo);
      this.salvo.set(true);
    } catch (e) {
      const problema = problemaDe(e);
      if (problema.campos) this.erros.set(problema.campos);
      else this.erro.set(problema.detail ?? 'Não deu para salvar. Tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }

  // ------------------------------------------------------------------ os preços

  protected mexeuNoPreco(periodo: Periodo, texto: string): void {
    const atual = this.precoDe(periodo);
    this.mexidos.update((m) => ({
      ...m,
      [periodo]: lerReais(texto) !== (atual?.centavos ?? null) || !texto.trim() !== !atual,
    }));
    this.errosDoPreco.update((e) => ({ ...e, [periodo]: undefined }));
  }

  protected async salvarPreco(periodo: Periodo, campo: HTMLInputElement): Promise<void> {
    const centavos = lerReais(campo.value);
    if (centavos === null) {
      this.errosDoPreco.update((e) => ({ ...e, [periodo]: 'Escreva o valor assim: 49,90.' }));
      return;
    }
    await this.comPreco(periodo, () => this.api.mudarPreco(this.plano().codigo, periodo, centavos));
    const ficou = this.precoDe(periodo);
    if (ficou && !this.errosDoPreco()[periodo]) campo.value = escreverReais(ficou.centavos);
  }

  protected tirarPreco(periodo: Periodo): Promise<void> {
    return this.comPreco(periodo, () => this.api.tirarPreco(this.plano().codigo, periodo));
  }

  private async comPreco(periodo: Periodo, pedido: () => Promise<PainelDosPlanos>): Promise<void> {
    this.salvandoPreco.set(periodo);
    this.errosDoPreco.update((e) => ({ ...e, [periodo]: undefined }));
    try {
      this.mudou.emit(await pedido());
      this.mexidos.update((m) => ({ ...m, [periodo]: false }));
    } catch (e) {
      const p = problemaDe(e);
      this.errosDoPreco.update((erros) => ({
        ...erros,
        [periodo]: p.campos?.['centavos'] ?? p.detail ?? 'Não deu para salvar. Tente de novo.',
      }));
    } finally {
      this.salvandoPreco.set(null);
    }
  }
}
