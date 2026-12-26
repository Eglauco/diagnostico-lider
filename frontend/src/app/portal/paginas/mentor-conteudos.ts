import { Component, computed, inject, input } from '@angular/core';

import { PortalCartao } from '../cartao/portal-cartao';
import { disponivel, duracao, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { faltaTempo, quantoFalta } from '../jornada/contas-da-jornada';
import { PortalEstado } from '../portal-estado';
import { TelaDoPortal } from '../tela';

interface Item {
  titulo: Titulo;
  situacao: 'andamento' | 'concluido' | 'novo';
  /** A parte já vista do conteúdo inteiro (0 a 1), só do que está em andamento. */
  vista: number | null;
  /** "Trilha · faltam 1 h 4 min". */
  linha: string;
}

/**
 * Os conteúdos do mentor, com o caminho da pessoa por eles: quantos ela já concluiu, o que falta do que começou (na
 * frente) e o tamanho dos outros. Os mais vistos antes; os em breve, no fim.
 */
@Component({
  selector: 'app-mentor-conteudos',
  imports: [Icone, PortalCartao],
  template: `
    <section id="conteudos" class="mp-parte" aria-labelledby="mp-conteudos" tabindex="-1">
      <div class="mp-topo">
        <h2 id="mp-conteudos">
          {{ itens().length === 1 ? 'Conteúdo' : 'Conteúdos' }} com {{ nome() }}
        </h2>
        @if (feitos(); as f) {
          <p>{{ f }}</p>
        }
      </div>
      <ul role="list" [style.--colunas]="colunas()">
        @for (i of itens(); track i.titulo.id) {
          <li>
            <app-portal-cartao
              [titulo]="i.titulo"
              [variante]="i.situacao === 'andamento' ? 'continuar' : 'padrao'"
              [vista]="i.vista"
              tamanhos="(min-width: 1100px) 23vw, (min-width: 800px) 31vw, 46vw"
            />
            <p class="linha" [class.feito]="i.situacao === 'concluido'">
              @if (i.situacao === 'concluido') {
                <app-icone nome="ok" [tamanho]="16" [espessura]="2.6" />
              }
              {{ i.linha }}
            </p>
          </li>
        }
      </ul>
    </section>
  `,
  styleUrl: './mentor-partes.css',
  styles: `
    section.mp-parte {
      margin-top: 28px;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(var(--colunas), minmax(0, 1fr));
      gap: 22px 14px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .linha {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 9px 2px 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.35;
    }
    .linha.feito {
      color: #7fe3a7;
    }
    @media (max-width: 799px) {
      ul {
        gap: 16px 8px;
      }
      .linha {
        margin-top: 7px;
        font-size: 13px;
      }
    }
  `,
})
export class MentorConteudos {
  readonly conteudos = input.required<Titulo[]>();
  /** O primeiro nome do mentor. */
  readonly nome = input.required<string>();

  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly estado = inject(PortalEstado);
  private readonly tela = inject(TelaDoPortal);

  /** Cartões grandes: quatro por linha no computador, dois no celular. */
  protected readonly colunas = computed(() => Math.min(4, Math.max(2, this.tela.porPagina() - 1)));

  protected readonly itens = computed<Item[]>(() => {
    const emAndamento = new Set(this.estado.continuar().map((t) => t.id));
    const itens = this.conteudos().map((titulo) => this.item(titulo, emAndamento));
    return [
      ...itens.filter((i) => i.situacao === 'andamento'),
      ...itens.filter((i) => i.situacao !== 'andamento'),
    ];
  });

  /** "Você concluiu 1 de 4" (vazio enquanto não concluiu nenhum). */
  protected readonly feitos = computed(() => {
    const abertos = this.conteudos().filter(disponivel);
    const n = abertos.filter((t) => this.estado.progressoDe(t.id)?.concluido).length;
    if (!n) return '';
    if (n < abertos.length) return `Você concluiu ${n} de ${abertos.length}`;
    return n === 1 ? 'Você concluiu este conteúdo' : `Você concluiu todos os ${n}`;
  });

  private item(titulo: Titulo, emAndamento: ReadonlySet<string>): Item {
    const categoria = this.catalogo.nomeDaCategoria(titulo);
    const p = this.estado.progressoDe(titulo.id);
    if (!disponivel(titulo))
      return { titulo, situacao: 'novo', vista: null, linha: `${categoria} · em breve` };
    if (emAndamento.has(titulo.id)) {
      const { faltam, fracao } = quantoFalta(titulo, p);
      const linha = p?.concluido ? 'revendo' : faltaTempo(faltam);
      return {
        titulo,
        situacao: 'andamento',
        vista: Math.max(0.02, fracao),
        linha: `${categoria} · ${linha}`,
      };
    }
    if (p?.concluido)
      return {
        titulo,
        situacao: 'concluido',
        vista: null,
        linha: `${categoria} · você concluiu`,
      };
    return { titulo, situacao: 'novo', vista: null, linha: `${categoria} · ${duracao(titulo)}` };
  }
}
