import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { NomeDoIcone } from '../../portal/icone';
import { API_ADMIN } from '../admin-modelos';
import { LarguraDaFoto } from './fotos-do-item';

/*
 * Os itens da Loja no painel: os tipos da API (/api/admin/loja/itens…, LojaAdminController e LojaDtos),
 * os rótulos de cada escolha do cadastro e as chamadas. As regras e as mensagens ficam no servidor
 * (LojaDoPainel); aqui só o que ajuda a tela a avisar antes.
 */

export type EntregaDoItem = 'na-hora' | 'agendado' | 'fisico';
export type EscolhaDoItem = 'pergunta' | 'turma' | 'destinatario' | 'dedicatoria';
/** A situação no catálogo (ItemDaLoja.Situacao). "Esgotado" não é situação: é o estoque zerado ou a edição acabada. */
export type SituacaoDoItem = 'rascunho' | 'publicado' | 'em-breve' | 'arquivado';
export type LimiteDoItem = 'sempre' | 'trimestre' | 'ano' | 'aberto';
export type PeriodoDaEdicao = 'trimestre' | 'ano';

/** Um item na lista do painel. edicaoPeriodo vem como o líder lê ("por trimestre"). */
export interface ItemNaLista {
  id: number;
  slug: string;
  nome: string;
  preco: number;
  icone: string;
  entrega: EntregaDoItem;
  situacao: SituacaoDoItem;
  estoque: number | null;
  edicaoTotal: number | null;
  edicaoRestam: number | null;
  edicaoPeriodo: string | null;
  trocas: number;
  abertos: number;
  avisos: number;
  /** A primeira foto (480 px). */
  miniatura: string | null;
  /** Um encontro ao vivo, e a próxima data dele (nula: nenhuma marcada). */
  encontro: boolean;
  proximaData: string | null;
}

export interface FotoNoPainel {
  id: number;
  legenda: string;
  src: string;
  srcset: string | null;
}

/** Uma turma (início, vagas, sala). ocupadas: pedidos abertos ou concluídos. */
export interface OpcaoNoPainel {
  id: number;
  ordem: number;
  rotulo: string | null;
  detalhe: string | null;
  inicio: string | null;
  vagas: number | null;
  linkDaSala: string | null;
  ativa: boolean;
  ocupadas: number;
  /** "sábado, 20 de dezembro, às 19h". */
  descricao: string;
  /** A equipe cancelou o encontro: os créditos voltaram, e cada pessoa recebeu o motivo. */
  canceladaEm: string | null;
  motivo: string | null;
}

export interface ItemNoPainel {
  id: number;
  slug: string;
  nome: string;
  resumo: string;
  preco: number;
  icone: string;
  entrega: EntregaDoItem;
  recebe: string[];
  quando: string;
  quem: string;
  limitePeriodo: LimiteDoItem | null;
  limiteTexto: string | null;
  cancelamento: string;
  etapas: string[];
  cancelaAte: number;
  aprovacao: boolean;
  escolha: EscolhaDoItem | null;
  estoque: number | null;
  edicaoTotal: number | null;
  edicaoPeriodo: PeriodoDaEdicao | null;
  situacao: SituacaoDoItem;
  abreEm: string | null;
  novoAte: string | null;
  linkDeEntrega: string | null;
  fotos: FotoNoPainel[];
  opcoes: OpcaoNoPainel[];
  trocas: number;
  avisos: number;
  atualizadoEm: string;
  /** Quanto dura o encontro, em minutos (nulo: não é um encontro). */
  duracao: number | null;
}

/** O que o editor manda (a situação e o estoque vão à parte; o slug só vale na criação). */
export interface CadastroDoItem {
  slug?: string;
  nome: string;
  resumo: string;
  preco: number;
  icone: string;
  entrega: EntregaDoItem;
  recebe: string[];
  quando: string;
  quem: string;
  limitePeriodo: LimiteDoItem | null;
  limiteTexto: string | null;
  cancelamento: string;
  etapas: string[];
  cancelaAte: number;
  aprovacao: boolean;
  escolha: EscolhaDoItem | null;
  edicaoTotal: number | null;
  edicaoPeriodo: PeriodoDaEdicao | null;
  abreEm: string | null;
  novoAte: string | null;
  linkDeEntrega: string | null;
  duracao: number | null;
}

