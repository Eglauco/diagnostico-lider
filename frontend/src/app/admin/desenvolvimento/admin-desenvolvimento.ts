import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { Params, Router } from '@angular/router';

import { SECOES_ANTIGAS } from './copiloto';
import { MediaDaDimensao } from './dados-da-aba';
import { DesenvolvimentoRh } from './desenvolvimento-rh';
import { PainelRh } from '../dados-rh';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { API_ADMIN } from '../admin-modelos';
import { FichaLider } from './ficha-lider';
import { FichaDoLider } from './ficha-modelos';

/**
 * /administrador/desenvolvimento: o Portal do Líder de todos os líderes numa tela só (desde 20/12/2026). Antes era
 * uma aba em cada empresa e outra no Diagnóstico Geral, e acompanhar exigia entrar empresa por empresa; agora todos
 * ficam juntos e sem empresa (desde 20/12/2026 o líder do portal não tem vínculo com empresa). O gestor não vê nada disso: só o painel acompanha e age (lembra, parabeniza, convida e
 * indica). No painel de cada líder, a ficha com os dados de verdade (contato, diagnóstico e o que fez no portal) para
 * quem acompanha e para a SDR. A seção (?secao=), o líder aberto (?lider=) e o conteúdo aberto (?conteudo=) ficam no
 * endereço. API: /api/admin/todos.
 */
@Component({
  selector: 'app-admin-desenvolvimento',
  imports: [DesenvolvimentoRh, FichaLider],
  styleUrl: '../admin.css',
  styles: `
    /* Só o cabeçalho do painel (64 px) fica preso: a barra das seções prende logo embaixo, no celular e no computador. */
    app-desenvolvimento-rh {
      --secoes-topo: 64px;
      --secoes-topo-lg: 64px;
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-5 pt-8 pb-20 sm:px-8 sm:pt-10">
      <header class="surgir">
        <p class="rotulo text-brasa-escura">Portal do Líder</p>
        <h1 class="display mt-2 text-[40px] leading-none font-bold sm:text-[52px]">
          Desenvolvimento
        </h1>
        <p class="mt-3 max-w-3xl text-[16px] text-abeto-2">
          Os líderes do Portal do Líder, todos juntos. Só o painel acompanha: nenhum gestor vê o uso do
          portal.
          Lembre quem parou, parabenize, convide e indique conteúdos; abra um líder para ver a
          ficha.
        </p>
      </header>

      <!-- Um recurso com erro não tem valor (ler value() dispara erro): confere antes. -->
      @if (painel.error()) {
        <div class="mt-10 text-center" role="alert">
          <p class="text-[16px]">Não deu para carregar o desenvolvimento agora.</p>
          <button type="button" class="botao-secundario mt-4" (click)="painel.reload()">
            Tentar de novo
          </button>
        </div>
      } @else if (painel.hasValue()) {
        <app-desenvolvimento-rh
          class="mt-4"
          [base]="base"
          [dimensoes]="dimensoes.hasValue() ? dimensoes.value() : null"
          [fichaDoLider]="ficha"
          [painel]="painel.value()"
          [liderAberto]="liderId()"
          [conteudoAberto]="conteudoAberto()"
          [secao]="secao()"
          (abrirLider)="abrirLider($event)"
          (trocarLider)="trocarLider($event)"
          (fecharLider)="fecharLider()"
          (abrirConteudo)="abrirConteudo($event)"
          (trocarConteudo)="trocarConteudo($event)"
          (fecharConteudo)="fecharConteudo()"
          (trocarSecao)="trocarSecao($event)"
          (verParticipacao)="verEmpresas()"
        />
      } @else {
        <div class="grid min-h-[50dvh] place-items-center" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando o desenvolvimento…</span>
        </div>
      }
    </main>

    <ng-template #ficha let-lider>
      <app-ficha-lider
        [lider]="lider"
        [ficha]="fichaDe(lider.id)"
        [carregando]="fichas.isLoading()"
        [erro]="!!fichas.error()"
        (tentarDeNovo)="fichas.reload()"
      />
    </ng-template>
  `,
})
export class AdminDesenvolvimento {
  private readonly router = inject(Router);

