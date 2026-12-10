import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Titulo } from '../catalogo';
import { PortalGrade } from '../grade/portal-grade';
import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';

type Filtro = 'andamento' | 'indicados' | 'lista' | 'concluidos' | 'curtidos';

interface Colecao {
  id: Filtro;
  nome: string;
  itens: Titulo[];
  vazio: string;
}

/**
 * Seus conteúdos: as coleções da pessoa num lugar só, escolhidas pelos filtros (Em andamento,
 * Indicados, Minha lista, Concluídos, Curtidos), numa grade (nada essencial fica escondido numa rolagem
 * de lado). O #minha-lista do menu do perfil abre direto na Minha lista.
 */
@Component({
  selector: 'app-seus-conteudos',
  imports: [PortalGrade, Icone, RouterLink],
  template: `
    <section id="minha-lista" class="conteudos" aria-labelledby="conteudos-titulo">
      <h2 id="conteudos-titulo" class="titulo">Seus conteúdos</h2>
      <div class="filtros" role="group" aria-label="Mostrar">
        @for (c of colecoes(); track c.id) {
          <button
            type="button"
            class="filtro"
            [attr.aria-pressed]="escolhido() === c.id"
            (click)="escolha.set(c.id)"
          >
            {{ c.nome }} <span class="conta">{{ c.itens.length }}</span>
          </button>
        }
      </div>
      @if (atual(); as c) {
        @if (c.itens.length) {
          <app-portal-grade [itens]="c.itens" />
        } @else {
          <div class="vazio">
            <p>{{ c.vazio }}</p>
            <a class="ir" routerLink="/portal-lider"
              >Explorar o portal <app-icone nome="seta-direita" [tamanho]="18"
            /></a>
          </div>
        }
      }
      <p class="quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    </section>
  `,
  styleUrls: ['./seus-conteudos.css'],
})
export class SeusConteudos {
  /** Os conteúdos indicados pelo gestor (do servidor, com a data). */
  readonly indicados = input<Titulo[]>([]);
  readonly empresas = input<string[]>([]);

  private readonly estado = inject(PortalEstado);
  private readonly fragmento = toSignal(inject(ActivatedRoute).fragment);

  protected readonly colecoes = computed<Colecao[]>(() => {
    const concluidos = new Set(this.estado.concluidos().map((t) => t.id));
    return [
      {
        id: 'andamento',
        nome: 'Em andamento',
        itens: this.estado.continuar(),
        vazio: 'O que você começar a assistir fica aqui, com o ponto em que parou.',
      },
      {
        id: 'indicados',
        nome: 'Indicados',
        itens: this.indicados().filter((t) => !concluidos.has(t.id)),
        vazio: 'Quando o seu gestor indicar um conteúdo para você, ele aparece aqui.',
      },
      {
        id: 'lista',
        nome: 'Minha lista',
        itens: this.estado.minhaLista(),
        vazio: 'Guarde conteúdos para ver depois: é só tocar no + de qualquer título.',
      },
      {
        id: 'concluidos',
        nome: 'Concluídos',
        itens: this.concluidosRecentes(),
        vazio: 'Os conteúdos que você terminar ficam aqui, para rever quando quiser.',
      },
      {
        id: 'curtidos',
        nome: 'Curtidos',
        itens: this.estado.gostei(),
        vazio: 'Os conteúdos que você curtir ficam aqui.',
      },
    ];
  });

  /**
   * O filtro que a pessoa tocou (ou a Minha lista, quando o endereço pede #minha-lista). Só muda com
   * ela ou com o endereço: os dados que chegam depois não trocam a escolha.
   */
  protected readonly escolha = linkedSignal<Filtro | null>(() =>
    this.fragmento() === 'minha-lista' ? 'lista' : null,
  );
  /** Sem escolha, o primeiro filtro com conteúdo. */
  protected readonly escolhido = computed<Filtro>(
    () => this.escolha() ?? this.colecoes().find((c) => c.itens.length)?.id ?? 'andamento',
  );
  protected readonly atual = computed(
    () => this.colecoes().find((c) => c.id === this.escolhido()) ?? null,
  );

  protected readonly quemVe = computed(() => {
    const empresa = this.empresas()[0];
    return empresa
      ? `${empresa} vê o que você começou, concluiu e curtiu. A Minha lista, só você.`
      : 'Só você e a equipe da plataforma veem o que você começou, concluiu e curtiu. A Minha lista, só você.';
  });

  /** Os concluídos, o de conclusão mais recente primeiro. */
  private concluidosRecentes(): Titulo[] {
    const progresso = this.estado.progresso();
    const quando = (t: Titulo) => progresso[t.id]?.concluidoEm ?? progresso[t.id]?.quando ?? 0;
    return [...this.estado.concluidos()].sort((a, b) => quando(b) - quando(a));
  }
}