export interface CadastroDaOpcao {
  rotulo: string | null;
  detalhe: string | null;
  inicio: string | null;
  vagas: number | null;
  linkDaSala: string | null;
  ativa: boolean;
}

// ---------------------------------------------------------------- os rótulos

export const ENTREGAS: { valor: EntregaDoItem; rotulo: string; descricao: string }[] = [
  {
    valor: 'na-hora',
    rotulo: 'Na hora',
    descricao: 'Digital: abre assim que o pedido é feito. Precisa do link de entrega.',
  },
  {
    valor: 'agendado',
    rotulo: 'Com data',
    descricao: 'A equipe entrega numa data: live, encontro, sessão, carta.',
  },
  {
    valor: 'fisico',
    rotulo: 'Pelo correio',
    descricao: 'Vai para o endereço do líder. Sempre passa pela equipe.',
  },
];
export const ENTREGA = Object.fromEntries(ENTREGAS.map((e) => [e.valor, e])) as Record<
  EntregaDoItem,
  (typeof ENTREGAS)[number]
>;

/** "Entrega na hora", "Entrega com data", "Entrega pelo correio": a linha de cima do item no painel. */
export function entregaPorExtenso(entrega: EntregaDoItem): string {
  const rotulo = ENTREGA[entrega]?.rotulo;
  return rotulo ? `Entrega ${rotulo.toLocaleLowerCase('pt-BR')}` : '';
}

export const ESCOLHAS: { valor: EscolhaDoItem | null; rotulo: string; descricao: string }[] = [
  { valor: null, rotulo: 'Nada', descricao: 'O líder só confirma o pedido.' },
  {
    valor: 'turma',
    rotulo: 'Uma data (encontro ao vivo)',
    descricao: 'Escolhe entre as datas marcadas, com vagas e o link da sala.',
  },
  {
    valor: 'pergunta',
    rotulo: 'Uma pergunta',
    descricao: 'Escreve a pergunta para o mentor (pode ir sem o nome).',
  },
  {
    valor: 'destinatario',
    rotulo: 'Quem recebe uma cópia',
    descricao: 'Indica o e-mail de mais uma pessoa, como o gestor ou o RH.',
  },
  {
    valor: 'dedicatoria',
    rotulo: 'Uma dedicatória',
    descricao: 'Diz o nome da dedicatória (ou pede só o autógrafo).',
  },
];

export const LIMITES: { valor: LimiteDoItem | null; rotulo: string; texto: string }[] = [
  { valor: null, rotulo: 'Sem limite', texto: '' },
  { valor: 'sempre', rotulo: 'Uma vez por pessoa', texto: '1 por pessoa' },
  { valor: 'trimestre', rotulo: 'Uma por trimestre', texto: '1 por trimestre' },
  { valor: 'ano', rotulo: 'Uma por ano', texto: '1 por ano' },
  { valor: 'aberto', rotulo: 'Uma de cada vez (até o pedido terminar)', texto: '1 por vez' },
];

/** O rótulo da situação: sempre com o símbolo e o texto (nunca só a cor). Contraste AA nos dois tons. */
export const SITUACOES: Record<
  SituacaoDoItem,
  {
    rotulo: string;
    plural: string;
    fundo: string;
    texto: string;
    simbolo: 'cheio' | 'meio' | 'vazio' | 'riscado';
  }
> = {
  publicado: {
    rotulo: 'Publicado',
    plural: 'Publicados',
    fundo: '#E2F2EA',
    texto: '#17714A',
    simbolo: 'cheio',
  },
  'em-breve': {
    rotulo: 'Em breve',
    plural: 'Em breve',
    fundo: '#FBF0DC',
    texto: '#855300',
    simbolo: 'meio',
  },
  rascunho: {
    rotulo: 'Rascunho',
    plural: 'Rascunhos',
    fundo: '#FFFFFF',
    texto: '#4A635C',
    simbolo: 'vazio',
  },
  arquivado: {
    rotulo: 'Arquivado',
    plural: 'Arquivados',
    fundo: '#E9EEEC',
    texto: '#3F5550',
    simbolo: 'riscado',
  },
};

