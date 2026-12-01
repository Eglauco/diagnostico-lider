import { IMAGE_LOADER, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { afterNextRender, Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';

import { buscar, disponivel, duracao, nomeDoTipo, Titulo, TITULOS } from '../../portal/catalogo';
import { carregarImagem } from '../../portal/imagens';
import { primeiroNome } from '../rh-api';
import { FocoDaIndicacao } from './copiloto';
import { dimensaoDe, EvolucaoDoLider } from './dados-exemplo';
import { Indicacao } from './mensagens-portal';
import { haQuanto } from './situacoes';

const porPopularidade = (lista: Titulo[]) => [...lista].sort((a, b) => b.popularidade - a.popularidade);

/**
 * Indicar uma trilha ou palestra do Portal do Líder a um líder (ou a vários). Abre com as sugestões
 * para a dimensão mais frágil do grupo; com um líder só, marca o que ele já concluiu, o que está
 * fazendo e o que já foi indicado. Depois de indicar, a página oferece a mensagem pronta.
 */
@Component({
  selector: 'app-indicar-rh',
  imports: [NgOptimizedImage, NgTemplateOutlet],
  providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
  styleUrls: ['../acompanhar.css', './folha.css'],
  template: `
    <dialog #folha class="folha folha-centro" aria-labelledby="indicar-titulo" (close)="fechar.emit()" (click)="cliqueFora($event)">
      <div class="flex max-h-[inherit] flex-col">
        <div class="flex items-start justify-between gap-3 px-5 pt-4 lg:px-7 lg:pt-6">
          <div class="min-w-0 pt-2">
            <p class="secao-titulo">Portal do Líder</p>
            <h2 id="indicar-titulo" class="display mt-1 text-[26px] leading-tight font-bold">{{ titulo() }}</h2>
          </div>
          <button type="button" class="folha-fechar -mr-2 shrink-0" (click)="folha.close()" aria-label="Fechar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
          </button>
        </div>

        <div class="px-5 pt-3 lg:px-7">
          <label for="indicar-busca" class="sr-only">Buscar trilha ou palestra</label>
          <div class="relative">
            <svg class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-abeto-3" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" stroke-linecap="round" /></svg>
            <input
              #campo
              id="indicar-busca"
              type="search"
              enterkeyhint="search"
              autocomplete="off"
              placeholder="Buscar por nome ou tema"
              class="h-13 w-full rounded-full bg-white pr-4 pl-11 text-[16px] ring-1 ring-linha outline-none placeholder:text-abeto-3 focus:ring-2 focus:ring-abeto"
              [value]="busca()"
              (input)="busca.set(campo.value)"
            />
          </div>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-[max(24px,env(safe-area-inset-bottom))] lg:px-7 lg:pb-7">
          @if (busca().trim()) {
            <ul class="mt-2" aria-label="Resultado da busca">
              @for (t of encontrados(); track t.id) {
                <ng-container [ngTemplateOutlet]="item" [ngTemplateOutletContext]="{ $implicit: t }" />
              } @empty {
                <li class="py-8 text-center text-[15px] text-abeto-2">Nada com “{{ busca() }}”. Tente outro tema.</li>
              }
            </ul>
          } @else {
            <section class="mt-3" aria-labelledby="indicar-sugestoes">
              <h3 id="indicar-sugestoes" class="text-[15px] font-semibold">{{ foco()?.rotulo ?? 'Para ' + dimensao() + ', o ponto mais frágil do grupo' }}</h3>
              <ul class="mt-1">
                @for (t of sugeridos(); track t.id) {
                  <ng-container [ngTemplateOutlet]="item" [ngTemplateOutletContext]="{ $implicit: t }" />
                }
              </ul>
            </section>
            <section class="mt-5" aria-labelledby="indicar-trilhas">
              <h3 id="indicar-trilhas" class="secao-titulo">Trilhas</h3>
              <ul class="mt-1">
                @for (t of trilhas(); track t.id) {
                  <ng-container [ngTemplateOutlet]="item" [ngTemplateOutletContext]="{ $implicit: t }" />
                }
              </ul>
            </section>
            <section class="mt-5" aria-labelledby="indicar-palestras">
              <h3 id="indicar-palestras" class="secao-titulo">Palestras</h3>
              <ul class="mt-1">
                @for (t of palestras(); track t.id) {
                  <ng-container [ngTemplateOutlet]="item" [ngTemplateOutletContext]="{ $implicit: t }" />
                }
              </ul>
            </section>
          }
        </div>
      </div>
    </dialog>

    <ng-template #item let-t>
      @let estado = estadoDe(t);
      <li class="flex items-center gap-3 border-b border-linha/60 py-3 last:border-0">
        <img [ngSrc]="t.foto + '?ar=16:9'" width="96" height="54" alt="" class="block shrink-0 rounded-xl bg-abeto/10 object-cover" />
        <span class="min-w-0 flex-1">
          <span class="block text-[15.5px] leading-snug font-semibold">{{ t.nome }}</span>
          <span class="block text-[13px] text-abeto-2">{{ nomeDoTipo(t) }} · {{ duracao(t) }}{{ estado ? ' · ' + estado : '' }}</span>
        </span>
        <button
          type="button"
          class="inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[14.5px] font-semibold transition"
          [class]="concluiu(t) ? 'text-abeto-3' : 'bg-acao text-sobre-acao hover:bg-acao-forte'"
          [disabled]="concluiu(t)"
          [attr.aria-label]="'Indicar ' + t.nome"
          (click)="indicou.emit(t)"
        >
          {{ concluiu(t) ? 'Concluída' : 'Indicar' }}
        </button>
      </li>
    </ng-template>
  `,
})
export class IndicarRh {
  readonly lideres = input.required<EvolucaoDoLider[]>();
  /** A dimensão mais frágil do grupo (as sugestões do topo). */
  readonly dimensao = input.required<string>();
  /** Um foco no lugar da dimensão do grupo (as trilhas que fecham uma lacuna de competência). */
  readonly foco = input<FocoDaIndicacao | null>(null);
  /** O que já foi indicado ao líder (com um líder só). */
  readonly indicacoes = input<Indicacao[]>([]);
  readonly indicou = output<Titulo>();
  readonly fechar = output<void>();

  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');
  protected readonly busca = signal('');
  protected readonly nomeDoTipo = nomeDoTipo;
  protected readonly duracao = duracao;

  protected readonly titulo = computed(() => {
    const lideres = this.lideres();
    return lideres.length === 1 ? `Indicar para ${primeiroNome(lideres[0].lider.nome)}` : `Indicar para ${lideres.length} líderes`;
  });
  private readonly todos = TITULOS.filter(disponivel);
  protected readonly sugeridos = computed(
    () => this.foco()?.titulos.slice(0, 4) ?? porPopularidade(this.todos.filter((t) => dimensaoDe(t) === this.dimensao())).slice(0, 4),
  );
  protected readonly trilhas = computed(() => porPopularidade(this.todos.filter((t) => t.tipo === 'trilha')));
  protected readonly palestras = computed(() => porPopularidade(this.todos.filter((t) => t.tipo === 'palestra')));
  protected readonly encontrados = computed(() => buscar(this.busca()).filter(disponivel));

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
  }

  /** Com um líder só: o que ele já fez com o título (ou quando foi indicado). */
  protected estadoDe(t: Titulo): string | null {
    const lideres = this.lideres();
    if (lideres.length !== 1) return null;
    const trilha = lideres[0].trilhas.find((x) => x.titulo.id === t.id);
    if (trilha) return trilha.concluidaHa !== null ? 'concluída' : `em andamento, ${Math.round(trilha.progresso * 100)}%`;
    if (lideres[0].palestras.some((p) => p.titulo.id === t.id)) return 'já assistiu';
    const indicacao = this.indicacoes().find((i) => i.tituloId === t.id);
    return indicacao ? `indicada ${haQuanto(Math.floor((Date.now() - indicacao.quando) / 86_400_000))}` : null;
  }

  protected concluiu(t: Titulo): boolean {
    const lideres = this.lideres();
    return lideres.length === 1 && lideres[0].trilhas.some((x) => x.titulo.id === t.id && x.concluidaHa !== null);
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }
}
