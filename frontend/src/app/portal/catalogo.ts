/**
 * O catálogo do Portal do Líder: os tipos, no formato que /api/portal/catalogo entrega, e as contas
 * feitas sobre uma lista de títulos (Top 10, semelhantes, busca, duração). Os títulos de verdade
 * vêm do painel (CatalogoDoPortal, em catalogo-do-portal.ts); os de exemplo, que desenham o painel
 * do RH, estão em catalogo-exemplo.ts.
 */

/** As faixas do diagnóstico, as mesmas da curva da carreira. */
export type Faixa = 'TRAVADA' | 'PLATO' | 'ASCENSAO';
export type Selo = 'Novidade' | 'Novo módulo' | 'Em breve';
export type Nivel = 1 | 2 | 3;

/**
 * Um vídeo: no Vimeo (o id e, nos não listados, o hash do link) ou de exemplo (o caminho no Pexels,
 * só nos trailers que vieram do catálogo de exemplo e ainda não foram trocados).
 */
export interface Video {
  vimeo?: string | null;
  hash?: string | null;
  exemplo?: string | null;
}

/** Um material de apoio da aula (PDF, Word, Excel ou PowerPoint). */
export interface Material {
  nome: string;
  tipo: string;
  bytes: number;
  url: string;
}

/** Uma alternativa, sem dizer se é a correta: quem corrige é o servidor. */
export interface Alternativa {
  id: string;
  texto: string;
}

/** Uma pergunta da avaliação do módulo. O líder vê só a nota final, nunca as respostas certas. */
export interface Pergunta {
  id: string;
  enunciado: string;
  alternativas: Alternativa[];
}

export interface Aula {
  id: string;
  numero: number;
  nome: string;
  resumo: string;
  minutos: number;
  segundos?: number;
  video?: Video | null;
  /** A miniatura do vídeo no Vimeo. */
  miniatura?: string | null;
  materiais?: Material[];
}

export interface Modulo {
  numero: number;
  nome: string;
  aulas: Aula[];
  /** A avaliação do módulo (vazia: o módulo não tem). */
  perguntas?: Pergunta[];
}

/**
 * Uma categoria dos conteúdos, do cadastro do painel (aba Categorias), na ordem de lá: id é o fim do
 * endereço da página (/portal-lider/trilhas); nome, o de um conteúdo ("Trilha", na capa e nos
 * detalhes); plural, o do menu, da página e da fileira ("Trilhas"); pontos, o que vale concluir um
 * conteúdo dela; noMenu, se entra no menu (fora dele, a página continua no ar).
 */
export interface Categoria {
  id: string;
  nome: string;
  plural: string;
  descricao: string;
  pontos: number;
  noMenu: boolean;
}

export interface Titulo {
  id: string;
  /** A categoria: o id dela ("trilhas", o fim do endereço da página). */
  categoria: string;
  nome: string;
  resumo: string;
  /** A capa: "arquivo:…" (enviada no painel; os endereços vêm com o catálogo) ou o id de uma foto do Unsplash (photo-…). */
  foto: string;
  /** O trailer. */
  video: Video | null;
  ano: number;
  nivel: Nivel;
  temas: string[];
  clima: string[];
  mentores: string[];
  /** As faixas do diagnóstico para quem o título foi pensado. */
  faixas: Faixa[];
  /** De 0 a 100: ordena o Top 10. */
  popularidade: number;
  /** A duração do conteúdo inteiro, em minutos (nula enquanto não há vídeo). */
  minutos?: number | null;
  modulos?: Modulo[];
  selo?: Selo | null;
  original?: boolean;
  /** Os selos do canto do destaque. */
  premios?: string[];
  /** Para os que ainda vão estrear ("15 de dezembro"). */
  estreia?: string | null;
  /** O desafio prático, para fazer com o time. */
  missao?: string | null;
  /** Quando entrou no portal (ISO 8601). */
  publicadoEm?: string | null;
}