/**
 * Os ícones que o servidor aceita (LojaDoPainel.ICONES) e que o portal sabe desenhar. O servidor também
 * aceita "estrela", que o portal não tem: fica de fora até existir o desenho.
 */
export const ICONES_DA_LOJA: { nome: NomeDoIcone; rotulo: string }[] = [
  { nome: 'coracao', rotulo: 'Coração' },
  { nome: 'microfone', rotulo: 'Microfone' },
  { nome: 'relogio', rotulo: 'Relógio' },
  { nome: 'aulas', rotulo: 'Aulas' },
  { nome: 'arquivo', rotulo: 'Arquivo' },
  { nome: 'envelope', rotulo: 'Envelope' },
  { nome: 'caderno', rotulo: 'Caderno' },
  { nome: 'livro', rotulo: 'Livro' },
  { nome: 'pessoas', rotulo: 'Pessoas' },
  { nome: 'conversa', rotulo: 'Conversa' },
  { nome: 'curva', rotulo: 'Curva' },
  { nome: 'pessoa', rotulo: 'Pessoa' },
  { nome: 'presente', rotulo: 'Presente' },
  { nome: 'credito', rotulo: 'Crédito' },
  { nome: 'trofeu', rotulo: 'Troféu' },
];

/** Um ícone que o portal desenha (o de presente, se o cadastro tiver um que ele não conhece). */
export function iconeDoItem(nome: string): NomeDoIcone {
  return ICONES_DA_LOJA.find((i) => i.nome === nome)?.nome ?? 'presente';
}

/** Os textos que o item novo traz para a equipe trocar: enquanto estiverem lá, o item não deve ir ao ar. */
export const RESUMO_A_ESCREVER = 'Escreva aqui o resumo do cartão.';
export const RECEBE_A_ESCREVER = 'Escreva aqui o que a pessoa recebe.';

/** O começo de cada jeito de entregar, a partir do catálogo inicial: a equipe ajusta no editor. */
const PADRAO_DA_ENTREGA: Record<
  EntregaDoItem,
  Pick<
    CadastroDoItem,
    'quando' | 'quem' | 'etapas' | 'cancelaAte' | 'cancelamento' | 'aprovacao' | 'escolha'
  >
> = {
  'na-hora': {
    quando: 'Na hora: abre assim que você faz o pedido',
    quem: 'A plataforma',
    etapas: ['Pedido feito', 'Liberado'],
    cancelaAte: -1,
    cancelamento: 'Itens que abrem na hora não têm cancelamento.',
    aprovacao: false,
    escolha: null,
  },
  agendado: {
    quando: 'Na data marcada',
    quem: 'A equipe da plataforma',
    etapas: ['Pedido feito', 'Confirmado', 'Realizado'],
    cancelaAte: 0,
    cancelamento: 'Dá para cancelar até a equipe confirmar.',
    aprovacao: false,
    escolha: null,
  },
  fisico: {
    quando: 'Em até 10 dias úteis',
    quem: 'Um fornecedor parceiro, no seu endereço',
    etapas: ['Pedido feito', 'Em separação', 'A caminho', 'Entregue'],
    cancelaAte: 0,
    cancelamento: 'Dá para cancelar até o pedido entrar em separação.',
    aprovacao: true,
    escolha: null,
  },
};

/** Um encontro ao vivo dura de 15 minutos a 8 horas (LojaDoPainel.cadastro). */
export const DURACAO_DO_ENCONTRO = { menor: 15, maior: 480, padrao: 60 };

/**
 * O começo de um encontro ao vivo: os mesmos textos dos nove primeiros temas (V66). A equipe só escreve o resumo e o que
 * a pessoa recebe, e marca as datas.
 */
