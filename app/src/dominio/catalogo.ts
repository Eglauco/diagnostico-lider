/**
 * O catálogo, como o site: os tipos no formato de /api/portal/catalogo e as contas sobre a lista de títulos (Top 10,
 * semelhantes, busca, duração). CÓPIA de frontend/src/app/portal/catalogo.ts: mude os dois juntos, para o app e o
 * site mostrarem o mesmo (a mesma busca, o mesmo Top 10, a mesma duração). A diferença: o app não mostra os conteúdos
 * "em breve" (saem na leitura do catálogo, em api/consultas.ts), e a duração nunca diz isso.
 */

/** As faixas do diagnóstico, as mesmas da curva da carreira. */
export type Faixa = 'TRAVADA' | 'PLATO' | 'ASCENSAO';
export type Selo = 'Novidade' | 'Novo módulo' | 'Em breve';
export type Nivel = 1 | 2 | 3;

/**
 * Um vídeo: quem o toca (a Panda Video; no Vimeo, só os que ainda estão lá), o código dele e a chave que o player pede junto (na Panda, a
 * biblioteca; no Vimeo, o código do vídeo não listado).
 */
export interface Video {
  provedor: 'panda' | 'vimeo' | 's3';
  id: string;
  chave: string | null;
}

/** Um clipe: o vídeo curto em pé da tela Clipes (só o app tem; o site não mostra). */
export interface Clipe {
  id: string;
  video: Video;
  segundos: number;
  /** Vazia: a tela mostra o resumo do conteúdo. */
  frase: string;
  /** A imagem do vídeo, em pé ("arquivo:clipe-…", nos endereços de imagens). Sem ela, a capa do conteúdo. */
  miniatura?: string | null;
}

/** Um material de apoio da aula (PDF, Word, Excel ou PowerPoint). */
export interface Material {
  nome: string;
  tipo: string;
  bytes: number;
  url: string;
}

/** Um material de um conteúdo do plano pago, para quem não o tem: o nome aparece, e o arquivo não abre. */
export type MaterialFechado = Omit<Material, 'url'>;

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
  /** A miniatura do vídeo, copiada para a S3 ("arquivo:miniatura-…", nos endereços de imagens). */
  miniatura?: string | null;
  materiais?: Material[];
  /** Sem o plano que abre este conteúdo, a aula vem sem o vídeo, e os materiais, só com o nome. */
  materiaisFechados?: MaterialFechado[];
}