  protected readonly base = `${API_ADMIN}/todos`;

  /** ?secao=: a seção aberta (sem nada, a visão geral). */
  readonly secao = input<string>();
  /** ?lider=: o painel de um líder aberto (o "voltar" do navegador fecha). Os do diagnóstico individual têm id negativo. */
  readonly lider = input<string>();
  /** ?conteudo=: o painel de um conteúdo aberto (o "voltar" do navegador fecha). */
  readonly conteudo = input<string>();

  protected readonly liderId = computed(() => {
    const id = Number(this.lider());
    return Number.isInteger(id) && id !== 0 ? id : null;
  });
  protected readonly conteudoAberto = computed(() => this.conteudo()?.trim() || null);

  protected readonly painel = httpResource<PainelRh>(() => `${this.base}/painel-rh`);
  /** A média de cada dimensão em todos os líderes: aponta o ponto mais frágil. */
  protected readonly dimensoes = httpResource<MediaDaDimensao[]>(() => `${this.base}/dimensoes`);
  protected readonly fichas = httpResource<FichaDoLider[]>(() => `${this.base}/desenvolvimento`);
  private readonly fichasPorLider = computed(
    () => new Map((this.fichas.hasValue() ? this.fichas.value() : []).map((f) => [f.id, f])),
  );

  /** Abriu o painel de um líder por aqui (e não por um endereço colado): fechar volta no histórico. */
  private abriuAqui = false;
  private abriuConteudoAqui = false;

  /**
   * As trocas que só mudam o endereço (a seção, o líder, o conteúdo) saem numa navegação só: duas navegações
   * seguidas perderiam a primeira.
   */
  private pendente: Params | null = null;

  constructor() {
    // Link antigo de uma seção (?secao=store): troca pelo id novo (?secao=loja) sem sair do lugar.
    effect(() => {
      const nova = SECOES_ANTIGAS.get(this.secao() ?? '');
      if (!nova) return;
      untracked(() => this.mudarEndereco({ secao: nova }));
    });
  }

  protected fichaDe(id: number): FichaDoLider | null {
    return this.fichasPorLider().get(id) ?? null;
  }

  private mudarEndereco(params: Params): void {
    const agendada = this.pendente !== null;
    this.pendente = { ...this.pendente, ...params };
    if (agendada) return;
    queueMicrotask(() => {
      const queryParams = this.pendente;
      this.pendente = null;
      void this.router.navigate([], {
        queryParams,
        queryParamsHandling: 'merge',
        replaceUrl: true,
        state: MANTER_ROLAGEM,
      });
    });
  }

  protected abrirLider(id: number): void {
    this.abriuAqui = true;
    void this.router.navigate([], {
      queryParams: { lider: id },
      queryParamsHandling: 'merge',
      state: MANTER_ROLAGEM,
    });
  }

  protected trocarLider(id: number): void {
    this.mudarEndereco({ lider: id });
  }

  protected fecharLider(): void {
    if (this.abriuAqui) {
      this.abriuAqui = false;
      history.back();
      return;
    }
    this.mudarEndereco({ lider: null });
  }

  protected abrirConteudo(id: string): void {
    this.abriuConteudoAqui = true;
    void this.router.navigate([], {
      queryParams: { conteudo: id },
      queryParamsHandling: 'merge',
      state: MANTER_ROLAGEM,
    });
  }

  protected trocarConteudo(id: string): void {
    this.mudarEndereco({ conteudo: id });
  }

  protected fecharConteudo(): void {
    if (this.abriuConteudoAqui) {
      this.abriuConteudoAqui = false;
      history.back();
      return;
    }
    this.mudarEndereco({ conteudo: null });
  }

  /** Troca a seção (e fecha o painel de um líder ou de um conteúdo, se estiver aberto). */
  protected trocarSecao(secao: string): void {
    this.abriuAqui = false;
    this.abriuConteudoAqui = false;
    this.mudarEndereco({ secao: secao === 'visao' ? null : secao, lider: null, conteudo: null });
  }

  /** Quem ainda não respondeu fica na aba Líderes de cada empresa. */
  protected verEmpresas(): void {
    void this.router.navigate(['/administrador/empresas']);
  }
}