const PADRAO_DO_ENCONTRO: Partial<CadastroDoItem> = {
  icone: 'conversa',
  quando: 'Na data que você escolher, ao vivo e on-line',
  quem: 'Alê Prates, ao vivo',
  etapas: ['Vaga reservada', 'Encontro realizado'],
  cancelamento: 'Dá para cancelar até 2 dias antes do encontro, e os créditos voltam na hora.',
  escolha: 'turma',
  limitePeriodo: 'aberto',
  limiteTexto: '1 vaga por vez',
  duracao: DURACAO_DO_ENCONTRO.padrao,
};

/** O que a equipe escolhe ao criar um item: o jeito de entregar ou, já pronto, um encontro ao vivo. */
export type TipoDoItemNovo = EntregaDoItem | 'encontro';

export const TIPOS_DO_ITEM_NOVO: { valor: TipoDoItemNovo; rotulo: string; descricao: string }[] = [
  {
    valor: 'encontro',
    rotulo: 'Encontro ao vivo',
    descricao: 'Pelo Zoom, com datas e vagas. O líder escolhe a data no pedido.',
  },
  ENTREGAS[0],
  { ...ENTREGAS[1], descricao: 'A equipe entrega numa data: uma carta, uma resposta.' },
  ENTREGAS[2],
];

/** Os textos de partida de uma entrega (quando, quem, etapas, cancelamento), para o editor oferecer ao trocar. */
export function padraoDaEntrega(
  entrega: EntregaDoItem,
): Pick<CadastroDoItem, 'quando' | 'quem' | 'etapas' | 'cancelaAte' | 'cancelamento'> {
  const p = PADRAO_DA_ENTREGA[entrega];
  return {
    quando: p.quando,
    quem: p.quem,
    etapas: [...p.etapas],
    cancelaAte: p.cancelaAte,
    cancelamento: p.cancelamento,
  };
}

/** O item novo, como nasce: um rascunho com os textos de partida do tipo escolhido e o ícone de presente. */
export function itemNovo(dados: {
  nome: string;
  slug: string;
  tipo: TipoDoItemNovo;
  preco: number;
}): CadastroDoItem {
  const entrega: EntregaDoItem = dados.tipo === 'encontro' ? 'agendado' : dados.tipo;
  const padrao = PADRAO_DA_ENTREGA[entrega];
  return {
    ...padrao,
    etapas: [...padrao.etapas],
    slug: dados.slug,
    nome: dados.nome,
    resumo: RESUMO_A_ESCREVER,
    preco: dados.preco,
    icone: 'presente',
    entrega,
    recebe: [RECEBE_A_ESCREVER],
    limitePeriodo: null,
    limiteTexto: null,
    edicaoTotal: null,
    edicaoPeriodo: null,
    abreEm: null,
    novoAte: null,
    linkDeEntrega: null,
    duracao: null,
    ...(dados.tipo === 'encontro' ? PADRAO_DO_ENCONTRO : {}),
  };
}

/** O endereço do item a partir do nome: "Livro do mentor" → "livro-do-mentor". */
export function slugDe(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

/** Para buscar sem acento e sem maiúsculas. */
export function semAcento(texto: string): string {
  return texto.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '');
}

/** Os números que a equipe digita ("1.500", "1500 créditos") viram inteiros; vazio ou sem dígitos, null. */
export function inteiroDe(texto: string): number | null {
  const digitos = texto.replace(/\D/g, '');
  return digitos ? Number(digitos) : null;
}

// ---------------------------------------------------------------- as datas (em Brasília)

const FUSO = 'America/Sao_Paulo';
const PARTES = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function partes(instante: number): Record<string, string> {
  return Object.fromEntries(PARTES.formatToParts(new Date(instante)).map((p) => [p.type, p.value]));
}

/** Quanto o relógio de Brasília está à frente (negativo: atrás) do UTC neste instante, em ms. */
function deslocamento(instante: number): number {
  const p = partes(instante);
  const comoUtc = Date.UTC(+p['year'], +p['month'] - 1, +p['day'], +p['hour'], +p['minute']);
  return comoUtc - Math.floor(instante / 60_000) * 60_000;
}

