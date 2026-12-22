import type { CatalogoDaApi, Pessoa } from '@/api/tipos';

import {
  comNome,
  ehNovidade,
  emAlta,
  maisNovos,
  NOME_DA_FAIXA,
  disponivel,
  type Colecao,
  type Mentor,
  type Titulo,
} from './catalogo';

export type Variante = 'padrao' | 'top10' | 'continuar';

export interface Fileira {
  chave: string;
  nome: string;
  frase?: string;
  itens: Titulo[];
  variante: Variante;
  colecao?: Colecao;
  mentor?: Mentor;
}

const FILEIRAS_PADRAO = ['CONTINUAR', 'INDICADOS', 'TOP10', 'NOVIDADES', 'MINHA_LISTA', 'ORIGINAIS'];

const maisVistos = (a: Titulo, b: Titulo) => b.popularidade - a.popularidade;

/**
 * As fileiras do Início, na ordem do painel e com as mesmas regras do site (frontend/.../paginas/inicio-pagina.ts):
 * primeiro o que foi indicado à pessoa, depois as do painel (CONTINUAR, TOP10, COLECAO:…, TEMA:…, CATEGORIA:…,
 * MENTOR:…, FILEIRA:…) e, no fim, os que vão estrear. Fileira vazia não aparece; uma automática não se repete.
 */
