import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { normalizar } from '../catalogo';
import { Icone } from '../icone';
import { ABRIR_ESCREVER_DE_FORA } from './abrir-escrever';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { SeloDoMentor } from './selo-do-mentor';
import { BuscaNaComunidade, ConversaAchada, MINIMO, TipoDeResultado } from './busca-na-comunidade';
import { CapaDoConteudo } from './capa-do-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { contar, quando } from './dados-da-comunidade';
import { MolduraDaComunidade } from './moldura-da-comunidade';
import { ParaOPerfil } from './para-o-perfil';
import { TextoMarcado } from './texto-marcado';

/** No "Tudo", quantos de cada tipo antes do "Ver todos". */
const NO_TUDO: Record<TipoDeResultado, number> = { lideres: 3, conteudos: 3, conversas: 4 };
/** Quantos líderes e quantas conversas o servidor manda de cada vez (num filtro, a lista inteira até aqui). */
const DO_SERVIDOR = 50;

const TIPOS: { id: TipoDeResultado; nome: string; um: string; varios: string }[] = [
  { id: 'lideres', nome: 'Líderes', um: 'líder', varios: 'líderes' },
  { id: 'conteudos', nome: 'Conteúdos', um: 'conteúdo', varios: 'conteúdos' },
  { id: 'conversas', nome: 'Conversas', um: 'conversa', varios: 'conversas' },
];

/**
 * Os resultados da busca na Comunidade (/portal-lider/comunidade/busca?q=&tipo=): líderes, conteúdos e
 * conversas, com os filtros Tudo · Líderes · Conteúdos · Conversas (o filtro fica na URL, e o voltar volta a ele). No
 * "Tudo", os primeiros de cada tipo e o "Ver todos"; em cada filtro, a lista (até 50 do servidor). Líderes e conversas
 * vêm do servidor (GET /busca); conteúdos, do catálogo. Ao lado, o "Não achou?" (perguntar no mural) e a busca no portal
 * (para achar um conteúdo para assistir).
 */
@Component({
  selector: 'app-resultados-da-busca',
  imports: [
    RouterLink,
    Icone,
    AvatarDaComunidade,
    SeloDoMentor,
    CapaDoConteudo,
    MolduraDaComunidade,
    ParaOPerfil,
    TextoMarcado,
  ],
  templateUrl: './resultados-da-busca.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    './comunidade-base.css',
    './estados-da-comunidade.css',
    './resultados-da-busca.css',
  ],
})
export class ResultadosDaBusca {
  /** O que foi buscado (?q=). */
  readonly q = input<string | undefined>();
  /** O filtro (?tipo=lideres|conteudos|conversas); sem ele, Tudo. */
  readonly tipoNaUrl = input<string | undefined>(undefined, { alias: 'tipo' });

  protected readonly busca = inject(BuscaNaComunidade);
  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly fmt = numero;
  protected readonly quando = quando;
  protected readonly contar = contar;
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly abrirEscrever = ABRIR_ESCREVER_DE_FORA;
  protected readonly tipos = TIPOS;
  protected readonly noTudo = NO_TUDO;

  protected readonly termo = computed(() => (this.q() ?? '').trim().replace(/\s+/g, ' '));
  protected readonly curto = computed(() => normalizar(this.termo()).length < MINIMO);
  protected readonly tipo = computed<TipoDeResultado | null>(
    () => TIPOS.find((t) => t.id === this.tipoNaUrl())?.id ?? null,
  );
  private readonly viva = this.busca.criarBusca(this.termo, DO_SERVIDOR);
  protected readonly resultados = this.viva.resultados;
  /** Buscando, sem nada na tela ainda (com resultados de antes, eles ficam até os novos chegarem). */
  protected readonly buscando = computed(() => this.viva.carregando() && !this.resultados().total);
  protected readonly falha = this.viva.erro;
  protected readonly meus = computed(
    () => new Set(this.estado.meusConteudos().map((c) => c.titulo.id)),
  );

  /** Os tipos que acharam algo, sempre na mesma ordem: líderes, conteúdos, conversas. */
  protected readonly secoes = computed(() => {
    const r = this.resultados();
    return TIPOS.filter((t) => r.totais[t.id]);
  });

  /** "3 líderes, 2 conteúdos e 4 conversas". */
  protected readonly resumo = computed(() => {
    const r = this.resultados();
    const partes = TIPOS.filter((t) => r.totais[t.id]).map((t) =>
      contar(r.totais[t.id], t.um, t.varios),
    );
    return partes.length > 1
      ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}`
      : (partes[0] ?? '');
  });

  /** O que o leitor de tela ouve quando o filtro ou a busca mudam. */
  protected readonly anuncio = computed(() => {
    if (this.curto()) return '';
    if (this.buscando()) return 'Buscando…';
    const r = this.resultados();
    const t = this.tipo();
    if (!r.total) return `Nada encontrado para ${this.termo()}.`;
    if (!t) return `${contar(r.total, 'resultado', 'resultados')}: ${this.resumo()}.`;
    const info = TIPOS.find((x) => x.id === t)!;
    return `${contar(r.totais[t], info.um, info.varios)}.`;
  });

  constructor() {
    // O campo mostra o que foi buscado, e a busca vai para as recentes (também quando você chega por um link).
    effect(() => {
      const termo = this.termo();
      untracked(() => {
        this.busca.termo.set(termo);
        this.busca.registrarBusca(termo);
      });
    });
  }

  protected link(c: ConversaAchada): string[] {
    return ['/portal-lider/comunidade/conversa', c.post.id];
  }

  /** "3 conversas · 12 líderes fazendo", de cada conteúdo achado (vazio enquanto os números chegam). */
  protected numerosDaRoda(id: string): string {
    const info = this.estado.infoDe(id);
    if (!info) return '';
    const conversas = info.conversas
      ? contar(info.conversas, 'conversa', 'conversas')
      : 'Nenhuma conversa ainda';
    return info.lideres !== null
      ? `${conversas} · ${contar(info.lideres, 'líder fazendo', 'líderes fazendo')}`
      : conversas;
  }
}
