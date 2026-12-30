import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { iniciais, Mentor, nomeEmPartes, primeiroNome } from '../catalogo';
import { ComunidadeDoPortal, type DuvidaRespondida } from '../comunidade/comunidade-do-portal';
import { contar } from '../comunidade/dados-da-comunidade';
import { MenuDaPergunta } from '../comunidade/menu-da-pergunta';
import { recadoDaDenuncia } from '../comunidade/motivos-da-denuncia';
import { PerguntasDoPortal } from '../comunidade/perguntas-do-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';

/** Quantas dúvidas aparecem antes do "Ver mais". */
const DE_INICIO = 6;

/**
 * As dúvidas que o mentor respondeu nas aulas (sem o nome de quem perguntou), com o atalho para a pergunta na aula, e o
 * convite para perguntar. Sem dúvida respondida, fica só o convite; sem poder perguntar (a equipe, ou o mentor sem
 * acesso), só os temas do "Pergunte-me sobre", quando existem. Na página do próprio mentor, o convite vira "Editar". A
 * pergunta de outra pessoa tem o ⋯, com o "Denunciar".
 */
@Component({
  selector: 'app-mentor-duvidas',
  imports: [FocoDaFoto, Icone, MenuDaPergunta, NgOptimizedImage, RouterLink],
  template: `
    @if (duvidas().length) {
      <section id="duvidas" class="mp-parte" aria-labelledby="mp-duvidas" tabindex="-1">
        <div class="mp-topo">
          <h2 id="mp-duvidas">Dúvidas que {{ primeiro() }} respondeu</h2>
          <p>Perguntas de líderes, direto das aulas</p>
        </div>
        <ul class="lista" role="list">
          @for (d of visiveis(); track d.id) {
            <li class="mp-cartao duvida">
              @if (comunidade.denuncia('pergunta', d.id); as motivo) {
                <p class="oculta" role="status" tabindex="-1" [attr.data-denunciada]="d.id">
                  <app-icone nome="olho-fechado" [tamanho]="20" />
                  <span>{{ recado('pergunta', motivo) }}</span>
                </p>
              } @else {
                @if (perguntas.podeEscrever() && !suas().has(d.id)) {
                  <app-menu-da-pergunta [pergunta]="d.id" (denunciou)="denunciou(d.id)" />
                }
                <p class="onde">{{ nomeEmPartes(d.conteudoNome)[0] }}</p>
                <h3>{{ d.pergunta }}</h3>
                <div class="resposta">
                  <span class="foto" aria-hidden="true">
                    @if (mentor().foto; as foto) {
                      <img
                        [ngSrc]="foto"
                        [focoDe]="foto"
                        fill
                        ngSrcset="240w"
                        sizes="36px"
                        alt=""
                      />
                    } @else {
                      {{ iniciais(mentor().nome) }}
                    }
                  </span>
                  <p><span class="sr-only">Resposta: </span>{{ d.resposta }}</p>
                </div>
                <div class="pe">
                  @if (d.resolveu) {
                    <span class="resolveu">
                      <app-icone nome="ok" [tamanho]="16" [espessura]="2.6" />
                      Resolveu para {{ contar(d.resolveu, 'líder', 'líderes') }}
                    </span>
                  }
                  <a
                    class="mp-link"
                    [routerLink]="['/portal-lider/assistir', d.conteudo]"
                    [queryParams]="{ aula: d.aula, perguntas: 1, pergunta: d.id }"
                    [attr.aria-label]="'Ver na aula: ' + d.pergunta"
                    >Ver na aula</a
                  >
                </div>
              }
            </li>
          }
        </ul>
        @if (faltam() > 0) {
          <button type="button" class="mp-mais" (click)="todas.set(true)">
            Ver mais {{ numero(faltam()) }} <app-icone nome="seta-baixo" [tamanho]="18" />
          </button>
        }
      </section>
    }

    @if (sua() || podePerguntar() || temas().length) {
      <section
        class="mp-cartao convite"
        [class.junto]="duvidas().length"
        aria-labelledby="mp-convite"
      >
        <div class="convite-texto">
          @if (sua()) {
            <h3 id="mp-convite">Pergunte-me sobre</h3>
            @if (!temas().length) {
              <p>
                Escolha até 5 temas em que você quer receber dúvidas. Eles aparecem aqui, para os
                líderes.
              </p>
            }
          } @else if (podePerguntar()) {
            <h3 id="mp-convite">Ficou com uma dúvida?</h3>
            <p>Escolha a aula e escreva. Seu nome só aparece se você quiser.</p>
          } @else {
            <h3 id="mp-convite">Pergunte a {{ primeiro() }} sobre</h3>
          }
          @if (temas().length) {
            <ul
              class="mp-temas"
              [attr.aria-label]="'Temas em que ' + primeiro() + ' gosta de ajudar'"
            >
              @for (t of temas(); track t) {
                <li>{{ t }}</li>
              }
            </ul>
          }
        </div>
        @if (sua()) {
          <button type="button" class="acao cinza" (click)="editar.emit()">
            <app-icone nome="lapis" [tamanho]="18" />
            {{ temas().length ? 'Editar os temas' : 'Escolher os temas' }}
          </button>
        } @else if (podePerguntar()) {
          <button type="button" class="acao" (click)="perguntar.emit()">
            Perguntar a {{ primeiro() }}
          </button>
        }
      </section>
    }
  `,
  styleUrls: ['./mentor-partes.css', './mentor-duvidas.css'],
})
export class MentorDuvidas {
  readonly mentor = input.required<Mentor>();
  readonly duvidas = input.required<DuvidaRespondida[]>();
  /** Os temas do "Pergunte-me sobre", que o próprio mentor escolhe. */
  readonly temas = input<string[]>([]);
  readonly podePerguntar = input(false);
  /** A página é de quem está vendo. */
  readonly sua = input(false);
  readonly perguntar = output<void>();
  readonly editar = output<void>();

  protected readonly comunidade = inject(ComunidadeDoPortal);
  protected readonly perguntas = inject(PerguntasDoPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly nomeEmPartes = nomeEmPartes;
  protected readonly numero = numero;
  protected readonly contar = contar;
  protected readonly recado = recadoDaDenuncia;
  protected readonly iniciais = iniciais;
  protected readonly primeiro = computed(() => primeiroNome(this.mentor().nome));

  /** Trocar de mentor encolhe a lista de novo. */
  protected readonly todas = linkedSignal<string, boolean>({
    source: () => this.mentor().id,
    computation: () => false,
  });
  protected readonly visiveis = computed(() =>
    this.todas() ? this.duvidas() : this.duvidas().slice(0, DE_INICIO),
  );
  protected readonly faltam = computed(() => this.duvidas().length - this.visiveis().length);
  /** As que você mesmo perguntou: a página não diz de quem é cada uma, e a sua não tem o "Denunciar". */
  protected readonly suas = computed(() => new Set(this.perguntas.minhas()?.map((p) => p.id)));

  constructor() {
    effect(() => {
      if (!this.duvidas().length || !this.perguntas.podeEscrever()) return;
      untracked(() => {
        // Se falhar, a sua fica com o "Denunciar", e o servidor recusa com a explicação.
        if (!this.perguntas.minhas()) void this.perguntas.lerMinhas().catch(() => undefined);
      });
    });
  }

  /** O aviso já está no lugar da pergunta: ele leva o foco. */
  protected denunciou(id: string): void {
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>(`[data-denunciada="${id}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}
