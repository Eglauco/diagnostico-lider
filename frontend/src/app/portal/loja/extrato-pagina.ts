import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone, NomeDoIcone } from '../icone';
import { creditos, diaCurto, fmt, Movimento } from './dados-da-loja';
import { LojaDoPortal } from './loja-do-portal';

type Aba = 'tudo' | 'ganhos' | 'trocas';

const MES_E_ANO = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

const ICONES: Record<string, NomeDoIcone> = {
  Certificado: 'selo',
  'Conteúdo concluído': 'aulas',
  'Avaliação aprovada': 'prova',
  Aulas: 'play',
};

/**
 * O extrato dos créditos: o disponível, o reservado em pedidos e o que entrou no mês; a lista por mês, com
 * os ganhos, os pedidos (reservados ou debitados), as devoluções e os ajustes da equipe. Sem coluna de
 * validade, porque hoje os créditos não têm data para vencer.
 */
@Component({
  selector: 'app-extrato-pagina',
  imports: [RouterLink, Icone],
  templateUrl: './extrato-pagina.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    '../jornada/pagina-de-detalhe.css',
    './loja-base.css',
    './extrato-pagina.css',
  ],
})
export class ExtratoPagina {
  protected readonly loja = inject(LojaDoPortal);
  protected readonly fmt = fmt;
  protected readonly creditos = creditos;
  protected readonly diaCurto = diaCurto;

  protected readonly aba = signal<Aba>('tudo');

  constructor() {
    void this.loja.carregar(false);
    void this.loja.carregarExtrato();
    void this.loja.carregarPedidos();
  }
  protected readonly abas: { id: Aba; nome: string }[] = [
    { id: 'tudo', nome: 'Tudo' },
    { id: 'ganhos', nome: 'Ganhos' },
    { id: 'trocas', nome: 'Pedidos' },
  ];

  /** Os movimentos da aba, agrupados por mês (o mais recente primeiro). */
  protected readonly meses = computed(() => {
    const aba = this.aba();
    const lista = this.loja
      .movimentos()
      .filter((m) =>
        aba === 'tudo'
          ? true
          : aba === 'ganhos'
            ? m.tipo === 'ganho' || m.tipo === 'boas-vindas' || (m.tipo === 'ajuste' && m.valor > 0)
            : m.tipo === 'troca' || m.tipo === 'devolucao',
      );
    const grupos: { titulo: string; total: number; lista: Movimento[] }[] = [];
    for (const m of lista) {
      const titulo = MES_E_ANO.format(m.quando);
      let g = grupos.at(-1);
      if (!g || g.titulo !== titulo) grupos.push((g = { titulo, total: 0, lista: [] }));
      g.lista.push(m);
      g.total += m.valor;
    }
    return grupos.map((g) => ({
      ...g,
      titulo: g.titulo.charAt(0).toUpperCase() + g.titulo.slice(1),
    }));
  });

  protected icone(m: Movimento): NomeDoIcone {
    if (m.tipo === 'boas-vindas') return 'presente';
    if (m.tipo === 'troca') return 'sacola';
    if (m.tipo === 'devolucao') return 'devolver';
    if (m.tipo === 'ajuste') return 'ajustes';
    return ICONES[m.titulo] ?? 'credito';
  }

  /** "+20", "−600" (com o sinal de menos de verdade). */
  protected valor(m: Movimento): string {
    return `${m.valor < 0 ? '−' : '+'}${fmt(Math.abs(m.valor))}`;
  }

  /** O selo do pedido: reservado (esperando a confirmação) ou cancelado. */
  protected selo(m: Movimento): string | null {
    if (m.tipo === 'devolucao') return 'Devolvido';
    if (m.tipo !== 'troca' || !m.pedido) return null;
    const p = this.loja.pedidos().find((x) => x.numero === m.pedido);
    if (p?.situacao === 'cancelado') return 'Cancelado';
    if (p?.situacao === 'recusado') return 'Recusado';
    if (p?.reservado && p.situacao === 'aberto') return 'Reservado';
    return null;
  }
}
