import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { Router } from '@angular/router';

import { SECOES_ANTIGAS } from '../../acompanhar/desenvolvimento/copiloto';
import { DesenvolvimentoRh } from '../../acompanhar/desenvolvimento/desenvolvimento-rh';
import { PainelRh, ResultadoRh } from '../../acompanhar/rh-api';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { API_ADMIN } from '../admin-modelos';
import { EmpresaAtual } from '../empresa/empresa-atual';
import { CartaoRanking } from './cartao-ranking';
import { CartaoTrocas } from './cartao-trocas';
import { FichaLider } from './ficha-lider';
import { FichaDoLider } from './ficha-modelos';

/**
 * A aba Desenvolvimento da empresa no painel: a mesma aba do Portal do Gestor, só para olhar (as
 * ações são do gestor), e, no painel de cada líder, a ficha com os dados de verdade (contato,
 * diagnóstico e o que fez no Portal do Líder) para quem acompanha e para a SDR. A seção fica no
 * endereço (?secao=), e o líder aberto (?lider=) e o conteúdo aberto (?conteudo=) também, como no Portal
 * do Gestor. No painel de um conteúdo, o administrador vê também as respostas pergunta a pergunta.
 */
@Component({
  selector: 'app-admin-desenvolvimento',
  imports: [CartaoRanking, CartaoTrocas, DesenvolvimentoRh, FichaLider],
  styleUrl: '../admin.css',
  styles: `
    /*
     * O cabeçalho do painel (64px) e as abas da empresa (53px) já ficam presos. No celular, a barra
     * das seções rola com a página (seriam três barras presas); no computador, prende embaixo delas.
     */
    app-desenvolvimento-rh {
      --secoes-posicao: static;
      --secoes-topo-lg: 117px;
      --secoes-margem-lg: 184px;
      --secoes-ancora-lg: 192px;
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-5 pt-6 pb-20 sm:px-8">
      <p
        class="surgir flex items-start gap-3 rounded-[20px] bg-white/70 px-4 py-3 text-[14px] leading-snug text-abeto-2 ring-1 ring-linha/70 lg:w-fit lg:max-w-4xl"
      >
        <svg
          class="mt-0.5 shrink-0 text-abeto"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" stroke-linecap="round" />
        </svg>
        <span>
          <strong class="font-semibold text-abeto">A aba do gestor, só para olhar:</strong> o uso do
          Portal do Líder é de verdade; o que ainda é de exemplo tem o selo "Exemplo". Abra um líder
          para ver também a ficha do painel: contato, diagnóstico e o que já fez no portal.
        </span>
      </p>

      <app-cartao-ranking />
      <app-cartao-trocas />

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
          class="mt-2"
          modo="painel"
          [fichaDoLider]="ficha"
          [painel]="painel.value()"
          [resultado]="resultado.hasValue() ? resultado.value() : undefined"
          [empresaId]="empresaId()"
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
          (verParticipacao)="verLideres()"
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
  private readonly atual = inject(EmpresaAtual);

  /** ?secao=: a seção aberta (sem nada, a visão geral). */
  readonly secao = input<string>();
  /** ?lider=: o painel de um líder aberto (o "voltar" do navegador fecha). */
  readonly lider = input<string>();
  /** ?conteudo=: o painel de um conteúdo aberto (o "voltar" do navegador fecha). */
  readonly conteudo = input<string>();

  protected readonly empresaId = computed(() => Number(this.atual.id()) || 0);
  protected readonly liderId = computed(() => {
    const id = Number(this.lider());
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  protected readonly conteudoAberto = computed(() => this.conteudo()?.trim() || null);

  private readonly endereco = (fim: string) => () => {
    const id = this.atual.id();
    return id ? `${API_ADMIN}/empresas/${id}/${fim}` : undefined;
  };
  protected readonly painel = httpResource<PainelRh>(this.endereco('painel-rh'));
  protected readonly resultado = httpResource<ResultadoRh>(this.endereco('resultado'));
  protected readonly fichas = httpResource<FichaDoLider[]>(this.endereco('desenvolvimento'));
  private readonly fichasPorLider = computed(
    () => new Map((this.fichas.hasValue() ? this.fichas.value() : []).map((f) => [f.id, f])),
  );

  /** Abriu o painel de um líder por aqui (e não por um endereço colado): fechar volta no histórico. */
  private abriuAqui = false;
  private abriuConteudoAqui = false;

  constructor() {
    // Link antigo de uma seção (?secao=store): troca pelo id novo (?secao=loja) sem sair do lugar.
    effect(() => {
      const nova = SECOES_ANTIGAS.get(this.secao() ?? '');
      if (!nova) return;
      untracked(() =>
        this.router.navigate([], {
          queryParams: { secao: nova },
          queryParamsHandling: 'merge',
          replaceUrl: true,
          state: MANTER_ROLAGEM,
        }),
      );
    });
  }

  protected fichaDe(id: number): FichaDoLider | null {
    return this.fichasPorLider().get(id) ?? null;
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
    void this.router.navigate([], {
      queryParams: { lider: id },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  protected fecharLider(): void {
    if (this.abriuAqui) {
      this.abriuAqui = false;
      history.back();
      return;
    }
    void this.router.navigate([], {
      queryParams: { lider: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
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
    void this.router.navigate([], {
      queryParams: { conteudo: id },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  protected fecharConteudo(): void {
    if (this.abriuConteudoAqui) {
      this.abriuConteudoAqui = false;
      history.back();
      return;
    }
    void this.router.navigate([], {
      queryParams: { conteudo: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  /** Troca a seção (e fecha o painel de um líder ou de um conteúdo, se estiver aberto). */
  protected trocarSecao(secao: string): void {
    this.abriuAqui = false;
    this.abriuConteudoAqui = false;
    void this.router.navigate([], {
      queryParams: { secao: secao === 'visao' ? null : secao, lider: null, conteudo: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  /** Quem ainda não respondeu fica na aba Líderes. */
  protected verLideres(): void {
    void this.router.navigate(['/administrador/empresas', this.atual.id(), 'lideres']);
  }
}