/** Uma coleção em destaque: a faixa com fundo próprio, nome desenhado, descrição e os títulos. */
export interface Colecao {
  id: string;
  nome: string;
  /** O nome desenhado em duas linhas: a de cima leve, a de baixo grande. */
  nomeDeCima: string;
  nomeDeBaixo: string;
  descricao: string;
  itens: string[];
  /** A imagem de fundo da faixa, enviada no painel ("arquivo:…"). Sem ela, o fundo desenhado da marca. */
  fundo?: string | null;
}

/** Uma fileira montada no painel com os conteúdos escolhidos, na ordem de lá. */
export interface FileiraPersonalizada {
  id: string;
  /** Pode ter {nome}: o portal troca pelo primeiro nome de quem vê. */
  nome: string;
  frase: string;
  /** O número grande ao lado do cartaz, como no Top 10 (até 10). */
  numerada: boolean;
  itens: string[];
}

/** O marcador que o painel põe no nome de uma fileira no lugar do primeiro nome de quem vê. */
export const MARCADOR_DO_NOME = '{nome}';

const primeiraMaiuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1);

/**
 * O texto do painel com o primeiro nome de quem vê no lugar de {nome} ("{nome}, comece por aqui" vira
 * "Ana, comece por aqui"). Sem nome, o marcador entre vírgulas sai com a vírgula ("Comece por aqui",
 * "Para você") e, no meio da frase, vira "você" ("Escolhidos para você").
 */
export function comNome(modelo: string, primeiroNome: string): string {
  if (!modelo.includes(MARCADOR_DO_NOME)) return modelo;
  const nome = primeiroNome.trim();
  if (nome) return primeiraMaiuscula(modelo.replaceAll(MARCADOR_DO_NOME, primeiraMaiuscula(nome)));
  const sem = modelo
    .replace(/^\s*\{nome\}\s*,\s*/, '')
    .replace(/\s*,\s*\{nome\}(?=\s*[,.!?;:]|\s*$)/g, '')
    .replaceAll(MARCADOR_DO_NOME, 'você')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return primeiraMaiuscula(sem);
}

/**
 * Quem ensina: a foto ("arquivo:…") e a mini bio aparecem nos detalhes do título; o resto, na página
 * do mentor (Mentores). Os títulos citam o mentor pelo nome; o id liga a fileira dele na home
 * (MENTOR:{id}) e a página dele (/portal-lider/mentores/{id}-{nome}).
 */
export interface Mentor {
  id: string;
  nome: string;
  miniBio: string;
  /** A linha curta do cartão e de baixo do nome ("Liderança de alta performance"). */
  especialidade?: string;
  /** O "Sobre" da página do mentor (vazio: a mini bio); os parágrafos vêm separados por linha em branco. */
  bio?: string;
  /** A frase em destaque na capa, sem aspas (o portal põe). */
  frase?: string;
  /** Os links, completos (https://…) ou vazios. */
  linkedin?: string;
  instagram?: string;
  site?: string;
  foto: string | null;
  /** A capa larga da página do mentor ("arquivo:…"); sem ela, a página monta uma com a foto. */
  capa?: string | null;
}