/** O instante (ISO) para o campo datetime-local, na hora de Brasília: "2026-12-20T19:00". */
export function paraCampoDeDataEHora(iso: string | null): string {
  if (!iso) return '';
  const p = partes(new Date(iso).getTime());
  return `${p['year']}-${p['month']}-${p['day']}T${p['hour']}:${p['minute']}`;
}

/** O que a equipe escolheu no campo datetime-local (hora de Brasília) como instante ISO. */
export function deCampoDeDataEHora(local: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m) return null;
  const comoUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  // Duas passadas: a primeira acha o deslocamento perto da hora; a segunda confirma no instante certo.
  let instante = comoUtc - deslocamento(comoUtc);
  instante = comoUtc - deslocamento(instante);
  return new Date(instante).toISOString();
}

/** Hoje em Brasília, "2026-12-12" (o mínimo dos campos de data). */
export function hojeEmBrasilia(): string {
  return paraCampoDeDataEHora(new Date().toISOString()).slice(0, 10);
}

const DIA_POR_EXTENSO = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "15 de janeiro de 2027" para uma data "2027-01-15". */
export function diaPorExtenso(data: string | null): string {
  if (!data) return '';
  return DIA_POR_EXTENSO.format(new Date(`${data}T12:00:00Z`));
}

// ---------------------------------------------------------------- as chamadas

export const API_ITENS = `${API_ADMIN}/loja/itens`;

@Service()
export class ItensApi {
  private readonly http = inject(HttpClient);

  lista(): Promise<ItemNaLista[]> {
    return firstValueFrom(this.http.get<ItemNaLista[]>(API_ITENS));
  }

  item(id: number): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.get<ItemNoPainel>(`${API_ITENS}/${id}`));
  }

  criar(cadastro: CadastroDoItem): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.post<ItemNoPainel>(API_ITENS, cadastro));
  }

  salvar(id: number, cadastro: CadastroDoItem): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.put<ItemNoPainel>(`${API_ITENS}/${id}`, cadastro));
  }

  mudarSituacao(id: number, situacao: SituacaoDoItem): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.put<ItemNoPainel>(`${API_ITENS}/${id}/situacao`, { situacao }));
  }

  /** null: sem controle de estoque. */
  mudarEstoque(id: number, estoque: number | null): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.put<ItemNoPainel>(`${API_ITENS}/${id}/estoque`, { estoque }));
  }

  enviarFoto(
    id: number,
    tamanhos: Record<LarguraDaFoto, Blob>,
    legenda: string,
  ): Promise<ItemNoPainel> {
    const corpo = new FormData();
    for (const [largura, blob] of Object.entries(tamanhos))
      corpo.append(`tamanho${largura}`, blob, `foto-${largura}.jpg`);
    corpo.append('legenda', legenda);
    return firstValueFrom(this.http.post<ItemNoPainel>(`${API_ITENS}/${id}/fotos`, corpo));
  }

  mudarLegenda(id: number, foto: number, legenda: string): Promise<ItemNoPainel> {
    return firstValueFrom(
      this.http.put<ItemNoPainel>(`${API_ITENS}/${id}/fotos/${foto}`, { legenda }),
    );
  }

  ordenarFotos(id: number, ids: number[]): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.put<ItemNoPainel>(`${API_ITENS}/${id}/fotos`, { ids }));
  }

  removerFoto(id: number, foto: number): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.delete<ItemNoPainel>(`${API_ITENS}/${id}/fotos/${foto}`));
  }

  criarOpcao(id: number, opcao: CadastroDaOpcao): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.post<ItemNoPainel>(`${API_ITENS}/${id}/opcoes`, opcao));
  }

  salvarOpcao(id: number, opcao: number, dados: CadastroDaOpcao): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.put<ItemNoPainel>(`${API_ITENS}/${id}/opcoes/${opcao}`, dados));
  }

  /** Sem ninguém com vaga: a opção sai ou, se já teve pedidos, fica inativa. Com gente inscrita, só cancelando. */
  removerOpcao(id: number, opcao: number): Promise<ItemNoPainel> {
    return firstValueFrom(this.http.delete<ItemNoPainel>(`${API_ITENS}/${id}/opcoes/${opcao}`));
  }
}
