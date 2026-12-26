import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { ResultadoRhComponente } from './resultado-rh';
import { problemaDe } from '../../api/diagnostico-api';
import { buscarArquivo, compartilharArquivo, podeCompartilharArquivos, salvarBlob } from '../../compartilhado/download';
import { prazoPorExtenso, whatsappLegivel } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { ContasDeTeste } from '../acesso/contas-de-teste';
import { SessaoPainel } from '../acesso/sessao';
import { API_ADMIN } from '../admin-modelos';
import { ApresentacaoDiretoria } from '../apresentacao/apresentacao-diretoria';
import { Roteiro } from '../apresentacao/roteiro';
import { TelaApresentacao } from '../apresentacao/tela-apresentacao';
import { EmpresaAtual } from '../empresa/empresa-atual';
import { dadosDaApresentacao } from './dados-apresentacao';

/**
 * A aba Resultado da empresa: o resultado do grupo, com as ações (só o painel vê: a equipe envia ao gestor) e, em
 * cima, a reunião com a diretoria: a capa de verdade, "Começar a apresentação", o PDF do painel e a
 * sua marca nas telas. A apresentação abre por cima da página (?apresentar=3: na tela 3; o "voltar"
 * fecha) e congela os números do momento em que abriu.
 */
@Component({
  selector: 'app-admin-resultado',
  imports: [ApresentacaoDiretoria, DecimalPipe, ResultadoRhComponente, RouterLink, TelaApresentacao],
  styleUrl: '../admin.css',
  styles: `
    .botao-marca {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      padding: 0 18px;
      border-radius: 999px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      background: rgb(255 255 255 / 0.6);
      color: var(--color-abeto);
      font-size: 14.5px;
      font-weight: 600;
      transition: background-color 160ms;
    }
    .botao-marca:hover {
      background: var(--color-nevoa);
    }
  `,
  host: { '(document:visibilitychange)': 'voltouParaAba()' },
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-20 sm:px-6 lg:px-8">
      @let rt = roteiroAtual();
      @let r = resultado();
      @let a = apresentador();

      @if (r || rt) {
        <!-- A reunião com a diretoria: quem administra o painel é quem apresenta. -->
        <section class="cartao surgir overflow-hidden" [class]="rt ? 'lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]' : ''" aria-labelledby="titulo-reuniao">
          @if (rt) {
            <button type="button" class="group block w-full overflow-hidden bg-abeto lg:flex lg:items-center" (click)="abrirApresentacao()">
              <span class="sr-only">Começar a apresentação para a diretoria</span>
              <!-- A capa e o play juntos: no computador, a capa fica no meio da coluna escura. -->
              <span class="relative block w-full">
              @defer (on viewport) {
                <span class="ap-palco ap-miniatura" aria-hidden="true">
                  <app-tela-apresentacao [tela]="rt.telas[0]" [roteiro]="rt" [numero]="1" [total]="rt.telas.length" pos="agora" [estatico]="true" />
                </span>
              } @placeholder {
                <span class="block aspect-video w-full" aria-hidden="true"></span>
              }
              <!-- O play fica no canto, para a capa continuar legível. -->
              <span class="absolute inset-0 z-10 flex items-end justify-end bg-black/0 p-3.5 transition-colors duration-300 group-hover:bg-black/10 sm:p-4" aria-hidden="true">
                <span class="inline-flex min-h-12 items-center gap-2 rounded-full bg-white py-2 pr-5 pl-3.5 text-[15px] font-semibold text-abeto shadow-[0_16px_36px_-12px_rgb(0_0_0/0.6)] transition-transform duration-300 ease-out group-hover:scale-105">
                  <span class="grid size-8 place-items-center rounded-full bg-abeto text-white">
                    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8v14.4l11.4-7.2z" fill="currentColor" /></svg>
                  </span>
                  Apresentar
                </span>
              </span>
              </span>
            </button>
          }

          <div class="p-5 sm:p-6 lg:flex lg:flex-col lg:justify-center lg:p-8">
            <p class="rotulo text-abeto-2">Reunião com a diretoria</p>
            <h2 id="titulo-reuniao" class="display mt-2 text-[26px] leading-[1.08] font-bold text-balance lg:text-[30px]">
              {{ r && (r.estado === 'AGUARDANDO' || !r.dados) ? 'A apresentação abre com o resultado' : 'Apresente o resultado para a diretoria' }}
            </h2>
            @if (rt) {
              <p class="mt-2.5 text-[15.5px] leading-snug text-abeto-2">
                {{ rt.telas.length }} telas para a TV da sala, com a marca da {{ rt.empresa.nome }}{{ rt.apresentador ? ' e a sua' : '' }}. No notebook, as notas do que dizer abrem em outra janela.
              </p>
              @if (rt.final) {
                <p class="mt-4 inline-flex min-h-8 items-center gap-1.5 self-start rounded-full bg-ascensao-suave px-3 text-[13.5px] font-bold text-[#17714A]">
                  <i class="block size-2 rounded-full bg-current" aria-hidden="true"></i>
                  Resultado final · {{ rt.respostas | number }} respostas
                </p>
              } @else {
                <p class="mt-4 rounded-2xl bg-plato-suave px-4 py-3 text-[14.5px] leading-snug text-[#855300]">
                  <strong class="font-semibold">Resultado parcial, com {{ rt.respostas | number }} respostas.</strong>
                  {{ prazo() ? 'A avaliação vai até ' + prazo() + '.' : '' }}
                  O resultado final traz também a tela dos cargos: se der, marque a reunião para depois do fim.
                </p>
              }
              <div class="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                <button type="button" class="botao-primario" (click)="abrirApresentacao()">
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4.8v14.4l11.4-7.2z" fill="currentColor" /></svg>
                  Começar a apresentação
                </button>
                <button type="button" class="botao-secundario min-h-[58px]" [attr.aria-busy]="baixando()" [disabled]="baixando()" (click)="baixar()">
                  @if (baixando()) {
                    <span class="size-5 animate-spin rounded-full border-2 border-linha border-t-abeto" aria-hidden="true"></span>
                    Gerando o PDF…
                  } @else {
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    {{ compartilha ? 'Compartilhar em PDF' : 'Baixar em PDF' }}
                  }
                </button>
              </div>
              @if (erroArquivo(); as e) {
                <p class="aparecer mt-3 text-[15px] font-medium text-travada" role="alert">{{ e }}</p>
              }
            } @else if (r && (r.estado === 'AGUARDANDO' || !r.dados)) {
              <p class="mt-2.5 text-[15.5px] leading-snug text-abeto-2">
                As telas para a diretoria ficam prontas quando o resultado do grupo abrir, com {{ r.minimo }} respostas.
                {{ r.faltamParaAbrir === 1 ? 'Falta 1.' : 'Faltam ' + r.faltamParaAbrir + '.' }} Enquanto isso, deixe a sua marca pronta.
              </p>
            } @else {
              <!-- O resultado já abriu: as telas só esperam as logos (como cada uma vai sobre o escuro). -->
              <p class="mt-3 flex items-center gap-2.5 text-[15.5px] text-abeto-2" aria-busy="true">
                <span class="size-5 animate-spin rounded-full border-2 border-linha border-t-abeto" aria-hidden="true"></span>
                Preparando as telas…
              </p>
            }

            <!-- A sua marca nas telas: cadastrada uma vez, em Sua marca, vale para todas as empresas. -->
            <div class="mt-5 flex flex-col gap-3 border-t border-linha/70 pt-4 sm:flex-row sm:items-center">
              <div class="flex min-w-0 flex-1 items-center gap-3">
                @if (a?.logo; as l) {
                  <span class="inline-flex h-11 shrink-0 items-center rounded-xl bg-white px-2.5 ring-1 ring-linha"><img [src]="l.url" alt="" class="block h-7 w-auto max-w-32 object-contain" /></span>
                }
                <p class="min-w-0 text-[14.5px] leading-snug">
                  @if (a?.nome || a?.logo) {
                    <span class="block text-abeto-2">Apresentado por</span>
                    <strong class="block truncate font-semibold">{{ a?.nome || 'a sua logo' }}</strong>
                  } @else {
                    <span class="text-abeto-2">Por enquanto, as telas levam só a marca da empresa.</span>
                  }
                </p>
              </div>
              <a routerLink="/administrador/sua-marca" class="botao-marca justify-center">
                {{ a?.nome || a?.logo ? 'Mudar a sua marca' : 'Cadastrar a sua marca' }}
              </a>
            </div>
            <!-- O contato do fim é o de quem está logado: quem apresenta é quem a diretoria procura depois. -->
            @if (vendedor(); as v) {
              <p class="mt-3 text-[14px] leading-snug text-abeto-2">
                No fim, o seu contato: <span class="font-medium text-abeto">{{ v.email }}{{ v.whatsapp ? ' · ' + whatsappLegivel(v.whatsapp) : '' }}</span>.
                @if (!v.whatsapp) {
                  <a routerLink="/administrador/usuarios" class="font-semibold text-abeto underline decoration-linha underline-offset-4 hover:decoration-abeto">Cadastre o seu WhatsApp</a> para ele aparecer também.
                }
              </p>
            }
          </div>
        </section>
      }

      <app-resultado-rh
        class="mt-8"
        [resultado]="r ?? undefined"
        [carregando]="dados.resultado.isLoading() && !r"
        [erro]="erro()"
        (tentar)="dados.resultado.reload()"
        [empresaId]="empresaIdNumero()"
        [empresa]="nome()"
        [encerraEm]="painel()?.encerraEm ?? null"
        [agora]="agora()"
        [arquivoPdf]="arquivoPdf()"
        [pdfNoTopo]="false"
      />
    </main>

    <!-- A apresentação, em tela cheia, por cima da página (?apresentar=). -->
    @if (roteiroCongelado(); as congelado) {
      @defer (on immediate) {
        <app-apresentacao-diretoria
          [roteiro]="congelado"
          [inicio]="telaApresentada() ?? 1"
          [empresaId]="empresaIdNumero()"
          [pedirTelaCheia]="abriuApresentacaoAqui"
          (mudou)="mudouTela($event)"
          (fechar)="fecharApresentacao()"
        />
      }
    }
  `,
})
export class AdminResultado {
  private readonly router = inject(Router);
  private readonly atual = inject(EmpresaAtual);
  private readonly contas = inject(ContasDeTeste);

  /** ?apresentar=3: a apresentação aberta na tela 3 (o "voltar" fecha). */
  readonly apresentar = input<string>();

  protected readonly dados = dadosDaApresentacao(() => this.atual.id());
  /** Quem está logado: o contato que vai no encerramento. */
  protected readonly vendedor = inject(SessaoPainel).usuario;
  protected readonly whatsappLegivel = whatsappLegivel;
  protected readonly empresaIdNumero = computed(() => Number(this.atual.id()) || 0);
  protected readonly resultado = computed(() => (this.dados.resultado.hasValue() ? this.dados.resultado.value() : null));
  protected readonly painel = computed(() => (this.dados.painel.hasValue() ? this.dados.painel.value() : null));
  protected readonly apresentador = computed(() => (this.dados.apresentador.hasValue() ? this.dados.apresentador.value() : null));
  protected readonly roteiroAtual = this.dados.roteiro;
  protected readonly nome = computed(() => this.painel()?.empresa.nome ?? (this.atual.empresa.hasValue() ? this.atual.empresa.value().nome : ''));
  protected readonly prazo = computed(() => {
    const p = this.painel();
    return p?.encerraEm && !p.encerrada ? prazoPorExtenso(p.encerraEm) : null;
  });
  protected readonly erro = computed(() => {
    const e = this.dados.resultado.error();
    return e ? (problemaDe(e).detail ?? 'Não foi possível carregar o resultado.') : null;
  });
  protected readonly arquivoPdf = computed(() => this.contas.endereco(`${API_ADMIN}/empresas/${this.atual.id()}/relatorio.pdf`));

  protected readonly agora = signal(Date.now());
  protected readonly compartilha = podeCompartilharArquivos();
  protected readonly baixando = signal(false);
  protected readonly erroArquivo = signal<string | null>(null);

  /** A tela da apresentação no endereço (contando de 1), ou null se ela está fechada. */
  protected readonly telaApresentada = computed(() => {
    const n = Number(this.apresentar());
    return Number.isInteger(n) && n > 0 ? n : null;
  });
  /** Abriu a apresentação por um clique aqui: fechar volta no histórico e dá para pedir a tela cheia. */
  protected abriuApresentacaoAqui = false;
  /** Ao abrir, o roteiro congela: a página continua atualizando por trás, mas a reunião não muda. */
  protected readonly roteiroCongelado = signal<Roteiro | null>(null);

  constructor() {
    const relogio = setInterval(() => this.agora.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));

    effect(() => {
      const aberta = this.telaApresentada() !== null;
      const roteiro = this.roteiroAtual();
      untracked(() => {
        if (!aberta) this.roteiroCongelado.set(null);
        else if (roteiro && !this.roteiroCongelado()) this.roteiroCongelado.set(roteiro);
      });
    });
  }

  /** Voltou para a aba do navegador: os números da página (não os da apresentação aberta) se atualizam. */
  protected voltouParaAba() {
    if (document.visibilityState !== 'visible' || this.roteiroCongelado()) return;
    this.agora.set(Date.now());
    this.dados.recarregar();
  }

  protected abrirApresentacao() {
    this.abriuApresentacaoAqui = true;
    void this.router.navigate([], { queryParams: { apresentar: 1 }, queryParamsHandling: 'merge', state: MANTER_ROLAGEM });
  }

  protected mudouTela(n: number) {
    if (n === this.telaApresentada()) return;
    void this.router.navigate([], { queryParams: { apresentar: n }, queryParamsHandling: 'merge', replaceUrl: true, state: MANTER_ROLAGEM });
  }

  protected fecharApresentacao() {
    if (this.abriuApresentacaoAqui) {
      this.abriuApresentacaoAqui = false;
      history.back();
      return;
    }
    void this.router.navigate([], { queryParams: { apresentar: null }, queryParamsHandling: 'merge', replaceUrl: true, state: MANTER_ROLAGEM });
  }

  protected async baixar() {
    this.erroArquivo.set(null);
    this.baixando.set(true);
    try {
      const arquivo = await buscarArquivo(this.arquivoPdf(), 'resultado.pdf');
      if (this.compartilha) {
        const r = await compartilharArquivo(arquivo, `Resultado do grupo · ${this.nome()}`);
        if (r === 'precisa-de-toque') salvarBlob(arquivo, arquivo.name);
      } else {
        salvarBlob(arquivo, arquivo.name);
      }
    } catch (e) {
      this.erroArquivo.set(e instanceof Error ? e.message : (problemaDe(e).detail ?? 'Algo deu errado. Tente de novo.'));
    } finally {
      this.baixando.set(false);
    }
  }
}