/** "Alê Prates" → "ale-prates": o fim do endereço da página do mentor (só para ler; quem vale é o id). */
export function slugDoNome(nome: string): string {
  return normalizar(nome)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** O endereço da página do mentor: ['/portal-lider/mentores', '3-ale-prates']. */
export function rotaDoMentor(m: Pick<Mentor, 'id' | 'nome'>): string[] {
  const slug = slugDoNome(m.nome);
  return ['/portal-lider/mentores', slug ? `${m.id}-${slug}` : m.id];
}

/** O id no começo do endereço da página do mentor ("3-ale-prates" → "3"). */
export function idDaRotaDoMentor(parte: string | null | undefined): string | null {
  return parte?.match(/^\d{1,18}(?=-|$)/)?.[0] ?? null;
}

/** "Alê Prates" → "Alê". */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? '';

/** As iniciais no lugar da foto: a primeira e a última palavra do nome ("Alê Prates" → "AP"). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '';
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (partes[0][0] + ultima).toLocaleUpperCase('pt-BR');
}

/**
 * O botão grande de um mentor (na página dele e no carrossel da tela Mentores): continuar um conteúdo
 * dele que a pessoa começou; senão, assistir o mais visto. Nulo quando nenhum conteúdo dele estreou.
 */
export function principalDoMentor(conteudos: Titulo[], continuar: Titulo[]): { titulo: Titulo; continuar: boolean } | null {
  const disponiveis = conteudos.filter(disponivel);
  const ids = new Set(disponiveis.map((t) => t.id));
  const comecado = continuar.find((t) => ids.has(t.id));
  if (comecado) return { titulo: comecado, continuar: true };
  return disponiveis[0] ? { titulo: disponiveis[0], continuar: false } : null;
}

/**
 * Um tema criado no painel (aba Temas): nomeNaHome é o título da fileira dele na home (vazio: o
 * nome); dimensao, o código da dimensão do diagnóstico que ele trabalha (DIRECAO…), ou nulo. A
 * fileira "Porque o seu diagnóstico mostrou" junta os temas da dimensão em que a pessoa foi pior.
 */
export interface TemaDoPortal {
  nome: string;
  nomeNaHome: string;
  dimensao: string | null;
}

export const NOME_DA_FAIXA: Record<Faixa, string> = {
  TRAVADA: 'com a carreira travada',
  PLATO: 'no platô',
  ASCENSAO: 'em ascensão',
};

export const NIVEIS: Record<Nivel, string> = {
  1: 'para quem lidera há pouco tempo ou quer rever o básico',
  2: 'para quem já lidera um time e quer subir de nível',
  3: 'para quem lidera líderes',
};

/** Até quantos dias depois de entrar no portal um título ainda é novidade. */
const DIAS_DE_NOVIDADE = 45;

/** O endereço de um vídeo de exemplo (Pexels). */
export const urlDoVideo = (caminho: string) => `https://videos.pexels.com/video-files/${caminho}`;

export const aulasDe = (t: Titulo): Aula[] => t.modulos?.flatMap((m) => m.aulas) ?? [];

/**
 * Um vídeo só (uma aula, ou nenhuma ainda): o portal toca direto e mostra a duração, sem a lista de
 * aulas nem o "M1:A1". Vale para qualquer categoria: quem decide é o tamanho do conteúdo.
 */
export const umVideoSo = (t: Titulo) => aulasDe(t).length <= 1;

export const disponivel = (t: Titulo) => t.selo !== 'Em breve';

/** Os temas de uma lista, em ordem alfabética. */
export const temasDe = (lista: Titulo[]) =>
  [...new Set(lista.flatMap((t) => t.temas))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

/** Os mais assistidos (sem os que ainda vão estrear). */
export function emAlta(lista: Titulo[], quantos = 10): Titulo[] {
  return lista
    .filter(disponivel)
    .sort((a, b) => b.popularidade - a.popularidade)
    .slice(0, quantos);
}

/** Há quantos dias o título entrou no portal (nulo nos que ainda não estrearam). */
export function diasNoPortal(t: Titulo, agora = Date.now()): number | null {
  if (!t.publicadoEm) return null;
  const quando = Date.parse(t.publicadoEm);
  return Number.isNaN(quando) ? null : Math.max(0, Math.floor((agora - quando) / 86_400_000));
}

/** Novidade: tem o selo (Novidade ou Novo módulo) ou entrou no portal há pouco. */
export function ehNovidade(t: Titulo, agora = Date.now()): boolean {
  if (!disponivel(t)) return false;
  const dias = diasNoPortal(t, agora);
  return !!t.selo || (dias !== null && dias <= DIAS_DE_NOVIDADE);
}

/** Os mais novos primeiro (pela data de entrada no portal; sem ela, pelo ano). */
export const maisNovos = (a: Titulo, b: Titulo) =>
  (b.publicadoEm ?? '').localeCompare(a.publicadoEm ?? '') || b.ano - a.ano || b.popularidade - a.popularidade;

export function minutosTotais(t: Titulo): number {
  return t.minutos ?? aulasDe(t).reduce((soma, a) => soma + a.minutos, 0);
}

export function formatarMinutos(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return horas ? `${horas}h ${resto}min` : `${resto}min`;
}

/** "3 módulos", "6 aulas" ou, no conteúdo de um vídeo só, "52min": como aparece na capa e nos detalhes. */
export function duracao(t: Titulo): string {
  if (umVideoSo(t)) {
    const minutos = minutosTotais(t);
    return minutos ? formatarMinutos(minutos) : 'Em breve';
  }
  const modulosDoTitulo = t.modulos?.length ?? 0;
  return modulosDoTitulo > 1 ? `${modulosDoTitulo} módulos` : `${aulasDe(t).length} aulas`;
}

/** O nome de um conteúdo da categoria do título ("Trilha"); sem a categoria na lista, "Conteúdo". */
export function nomeDaCategoria(t: Titulo, categorias: readonly Categoria[]): string {
  return categorias.find((c) => c.id === t.categoria)?.nome ?? 'Conteúdo';
}

/** "Trilhas" no meio da frase: "trilhas". Uma sigla ("MBA") fica como está. */
export function noMeioDaFrase(texto: string): string {
  return /^\p{Lu}{2}/u.test(texto) ? texto : texto.charAt(0).toLocaleLowerCase('pt-BR') + texto.slice(1);
}

/** Pensado para a faixa da pessoa (quem não fez o diagnóstico, como o gestor, não tem faixa). */
export const indicadoPara = (t: Titulo, faixa: Faixa | null | undefined) => !!faixa && t.faixas.includes(faixa);

/** O módulo de uma aula. */
export const moduloDa = (t: Titulo, aula: Aula): Modulo | null => t.modulos?.find((m) => m.aulas.includes(aula)) ?? null;

/** "M1:A3" nos conteúdos com mais de uma aula (o de um vídeo só não mostra rótulo). */
export function rotuloDaAula(t: Titulo, aula: Aula): string {
  return umVideoSo(t) ? '' : `M${moduloDa(t, aula)?.numero ?? 1}:A${aula.numero}`;
}

/**
 * A capa de cada aula: a miniatura do vídeo no Vimeo; sem ela, a foto do título (as do Unsplash com
 * outro enquadramento a cada aula).
 */
export function fotoDaAula(t: Titulo, aula: Aula): string {
  if (aula.miniatura) return aula.miniatura;
  if (!t.foto.startsWith('photo-')) return `${t.foto}?ar=16:9`;
  const n = aulasDe(t).findIndex((a) => a.id === aula.id);
  const x = (0.25 + (n % 4) * 0.17).toFixed(2);
  const zoom = (1.15 + (n % 3) * 0.25).toFixed(2);
  return `${t.foto}?ar=16:9&crop=focalpoint&fp-x=${x}&fp-y=0.45&fp-z=${zoom}`;
}

/** Títulos parecidos: os que dividem mais temas, depois os mais vistos. */
export function semelhantes(t: Titulo, lista: Titulo[], quantos = 9): Titulo[] {
  return lista
    .filter((outro) => outro.id !== t.id)
    .map((outro) => ({ outro, comuns: outro.temas.filter((tema) => t.temas.includes(tema)).length }))
    .sort((a, b) => b.comuns - a.comuns || b.outro.popularidade - a.outro.popularidade)
    .slice(0, quantos)
    .map(({ outro }) => outro);
}

/** Tira acentos e caixa, para a busca achar "lideranca" e "Liderança". */
export const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

export function buscar(termo: string, lista: Titulo[]): Titulo[] {
  const partes = normalizar(termo).split(/\s+/).filter(Boolean);
  if (!partes.length) return [];
  return lista
    .filter((t) => {
      const texto = normalizar(
        [t.nome, t.resumo, ...t.temas, ...t.clima, ...t.mentores, ...aulasDe(t).map((a) => a.nome)].join(' '),
      );
      return partes.every((p) => texto.includes(p));
    })
    .sort((a, b) => b.popularidade - a.popularidade);
}

/** O formato de um material pelo tipo do arquivo: "PDF", "Word", "Excel" ou "PowerPoint". */
export function formatoDo(material: Material): string {
  if (material.tipo.includes('pdf')) return 'PDF';
  if (material.tipo.includes('sheet')) return 'Excel';
  if (material.tipo.includes('presentation')) return 'PowerPoint';
  return 'Word';
}

/** "2,4 MB" ou "380 KB". */
export function tamanhoDoArquivo(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}
