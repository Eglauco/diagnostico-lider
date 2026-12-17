import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { CartaoDoItem } from './cartao-do-item';
import { creditos, fmt, ItemDaLoja, prazo } from './dados-da-loja';
import { EscadaDosCreditos } from './escada-dos-creditos';
import { LojaDoPortal } from './loja-do-portal';
import { MiniaturaDoItem } from './miniatura-do-item';
import { TrocaDialogo } from './troca-dialogo';

type Filtro = 'todos' | 'trocar';
type Ordem = 'menor' | 'maior' | 'novos' | 'trocados';

const ORDENS: { id: Ordem; nome: string }[] = [
  { id: 'menor', nome: 'Menor custo' },
  { id: 'maior', nome: 'Maior custo' },
  { id: 'novos', nome: 'Novidades' },
  { id: 'trocados', nome: 'Mais trocados' },
];

/**
 * A vitrine da Store: o saldo com a escada dos itens, a Minha meta, o catálogo com filtros e ordem, e como a
 * Store funciona. Com as trocas desligadas (a chave geral, a da empresa ou a conta da equipe), o catálogo fica
 * só para consulta e os créditos continuam juntando.
 */
@Component({
  selector: 'app-loja-pagina',
  imports: [RouterLink, Icone, CartaoDoItem, EscadaDosCreditos, MiniaturaDoItem, TrocaDialogo],
  templateUrl: './loja-pagina.html',
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css', './loja-base.css', './loja-pagina.css'],
})
export class LojaPagina {
  protected readonly loja = inject(LojaDoPortal);
  protected readonly fmt = fmt;
  protected readonly creditos = creditos;
  protected readonly ordens = ORDENS;
  protected readonly total = computed(() => this.loja.itens().length);

  protected readonly filtro = signal<Filtro>('todos');
  protected readonly ordem = signal<Ordem>('menor');

  constructor() {
    void this.loja.carregar();
  }

  /**
   * Os filtros, com quantos itens cada um mostra: "Todos" e "Dá para trocar". Com as trocas desligadas, só
   * sobraria o "Todos", e aí os filtros somem.
   */
  protected readonly filtros = computed(() => {
    if (!this.loja.trocasLigadas()) return [];
    const itens = this.loja.itens();
    return [
      { id: 'todos' as const, nome: 'Todos', n: itens.length },
      { id: 'trocar' as const, nome: 'Dá para trocar', n: itens.filter((i) => this.loja.estado(i).situacao === 'trocar').length },
    ];
  });

  /** O filtro que vale: com os filtros escondidos, sempre "Todos". */
  private readonly filtroNaTela = computed<Filtro>(() => (this.filtros().length ? this.filtro() : 'todos'));

  protected readonly itens = computed(() => {
    const trocar = this.filtroNaTela() === 'trocar';
    const lista = this.loja.itens().filter((i) => !trocar || this.loja.estado(i).situacao === 'trocar');
    switch (this.ordem()) {
      case 'maior':
        return lista.sort((a, b) => b.preco - a.preco);
      case 'novos':
        return lista.sort((a, b) => Number(b.novo) - Number(a.novo) || a.preco - b.preco);
      case 'trocados':
        return lista.sort((a, b) => b.trocas - a.trocas);
      default:
        return lista.sort((a, b) => a.preco - b.preco);
    }
  });

  /** "12 itens", "3 itens em Dá para trocar". */
  protected readonly contagem = computed(() => {
    const n = this.itens().length;
    const itens = n === 1 ? '1 item' : `${fmt(n)} itens`;
    return this.filtroNaTela() === 'trocar' ? `${itens} em Dá para trocar` : itens;
  });

  /** O que a escada mostra, em texto (a escada é só desenho). */
  protected readonly textoDaEscada = computed(() => {
    const n = this.loja.alcancados();
    const p = this.loja.proximoDegrau();
    const total = this.total();
    if (!p) return `Seu saldo alcança os ${total} itens da Store.`;
    if (!n) return `Seu primeiro item está a ${creditos(p.preco)}: ${p.nome}.`;
    return `Seu saldo alcança ${n} dos ${total} itens. O próximo é ${p.nome}, a ${creditos(p.preco)}.`;
  });

  /** Por que as trocas estão fechadas para você, com o que dá para fazer. */
  protected readonly fechada = computed(() => {
    const t = this.loja.trocas();
    switch (t.motivo) {
      case 'empresa':
        return {
          titulo: `As trocas ainda não abriram na ${t.empresa ?? 'sua empresa'}`,
          texto:
            'Seus créditos continuam juntando e não vencem. Enquanto a sua empresa não libera as trocas, você já pode conhecer o catálogo.',
        };
      case 'equipe':
        return {
          titulo: 'Sua conta é da equipe do painel',
          texto: `Contas da equipe só consultam a Store: as trocas são dos líderes. O catálogo aparece como os líderes ${
            t.empresa ? `da ${t.empresa}` : 'sem empresa'
          } veem.`,
        };
      default:
        return {
          titulo: 'As trocas da Store abrem em breve',
          texto:
            'Seus créditos já estão juntando e não vencem. Quando o regulamento sair, as trocas abrem e avisamos você aqui no sino.',
        };
    }
  });

  /** A meta: "Você já juntou 180 de 600" até a metade; depois, "Faltam 120 créditos". */
  protected readonly contaDaMeta = computed(() => {
    const m = this.loja.itemDaMeta();
    if (!m) return null;
    const saldo = this.loja.saldo();
    const faltam = Math.max(0, m.preco - saldo);
    const juntou = Math.min(saldo, m.preco);
    if (!faltam) return { titulo: 'Seus créditos já bastam', prazo: 'A meta está pronta para trocar.', juntou };
    const titulo = juntou / m.preco < 0.5 ? `Você já juntou ${fmt(juntou)} de ${fmt(m.preco)}` : `Faltam ${creditos(faltam)}`;
    const quando = prazo(faltam, this.loja.porSemana());
    return { titulo, prazo: `${quando.charAt(0).toUpperCase()}${quando.slice(1)}.`, juntou };
  });

  protected readonly sugestao = computed(() => this.loja.sugestoes(null, 1)[0] ?? null);

  protected prazoDe(it: ItemDaLoja): string {
    const faltam = Math.max(0, it.preco - this.loja.saldo());
    return `Faltam ${fmt(faltam)}, ${prazo(faltam, this.loja.porSemana())}.`;
  }

  protected escolherOrdem(evento: Event): void {
    this.ordem.set((evento.target as HTMLSelectElement).value as Ordem);
  }
}