export interface Modulo {
  numero: number;
  nome: string;
  aulas: Aula[];
  /** A avaliação do módulo (vazia: o módulo não tem). */
  perguntas?: Pergunta[];
  /** Quantas perguntas a avaliação tem, quando esta pessoa não tem o plano que a abre. */
  perguntasFechadas?: number;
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
  /** A imagem do cartão, deitada: "arquivo:…" (enviada no painel para a S3; os endereços vêm com o catálogo). */
  foto: string;
  /** As dos outros lugares, cada uma no tamanho exato do seu (nulas enquanto não há: `imagemDe` põe a do cartão). */
  poster?: string | null;
  destaqueLargo?: string | null;
  destaqueEmPe?: string | null;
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
  /** Quando entrou no portal (ISO 8601). */
  publicadoEm?: string | null;
  clipes?: Clipe[];
  /** Faz parte do plano pago. */
  exclusivo?: boolean;
  /**
   * Faz parte do plano pago, e esta pessoa não o tem. Fecha o conteúdo inteiro, nunca uma aula só: ela vê tudo dele (o trailer, as aulas,
   * o nome dos materiais, quantas perguntas a avaliação tem), e nada toca, baixa nem se responde.
   */
  bloqueado?: boolean;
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

/** Os conteúdos do mentor: os mais vistos antes; os em breve, no fim. */
export function conteudosDoMentor(m: Mentor, titulos: Titulo[]): Titulo[] {
  const dele = titulos.filter((t) => t.mentores.includes(m.nome));
  return [
    ...dele.filter(disponivel).sort((a, b) => b.popularidade - a.popularidade),
    ...dele.filter((t) => !disponivel(t)),
  ];
}

/** Os mentores pelo nome ou pela especialidade (sem acento nem caixa), na ordem do painel. */
export function buscarMentores(termo: string, mentores: Mentor[]): Mentor[] {
  const partes = palavrasDe(termo);
  if (!partes.length) return [];
  return mentores.filter((m) => {
    const texto = normalizar(`${m.nome} ${m.especialidade ?? ''}`);
    return partes.every((p) => texto.includes(p));
  });
}

/**
 * O botão grande de um mentor (na página dele e no carrossel da tela Mentores): continuar um conteúdo
 * dele que a pessoa começou; senão, assistir o mais visto. Nulo quando nenhum conteúdo dele estreou.
 */
export function principalDoMentor(
  conteudos: Titulo[],
  continuar: Titulo[],
): { titulo: Titulo; continuar: boolean } | null {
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

/**
 * Um nome comprido com o complemento depois dos dois-pontos, em duas partes: a que vai grande por cima das fotos e a que vai menor,
 * embaixo dela, onde há espaço. Os outros nomes ficam inteiros, na primeira.
 */
export function nomeEmPartes(nome: string): [nome: string, complemento: string] {
  const corte = nome.indexOf(': ');
  return nome.length > 40 && corte >= 10 ? [nome.slice(0, corte), nome.slice(corte + 2)] : [nome, ''];
}

/** Só há um Top 10 quando algum título fica de fora dele: num catálogo pequeno, o selo sairia em todos. */
export const temTop10 = (lista: Titulo[]) => lista.filter(disponivel).length > 10;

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

/** "3 módulos", "6 aulas" ou, no conteúdo de um vídeo só, "52min" (vazia sem a duração dele): como aparece nos detalhes. */
export function duracao(t: Titulo): string {
  if (umVideoSo(t)) {
    const minutos = minutosTotais(t);
    return minutos ? formatarMinutos(minutos) : '';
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
export const moduloDa = (t: Titulo, aula: Aula): Modulo | null =>
  t.modulos?.find((m) => m.aulas.some((a) => a.id === aula.id)) ?? null;

/** "M1:A3" nos conteúdos com mais de uma aula (o de um vídeo só não mostra rótulo). */
export function rotuloDaAula(t: Titulo, aula: Aula): string {
  return umVideoSo(t) ? '' : `M${moduloDa(t, aula)?.numero ?? 1}:A${aula.numero}`;
}

/** "módulo 2, aula 1" nos conteúdos com mais de um módulo; nos outros, "aula 3" (sem quebrar a linha no meio). */
export function qualAula(t: Titulo, aula: Aula): string {
  const modulo = (t.modulos?.length ?? 0) > 1 ? moduloDa(t, aula) : null;
  return `${modulo ? `módulo\u00a0${modulo.numero}, ` : ''}aula\u00a0${aula.numero}`;
}

/** A imagem de um lugar. Enquanto o conteúdo não tem a sua, vai a do cartão, que a tela corta no ponto de foco dela. */
export const imagemDe = (t: Titulo, lugar: 'poster' | 'destaqueLargo' | 'destaqueEmPe'): string => t[lugar] || t.foto;

/** A capa de cada aula: a miniatura do vídeo (copiada para a S3); sem ela, a capa do título. */
export function fotoDaAula(t: Titulo, aula: Aula): string {
  return aula.miniatura || `${t.foto}?ar=16:9`;
}

/** Títulos parecidos: os que dividem mais temas, depois os mais vistos. */
export function semelhantes(t: Titulo, lista: Titulo[], quantos = 9): Titulo[] {
  return lista
    .filter((outro) => outro.id !== t.id)
    .map((outro) => ({
      outro,
      comuns: outro.temas.filter((tema) => t.temas.includes(tema)).length,
    }))
    .sort((a, b) => b.comuns - a.comuns || b.outro.popularidade - a.outro.popularidade)
    .slice(0, quantos)
    .map(({ outro }) => outro);
}

/** Tira acentos e caixa, para a busca achar "lideranca" e "Liderança". */
export const normalizar = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** As palavras buscadas, sem acento nem caixa. */
const palavrasDe = (termo: string) => normalizar(termo).split(/\s+/).filter(Boolean);

/** Os títulos com todas as palavras no nome, no resumo, nos temas, em quem ensina, nas aulas ou nos materiais de apoio. */
export function buscar(termo: string, lista: Titulo[]): Titulo[] {
  const partes = palavrasDe(termo);
  if (!partes.length) return [];
  return lista
    .filter((t) => {
      const texto = normalizar(
        [
          t.nome,
          t.resumo,
          ...t.temas,
          ...t.clima,
          ...t.mentores,
          ...aulasDe(t).flatMap((a) => [a.nome, ...materiaisDe(a).map((m) => m.nome)]),
        ].join(' '),
      );
      return partes.every((p) => texto.includes(p));
    })
    .sort((a, b) => b.popularidade - a.popularidade);
}

/** Uma aula que a busca achou. */
export interface AulaAchada {
  titulo: Titulo;
  aula: Aula;
}

/** Um material de apoio que a busca achou, com a aula em que ele está. */
export interface MaterialAchado {
  titulo: Titulo;
  aula: Aula;
  /** url nula: ele faz parte do plano pago. */
  material: MaterialFechado & { url: string | null };
}

/** Os materiais de uma aula, os que abrem e os do plano pago: a busca acha todos. */
const materiaisDe = (a: Aula): MaterialAchado['material'][] => [
  ...(a.materiais ?? []),
  ...(a.materiaisFechados ?? []).map((m) => ({ ...m, url: null })),
];

/**
 * Cada palavra em algum dos textos e ao menos uma no próprio item (o nome do conteúdo ajuda a achar, "feedback pergunta"
 * acha "A pergunta certa" em Feedback que move, mas sozinho não traz todas as aulas dele). Devolve a nota (2: tudo no
 * nome do item; 1: o resto) ou nula quando não acha.
 */
function notaDoAchado(partes: string[], nome: string, doItem: string, emVolta: string): number | null {
  const doNome = normalizar(nome);
  const proprio = normalizar(`${nome} ${doItem}`);
  const tudo = `${proprio} ${normalizar(emVolta)}`;
  if (!partes.every((p) => tudo.includes(p)) || !partes.some((p) => proprio.includes(p))) return null;
  return partes.every((p) => doNome.includes(p)) ? 2 : 1;
}

/** Na ordem da nota, depois dos conteúdos mais vistos; no mesmo conteúdo, na ordem das aulas. */
function ordenar<T extends { titulo: Titulo }>(achados: { item: T; nota: number }[]): T[] {
  return achados
    .sort((a, b) => b.nota - a.nota || b.item.titulo.popularidade - a.item.titulo.popularidade)
    .map(({ item }) => item);
}

/**
 * As aulas com as palavras no nome ou no resumo (o nome do conteúdo ajuda), para a busca mostrar onde o termo apareceu.
 * Ficam de fora os conteúdos de um vídeo só (o próprio conteúdo já aparece na busca) e os que ainda vão estrear.
 */
export function buscarAulas(termo: string, lista: Titulo[]): AulaAchada[] {
  const partes = palavrasDe(termo);
  if (!partes.length) return [];
  const achadas: { item: AulaAchada; nota: number }[] = [];
  for (const titulo of lista) {
    if (!disponivel(titulo) || umVideoSo(titulo)) continue;
    for (const aula of aulasDe(titulo)) {
      const nota = notaDoAchado(partes, aula.nome, aula.resumo, titulo.nome);
      if (nota !== null) achadas.push({ item: { titulo, aula }, nota });
    }
  }
  return ordenar(achadas);
}

/** Os materiais de apoio com as palavras no nome (o nome da aula e o do conteúdo ajudam). */
export function buscarMateriais(termo: string, lista: Titulo[]): MaterialAchado[] {
  const partes = palavrasDe(termo);
  if (!partes.length) return [];
  const achados: { item: MaterialAchado; nota: number }[] = [];
  for (const titulo of lista) {
    if (!disponivel(titulo)) continue;
    for (const aula of aulasDe(titulo)) {
      for (const material of materiaisDe(aula)) {
        const nota = notaDoAchado(partes, material.nome, '', `${aula.nome} ${titulo.nome}`);
        if (nota !== null) achados.push({ item: { titulo, aula, material }, nota });
      }
    }
  }
  return ordenar(achados);
}

/** O formato de um material pelo tipo do arquivo: "PDF", "Word", "Excel" ou "PowerPoint". */
export function formatoDo(material: Pick<Material, 'tipo'>): string {
  if (material.tipo.includes('pdf')) return 'PDF';
  if (material.tipo.includes('sheet')) return 'Excel';
  if (material.tipo.includes('presentation')) return 'PowerPoint';
  return 'Word';
}

const SIGLAS: Record<string, string> = { PDF: 'PDF', Word: 'DOC', Excel: 'XLS', PowerPoint: 'PPT' };

/** A sigla do selo de um material: "PDF", "DOC", "XLS" ou "PPT". */
export function siglaDo(material: Pick<Material, 'tipo'>): string {
  return SIGLAS[formatoDo(material)] ?? 'DOC';
}

/** "2,4 MB" ou "380 KB". */
export function tamanhoDoArquivo(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}
