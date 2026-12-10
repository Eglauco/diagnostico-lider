import { IMAGE_LOADER, NgOptimizedImage } from '@angular/common';
import { afterNextRender, Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';

import { disponivel, duracao, nomeDaCategoria, Titulo, umVideoSo } from '../../portal/catalogo';
import { CATEGORIAS_DE_EXEMPLO, TITULOS_DE_EXEMPLO as TITULOS } from '../../portal/catalogo-exemplo';
import { carregarImagem } from '../../portal/imagens';
import { AvisoDaAba } from './aviso-da-aba';
import { DadosDaAba } from './dados-da-aba';
import { isoEm } from './dados-time';
import { IconeDev } from './icone-dev';

/**
 * Tornar um conteúdo obrigatório: qual conteúdo, até quando e para quem (todos ou um cargo). Quem já
 * começou continua de onde parou; o lembrete de prazo sai sozinho 3 dias antes (se a regra estiver ligada).
 */
@Component({
  selector: 'app-obrigatoria-rh',
  imports: [AvisoDaAba, IconeDev, NgOptimizedImage],
  providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
  styleUrls: ['./folha.css', './secoes.css'],
  styles: `
    .opcao-trilha {
      display: flex;
      min-height: 64px;
      align-items: center;
      gap: 12px;
      padding: 8px 12px 8px 10px;
      border-radius: 16px;
      background: #fff;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      cursor: pointer;
    }
    .opcao-trilha:has(:checked) {
      box-shadow: inset 0 0 0 2px var(--color-abeto);
    }
    .opcao-trilha:has(:focus-visible) {
      outline: 2px solid var(--color-acao);
      outline-offset: 2px;
    }
    .campo {
      display: block;
      width: 100%;
      height: 48px;
      margin-top: 6px;
      padding: 0 14px;
      border-radius: 14px;
      background: #fff;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      font-size: 16px;
    }
    .campo:focus-visible {
      outline: 2px solid var(--color-acao);
      outline-offset: 2px;
    }
  `,
  template: `
    <dialog #folha class="folha folha-centro" aria-labelledby="obrigatoria-titulo" (close)="fechar.emit()" (click)="cliqueFora($event)">
      <form class="flex max-h-[inherit] flex-col" (submit)="$event.preventDefault(); salvar()">
        <div class="flex items-start justify-between gap-3 px-5 pt-4 lg:px-7 lg:pt-6">
          <div class="min-w-0 pt-2">
            <p class="sobretitulo">Conteúdo obrigatório</p>
            <h2 id="obrigatoria-titulo" class="display mt-1 text-[26px] leading-tight font-bold">Escolha o conteúdo e o prazo</h2>
          </div>
          <button type="button" class="folha-fechar -mr-2 shrink-0" (click)="folha.close()" aria-label="Fechar">
            <app-icone-dev nome="fechar" [tamanho]="20" [traco]="2.4" />
          </button>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] lg:px-7 lg:pb-7">
          <fieldset class="mt-2">
            <legend class="sobretitulo">Conteúdo</legend>
            <ul class="mt-2 space-y-2">
              @for (t of conteudos(); track t.id) {
                <li>
                  <label class="opcao-trilha">
                    <input type="radio" name="conteudo" class="size-5 shrink-0 accent-[var(--color-abeto)]" [value]="t.id" [checked]="escolhida() === t.id" (change)="escolhida.set(t.id)" />
                    <img [ngSrc]="t.foto + '?ar=16:9'" width="72" height="41" alt="" class="block shrink-0 rounded-lg bg-abeto/10 object-cover" />
                    <span class="min-w-0">
                      <span class="block text-[15px] leading-snug font-semibold">{{ t.nome }}</span>
                      <span class="block text-[13px] text-abeto-2">{{ categoriaDe(t) }} · {{ duracao(t) }} · {{ t.mentores.join(', ') }}</span>
                    </span>
                  </label>
                </li>
              } @empty {
                <li class="texto-apoio">Todos os conteúdos do portal já são obrigatórios.</li>
              }
            </ul>
          </fieldset>

          <div class="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label for="obrigatoria-prazo" class="text-[14.5px] font-semibold">Prazo</label>
              <input #campoPrazo id="obrigatoria-prazo" type="date" class="campo" [min]="minimo" [value]="prazo()" (input)="prazo.set(campoPrazo.value)" />
            </div>
            @if (dados.cargos().length > 1) {
              <div>
                <label for="obrigatoria-cargo" class="text-[14.5px] font-semibold">Para quem</label>
                <select #campoCargo id="obrigatoria-cargo" class="campo" [value]="cargo()" (change)="cargo.set(campoCargo.value)">
                  <option value="">Todos os líderes</option>
                  @for (c of dados.cargos(); track c) {
                    <option [value]="c">Só {{ c }}</option>
                  }
                </select>
              </div>
            }
          </div>
          <p class="texto-apoio mt-4">Quem já começou continua de onde parou. 3 dias antes do prazo, sai um lembrete para quem não concluiu.</p>
          <button type="submit" class="botao-primario mt-5 min-h-12 w-full" [disabled]="!escolhida() || !prazo()">Tornar obrigatório</button>
        </div>
      </form>
      <app-aviso-da-aba />
    </dialog>
  `,
})
export class ObrigatoriaRh {
  readonly fechar = output<void>();

  protected readonly dados = inject(DadosDaAba);
  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');

  protected readonly duracao = duracao;
  protected readonly minimo = isoEm(7);
  protected readonly escolhida = signal<string | null>(null);
  protected readonly prazo = signal(isoEm(30));
  protected readonly cargo = signal('');
  /** Os conteúdos que ainda não são obrigatórios: os de várias aulas primeiro, cada grupo do mais visto ao menos. */
  protected readonly conteudos = computed(() => {
    const ja = new Set(this.dados.obrigatorias().map((o) => o.titulo.id));
    return TITULOS.filter((t) => disponivel(t) && !ja.has(t.id)).sort((a, b) => Number(umVideoSo(a)) - Number(umVideoSo(b)) || b.popularidade - a.popularidade);
  });

  protected categoriaDe(t: Titulo): string {
    return nomeDaCategoria(t, CATEGORIAS_DE_EXEMPLO);
  }

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
  }

  protected salvar(): void {
    const id = this.escolhida();
    if (!id || !this.prazo()) return;
    this.dados.adicionarObrigatoria(id, this.prazo(), this.cargo() || null);
    this.folha().nativeElement.close();
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }
}