export function montarFileiras(
  catalogo: CatalogoDaApi,
  pessoa: Pessoa | null,
  primeiroNome: string,
  continuar: Titulo[],
  minhaLista: Titulo[],
  concluidos: Set<string>,
): Fileira[] {
  const porId = new Map(catalogo.titulos.map((t) => [t.id, t]));
  const titulosDe = (ids: string[]) => ids.map((id) => porId.get(id)).filter((t): t is Titulo => !!t);
  const disponiveis = catalogo.titulos.filter(disponivel);
  const com = (filtro: (t: Titulo) => boolean) => disponiveis.filter(filtro).sort(maisVistos);
  const faixa = pessoa?.faixa ?? null;
  const dimensao = pessoa?.dimensaoFraca ?? null;
  const temasDaDimensao = pessoa?.dimensaoFracaCodigo
    ? (catalogo.temas ?? []).filter((t) => t.dimensao === pessoa.dimensaoFracaCodigo).map((t) => t.nome)
    : [];
  const categorias = catalogo.categorias ?? [];
  const codigos = catalogo.fileiras.length
    ? catalogo.fileiras
    : [...FILEIRAS_PADRAO, ...categorias.map((c) => `CATEGORIA:${c.id}`)];

  const fileiras: Fileira[] = [];
  const publicados = new Set(disponiveis.map((t) => t.id));
  const indicados = (pessoa?.indicados ?? []).filter((id) => publicados.has(id) && !concluidos.has(id));
  if (indicados.length)
    fileiras.push({
      chave: 'INDICADOS_A_VOCE',
      nome: 'Indicados para você',
      itens: titulosDe(indicados),
      variante: 'padrao',
    });

  for (const codigo of codigos) {
    if (codigo.startsWith('COLECAO:')) {
      const colecao = catalogo.colecoes.find((c) => c.id === codigo.slice(8));
      if (colecao)
        fileiras.push({
          chave: codigo,
          nome: colecao.nome,
          itens: titulosDe(colecao.itens),
          variante: 'padrao',
          colecao,
        });
      continue;
    }
    if (codigo.startsWith('TEMA:')) {
      const tema = codigo.slice(5);
      const doPainel = catalogo.temas?.find((t) => t.nome === tema);
      fileiras.push({
        chave: codigo,
        nome: doPainel?.nomeNaHome || tema,
        itens: com((t) => t.temas.includes(tema)),
        variante: 'padrao',
      });
      continue;
    }
    if (codigo.startsWith('CATEGORIA:')) {
      const categoria = categorias.find((c) => c.id === codigo.slice(10));
      if (categoria)
        fileiras.push({
          chave: codigo,
          nome: categoria.plural,
          itens: com((t) => t.categoria === categoria.id),
          variante: 'padrao',
        });
      continue;
    }
    if (codigo.startsWith('MENTOR:')) {
      const mentor = catalogo.mentores.find((m) => m.id === codigo.slice(7));
      if (mentor)
        fileiras.push({
          chave: codigo,
          nome: `Com ${mentor.nome}`,
          itens: com((t) => t.mentores.includes(mentor.nome)),
          variante: 'padrao',
          mentor,
        });
      continue;
    }
    if (codigo.startsWith('FILEIRA:')) {
      const p = catalogo.personalizadas?.find((f) => f.id === codigo.slice(8));
      if (p) {
        fileiras.push({
          chave: codigo,
          nome: comNome(p.nome, primeiroNome) || 'Para você',
          frase: comNome(p.frase, primeiroNome),
          itens: titulosDe(p.itens),
          variante: p.numerada ? 'top10' : 'padrao',
        });
      }
      continue;
    }
    switch (codigo) {
      case 'CONTINUAR':
        fileiras.push({
          chave: codigo,
          nome: primeiroNome ? `Continuar assistindo como ${primeiroNome}` : 'Continuar assistindo',
          itens: continuar,
          variante: 'continuar',
        });
        break;
      case 'INDICADOS':
        fileiras.push(
          faixa
            ? {
                chave: codigo,
                nome: `Indicados para quem está ${NOME_DA_FAIXA[faixa]}`,
                itens: com((t) => t.faixas.includes(faixa)),
                variante: 'padrao',
              }
            : {
                chave: codigo,
                nome: 'Para quem lidera líderes',
                itens: com((t) => t.nivel === 3 || t.temas.includes('Gestão de pessoas')),
                variante: 'padrao',
              },
        );
        if (dimensao && temasDaDimensao.length) {
          fileiras.push({
            chave: 'DIMENSAO',
            nome: `Porque o seu diagnóstico mostrou: ${dimensao}`,
            itens: com((t) => t.temas.some((tema) => temasDaDimensao.includes(tema))),
            variante: 'padrao',
          });
        }
        break;
      case 'TOP10':
        fileiras.push({ chave: codigo, nome: 'Top 10 no app hoje', itens: emAlta(disponiveis), variante: 'top10' });
        break;
      case 'NOVIDADES':
        fileiras.push({
          chave: codigo,
          nome: 'Novidades',
          itens: disponiveis.filter((t) => ehNovidade(t)).sort(maisNovos),
          variante: 'padrao',
        });
        break;
      case 'MINHA_LISTA':
        fileiras.push({ chave: codigo, nome: 'Minha lista', itens: minhaLista, variante: 'padrao' });
        break;
      case 'ORIGINAIS':
        fileiras.push({
          chave: codigo,
          nome: 'Conteúdos originais',
          itens: com((t) => !!t.original),
          variante: 'padrao',
        });
        break;
    }
  }
  fileiras.push({
    chave: 'EM_BREVE',
    nome: 'Em breve',
    itens: catalogo.titulos.filter((t) => !disponivel(t)),
    variante: 'padrao',
  });

  const vistas = new Set<string>();
  return fileiras.filter((f) => {
    const chave = f.chave.includes(':') ? f.chave : f.nome;
    if (!f.itens.length || vistas.has(chave)) return false;
    vistas.add(chave);
    return true;
  });
}

/**
 * O destaque do topo: o que o painel escolheu; sem ele, o mais visto entre os indicados para a faixa da pessoa (ou
 * entre todos). A frase do painel vale só para o destaque que o painel escolheu.
 */
export function destaqueDe(catalogo: CatalogoDaApi, pessoa: Pessoa | null): { titulo: Titulo | null; frase: string } {
  const escolhido = catalogo.destaque ? catalogo.titulos.find((t) => t.id === catalogo.destaque) : undefined;
  if (escolhido) return { titulo: escolhido, frase: catalogo.destaqueFrase };
  const disponiveis = catalogo.titulos.filter(disponivel);
  const faixa = pessoa?.faixa;
  const indicados = faixa ? disponiveis.filter((t) => t.faixas.includes(faixa)) : [];
  return { titulo: emAlta(indicados.length ? indicados : disponiveis, 1)[0] ?? null, frase: '' };
}
