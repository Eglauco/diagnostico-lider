import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { Video } from '../../portal/catalogo';
import { API_ADMIN } from '../admin-modelos';
import type { LugarDaImagem } from './imagens-do-conteudo';

/** Os conteúdos do Portal do Líder no painel: os tipos da API (/api/admin/conteudos…) e as chamadas. */

export type EstadoDoConteudo = 'RASCUNHO' | 'PUBLICADO' | 'EM_BREVE';
export type SeloDoConteudo = 'NOVIDADE' | 'NOVO_MODULO';
export type FaixaDoConteudo = 'TRAVADA' | 'PLATO' | 'ASCENSAO';

/** Uma imagem em tamanhos diferentes (largura → endereço) e o ponto de foco (0 a 100). */
export interface Imagem {
  urls: Record<number, string>;
  largura: number;
  altura: number;
  focoX: number;
  focoY: number;
}

/** A categoria de um conteúdo: o id e o nome de um item ("Trilha"). */
export interface CategoriaDoConteudo {
  id: number;
  nome: string;
}

export interface ConteudoResumo {
  id: number;
  slug: string;
  categoria: CategoriaDoConteudo;
  nome: string;
  estado: EstadoDoConteudo;
  estreia: string | null;
  /** A imagem do cartão. */
  capa: Imagem | null;
  /** Quantos lugares ainda não têm a sua imagem (o portal corta a do cartão neles). */
  imagensQueFaltam: number;
  modulos: number;
  aulas: number;
  aulasSemVideo: number;
  mentores: string[];
  atualizadoEm: string;
  atualizadoPor: string | null;
  /** Só quem assina assiste (com a chave dos exclusivos ligada, em Planos). */
  exclusivo: boolean;
  /** Tem trailer: é ele que mostra um exclusivo a quem ainda não assina. */
  trailer: boolean;
}

export interface ConteudoCurto {
  id: number;
  nome: string;
  categoria: CategoriaDoConteudo;
  estado: EstadoDoConteudo;
  capa: Imagem | null;
}

/**
 * Um mentor: a foto e a mini bio aparecem nos detalhes dos conteúdos; o resto, na página dele no portal
 * (Mentores), na ordem desta lista.
 */
export interface MentorResumo {
  id: number;
  nome: string;
  miniBio: string;
  /** A linha curta do cartão e de baixo do nome ("Liderança de alta performance"). */
  especialidade: string;
  /** O "Sobre" da página do mentor (vazio: a mini bio). */
  bio: string;
  /** A frase em destaque na capa, sem aspas (o portal põe). */
  frase: string;
  /** Os links já completos (https://…) ou vazios. */
  linkedin: string;
  instagram: string;
  site: string;
  foto: Imagem | null;
  /** A capa larga do topo da página do mentor (nula: o portal monta uma com a foto). */
  capa: Imagem | null;
  conteudos: number;
  /** Como ele entra no portal e no aplicativo (nulo dentro de um conteúdo, que não precisa). */
  acesso: AcessoDoMentor | null;
}

/**
 * O acesso de um mentor. conta: de quem é a senha do e-mail: MENTOR (a definida no cadastro), LIDER (a pessoa já tinha conta)
 * ou EQUIPE (a do painel). SEM_CONTA: a pessoa excluiu a conta, falta uma senha nova. esperando: as perguntas sem resposta
 * das aulas dele.
 */
export interface AcessoDoMentor {
  situacao: 'SEM_ACESSO' | 'ATIVO' | 'SEM_CONTA' | 'DESATIVADO';
  email: string | null;
  conta: 'MENTOR' | 'LIDER' | 'EQUIPE' | null;
  ultimoAcesso: string | null;
  esperando: number;
}

/** O e-mail e a senha do acesso (senha nula: continua a de antes). */
export interface PedidoDeAcesso {
  email: string;
  senha: string | null;
}

/** O que o painel manda ao salvar um mentor (a foto e a capa vão à parte, na hora em que são escolhidas). */
export type DadosDoMentor = Pick<
  MentorResumo,
  'nome' | 'miniBio' | 'especialidade' | 'bio' | 'frase' | 'linkedin' | 'instagram' | 'site'
>;

/**
 * Uma categoria de conteúdos (Trilhas, Palestras…), na ordem do menu do portal. O nome é o de um item
 * ("Trilha", na capa do conteúdo); o plural, o do grupo (menu, página e fileira). O slug é o endereço da
 * página no portal e não muda. Pontos: o que concluir um conteúdo dela vale nas conquistas do líder.
 * conteúdos: quantos há nela (publicados, quantos o portal mostra); naHome, se a fileira dela está na home.
 */
export interface CategoriaResumo {
  id: number;
  slug: string;
  nome: string;
  plural: string;
  descricao: string;
  pontos: number;
  noMenu: boolean;
  conteudos: number;
  publicados: number;
  naHome: boolean;
}

export type DadosDaCategoria = Pick<
  CategoriaResumo,
  'nome' | 'plural' | 'descricao' | 'pontos' | 'noMenu'
>;

/**
 * Um tema: a dimensão é o código da dimensão do diagnóstico (ou nula); conteúdos, quantos o usam
 * (publicados, quantos a fileira dele mostra); naHome, se a fileira dele está na home.
 */
export interface TemaResumo {
  id: number;
  nome: string;
  nomeNaHome: string;
  dimensao: string | null;
  conteudos: number;
  publicados: number;
  naHome: boolean;
}

/** Uma dimensão do diagnóstico que dá para ligar a um tema. */
export interface DimensaoDoTema {
  codigo: string;
  nome: string;
  descricao: string;
}

export interface Temas {
  temas: TemaResumo[];
  dimensoes: DimensaoDoTema[];
}

export interface DadosDoTema {
  nome: string;
  nomeNaHome: string;
  dimensao: string | null;
}

export interface Alternativa {
  id: number | null;
  texto: string;
  correta: boolean;
}

export interface Pergunta {
  id: number | null;
  enunciado: string;
  explicacao: string;
  alternativas: Alternativa[];
}

export interface Material {
  id: number;
  nome: string;
  tipo: string;
  bytes: number;
  url: string;
}

export interface Aula {
  id: number | null;
  nome: string;
  resumo: string;
  /** O link do vídeo na Panda Video (ou no Vimeo, o que ainda está lá). */
  video: string | null;
  segundos: number;
  /** A chave da imagem do vídeo, copiada para a S3. */
  miniatura: string | null;
  /** O endereço dela no bucket (só para mostrar; ao salvar, vale a chave). */
  miniaturaUrl?: string | null;
  materiais: Material[];
}

export interface Modulo {
  id: number | null;
  nome: string;
  aulas: Aula[];
  perguntas: Pergunta[];
}

/** Um clipe: o vídeo curto em pé que passa na tela Clipes do app. */
export interface Clipe {
  id: number;
  /** O link do vídeo na Panda Video (ou no Vimeo, o que ainda está lá). */
  video: string;
  /** O mesmo vídeo, como o player do app o pede. */
  player: Video;
  segundos: number;
  /** Vazia: o app mostra o resumo do conteúdo. */
  frase: string;
  /** A imagem do vídeo, em pé, na S3 (nula se ela não veio). */
  miniaturaUrl: string | null;
}

/** Os limites dos clipes (os mesmos do ClipesAdminService). */
export const MAXIMO_DE_CLIPES = 10;
export const LIMITE_DA_FRASE_DO_CLIPE = 200;

export interface ConteudoDetalhe {
  id: number;
  slug: string;
  categoria: CategoriaDoConteudo;
  nome: string;
  resumo: string;
  estado: EstadoDoConteudo;
  estreia: string | null;
  publicadoEm: string | null;
  ano: number;
  nivel: number;
  temas: string[];
  clima: string[];
  faixas: FaixaDoConteudo[];
  premios: string[];
  selo: SeloDoConteudo | null;
  original: boolean;
  popularidade: number;
  /** A imagem de cada lugar que já tem a sua. */
  imagens: Partial<Record<LugarDaImagem, Imagem>>;
  trailer: string | null;
  /** A pergunta que abre as conversas sobre o conteúdo na comunidade (nula: o portal usa uma geral). */
  perguntaParaComecar: string | null;
  mentores: MentorResumo[];
  modulos: Modulo[];
  clipes: Clipe[];
  /** O que falta para publicar (vazio: pode publicar). */
  pendencias: string[];
  atualizadoEm: string;
  atualizadoPor: string | null;
  /** Só quem assina assiste. */
  exclusivo: boolean;
}

export interface DadosDoConteudo {
  nome: string;
  /** O id da categoria. */
  categoria: number;
  slug: string;
  resumo: string;
  ano: number;
  nivel: number;
  temas: string[];
  clima: string[];
  faixas: FaixaDoConteudo[];
  premios: string[];
  selo: SeloDoConteudo | null;
  original: boolean;
  popularidade: number;
  mentores: number[];
  trailer: string | null;
  /** Até 300 caracteres; nula: o portal usa a pergunta geral. */
  perguntaParaComecar: string | null;
}

/** O limite da pergunta para começar a conversa (conteudo.pergunta_para_comecar). */
export const LIMITE_DA_PERGUNTA_PARA_COMECAR = 300;

/** O que a Panda Video diz do vídeo de um link colado. */
export interface InfoDoVideo {
  /** O link como ele fica guardado. */
  link: string;
  titulo: string | null;
  segundos: number;
  /** A chave da imagem do vídeo, já copiada para a S3 (nula se ela não veio). */
  miniatura: string | null;
  miniaturaUrl: string | null;
}

export interface Colecao {
  id: number;
  slug: string;
  nome: string;
  nomeDeCima: string;
  nomeDeBaixo: string;
  descricao: string;
  publicada: boolean;
  conteudos: ConteudoCurto[];
  /** A imagem de fundo da faixa na home (nula: o fundo desenhado da marca). */
  fundo: Imagem | null;
}

/** O que o painel manda ao salvar uma coleção (o fundo vai à parte, na hora em que é escolhido). */
export type DadosDaColecao = Omit<Colecao, 'id' | 'slug' | 'conteudos' | 'fundo'> & {
  conteudos: number[];
};

export interface Vitrine {
  destaque: ConteudoCurto | null;
  frase: string;
  /** Os códigos, na ordem: TOP10, COLECAO:slug, CATEGORIA:slug, TEMA:nome, FILEIRA:id… */
  fileiras: string[];
  /** As fileiras FILEIRA:{id} da lista, na mesma ordem. */
  personalizadas: FileiraPersonalizada[];
}

/** Uma fileira personalizada da home: o nome (com {nome}, cada líder vê o próprio), a frase, o estilo e os conteúdos. */
export interface FileiraPersonalizada {
  id: number;
  nome: string;
  frase: string;
  /** O número grande ao lado do cartaz, como no Top 10 (até 10 conteúdos). */
  numerada: boolean;
  conteudos: ConteudoCurto[];
}

/**
 * Uma fileira personalizada como vai ao salvar a home: a chave a liga ao FILEIRA:{chave} da lista (o
 * id ou, para a que ainda não foi salva, uma provisória como "nova-1").
 */
export interface FileiraParaSalvar {
  chave: string;
  nome: string;
  frase: string;
  numerada: boolean;
  conteudos: number[];
}

export interface Importados {
  conteudos: number;
  mentores: number;
  colecoes: number;
  ignorados: number;
}

export const API_CONTEUDOS = `${API_ADMIN}/conteudos`;

export const ESTADOS: Record<EstadoDoConteudo, { rotulo: string; fundo: string; texto: string }> = {
  RASCUNHO: { rotulo: 'Rascunho', fundo: '#fff', texto: 'var(--color-abeto-2)' },
  EM_BREVE: { rotulo: 'Em breve', fundo: '#FBF0DC', texto: '#855300' },
  PUBLICADO: { rotulo: 'Publicado', fundo: '#E2F2EA', texto: '#17714A' },
};

export const FAIXAS_DO_CONTEUDO: { valor: FaixaDoConteudo; rotulo: string }[] = [
  { valor: 'TRAVADA', rotulo: 'Carreira travada' },
  { valor: 'PLATO', rotulo: 'No platô' },
  { valor: 'ASCENSAO', rotulo: 'Em ascensão' },
];

/** "1:05:12", "12:30" ou "0:45". */
export function duracaoDoVideo(segundos: number): string {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  const dois = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${dois(m)}:${dois(s)}` : `${m}:${dois(s)}`;
}

/** O link é do Vimeo, onde os vídeos ficavam antes da Panda Video: ele continua tocando até alguém trocar. */
export const aindaNoVimeo = (link: string | null | undefined): boolean =>
  /\bvimeo\.com\//i.test(link ?? '');

/** "1 h 20 min" ou "35 min": a soma das aulas. */
export function duracaoTotal(segundos: number): string {
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

/** O endereço do menor tamanho que cobre a largura pedida. */
export function urlDaImagem(imagem: Imagem, largura: number): string {
  const tamanhos = Object.keys(imagem.urls)
    .map(Number)
    .sort((a, b) => a - b);
  const escolhido = tamanhos.find((t) => t >= largura) ?? tamanhos[tamanhos.length - 1];
  return imagem.urls[escolhido];
}

@Service()
export class ConteudosApi {
  private readonly http = inject(HttpClient);

  lista() {
    return firstValueFrom(this.http.get<ConteudoResumo[]>(API_CONTEUDOS));
  }

  criar(categoria: number, nome: string) {
    return firstValueFrom(this.http.post<ConteudoDetalhe>(API_CONTEUDOS, { categoria, nome }));
  }

  detalhe(id: number) {
    return firstValueFrom(this.http.get<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}`));
  }

  salvarDados(id: number, dados: DadosDoConteudo) {
    return firstValueFrom(this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}`, dados));
  }

  salvarEstrutura(id: number, modulos: Modulo[]) {
    return firstValueFrom(
      this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/estrutura`, { modulos }),
    );
  }

  publicar(id: number, estado: EstadoDoConteudo, estreia: string | null) {
    return firstValueFrom(
      this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/publicacao`, { estado, estreia }),
    );
  }

  /** Quem assiste ao conteúdo, inteiro: todos, ou só quem assina. */
  mudarAcesso(id: number, exclusivo: boolean) {
    return firstValueFrom(
      this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/acesso`, { exclusivo }),
    );
  }

  /** O mesmo para vários de uma vez. Devolve a lista inteira, como ficou. */
  mudarAcessoDeVarios(ids: number[], exclusivo: boolean) {
    return firstValueFrom(
      this.http.put<ConteudoResumo[]>(`${API_CONTEUDOS}/acesso`, { ids, exclusivo }),
    );
  }

  apagar(id: number) {
    return firstValueFrom(this.http.delete<void>(`${API_CONTEUDOS}/${id}`));
  }

  /** A imagem de um lugar, um JPEG em cada largura dele. */
  enviarImagem(id: number, lugar: LugarDaImagem, tamanhos: Record<number, Blob>) {
    const corpo = new FormData();
    for (const [largura, blob] of Object.entries(tamanhos))
      corpo.append(`tamanho${largura}`, blob, `${lugar}-${largura}.jpg`);
    return firstValueFrom(
      this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/imagens/${lugar}`, corpo),
    );
  }

  removerImagem(id: number, lugar: LugarDaImagem) {
    return firstValueFrom(
      this.http.delete<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/imagens/${lugar}`),
    );
  }

  enviarMaterial(id: number, aulaId: number, arquivo: File) {
    const corpo = new FormData();
    corpo.append('arquivo', arquivo, arquivo.name);
    return firstValueFrom(
      this.http.post<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/aulas/${aulaId}/materiais`, corpo),
    );
  }

  renomearMaterial(id: number, materialId: number, nome: string) {
    return firstValueFrom(
      this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/materiais/${materialId}`, { nome }),
    );
  }

  apagarMaterial(id: number, materialId: number) {
    return firstValueFrom(
      this.http.delete<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/materiais/${materialId}`),
    );
  }

  adicionarClipe(id: number, video: string) {
    return firstValueFrom(
      this.http.post<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/clipes`, { video }),
    );
  }

  escreverClipe(id: number, clipeId: number, frase: string) {
    return firstValueFrom(
      this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/clipes/${clipeId}`, { frase }),
    );
  }

  ordenarClipes(id: number, ids: number[]) {
    return firstValueFrom(
      this.http.put<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/clipes/ordem`, { ids }),
    );
  }

  tirarClipe(id: number, clipeId: number) {
    return firstValueFrom(
      this.http.delete<ConteudoDetalhe>(`${API_CONTEUDOS}/${id}/clipes/${clipeId}`),
    );
  }

  /** O título e a duração do vídeo de um link; com imagem, também a dele, já copiada para a S3. */
  video(link: string, imagem = true) {
    return firstValueFrom(
      this.http.get<InfoDoVideo>(`${API_ADMIN}/videos`, { params: { link, imagem } }),
    );
  }

  importarExemplo(corpo: unknown) {
    return firstValueFrom(this.http.post<Importados>(`${API_CONTEUDOS}/importar-exemplo`, corpo));
  }

  // ---------------------------------------------------------------- mentores, coleções e a home

  mentores() {
    return firstValueFrom(this.http.get<MentorResumo[]>(`${API_ADMIN}/mentores`));
  }

  /** acesso nulo: o mentor é criado sem entrar no portal. */
  criarMentor(dados: DadosDoMentor, acesso: PedidoDeAcesso | null) {
    return firstValueFrom(
      this.http.post<MentorResumo>(`${API_ADMIN}/mentores`, { ...dados, acesso }),
    );
  }

  /** Os links voltam completos (o @ do Instagram vira o endereço do perfil). */
  /** acesso nulo: o acesso fica como está. */
  salvarMentor(id: number, dados: DadosDoMentor, acesso: PedidoDeAcesso | null) {
    return firstValueFrom(
      this.http.put<MentorResumo>(`${API_ADMIN}/mentores/${id}`, { ...dados, acesso }),
    );
  }

  /** Desativa ou devolve o acesso do mentor ao portal e ao aplicativo, na hora. */
  mudarAcessoDoMentor(id: number, ativo: boolean) {
    return firstValueFrom(
      this.http.put<MentorResumo>(`${API_ADMIN}/mentores/${id}/acesso`, { ativo }),
    );
  }

  /** A ordem da página Mentores no portal. Devolve a lista na ordem nova. */
  ordenarMentores(ids: number[]) {
    return firstValueFrom(this.http.put<MentorResumo[]>(`${API_ADMIN}/mentores/ordem`, { ids }));
  }

  enviarCapaDoMentor(id: number, tamanhos: Record<number, Blob>, focoX: number, focoY: number) {
    const corpo = new FormData();
    for (const [largura, blob] of Object.entries(tamanhos))
      corpo.append(`tamanho${largura}`, blob, `capa-${largura}.jpg`);
    corpo.append('focoX', String(focoX));
    corpo.append('focoY', String(focoY));
    return firstValueFrom(this.http.put<MentorResumo>(`${API_ADMIN}/mentores/${id}/capa`, corpo));
  }

  focarCapaDoMentor(id: number, x: number, y: number) {
    return firstValueFrom(
      this.http.put<MentorResumo>(`${API_ADMIN}/mentores/${id}/capa/foco`, { x, y }),
    );
  }

  removerCapaDoMentor(id: number) {
    return firstValueFrom(this.http.delete<MentorResumo>(`${API_ADMIN}/mentores/${id}/capa`));
  }

  apagarMentor(id: number) {
    return firstValueFrom(this.http.delete<void>(`${API_ADMIN}/mentores/${id}`));
  }

  enviarFotoDoMentor(id: number, tamanhos: Record<number, Blob>, focoX: number, focoY: number) {
    const corpo = new FormData();
    for (const [largura, blob] of Object.entries(tamanhos))
      corpo.append(`tamanho${largura}`, blob, `foto-${largura}.jpg`);
    corpo.append('focoX', String(focoX));
    corpo.append('focoY', String(focoY));
    return firstValueFrom(this.http.put<MentorResumo>(`${API_ADMIN}/mentores/${id}/foto`, corpo));
  }

  removerFotoDoMentor(id: number) {
    return firstValueFrom(this.http.delete<MentorResumo>(`${API_ADMIN}/mentores/${id}/foto`));
  }

  categorias() {
    return firstValueFrom(this.http.get<CategoriaResumo[]>(`${API_ADMIN}/categorias`));
  }

  criarCategoria(dados: DadosDaCategoria) {
    return firstValueFrom(this.http.post<CategoriaResumo>(`${API_ADMIN}/categorias`, dados));
  }

  salvarCategoria(id: number, dados: DadosDaCategoria) {
    return firstValueFrom(this.http.put<CategoriaResumo>(`${API_ADMIN}/categorias/${id}`, dados));
  }

  /** Só a categoria sem conteúdos; a fileira dela sai da home. */
  apagarCategoria(id: number) {
    return firstValueFrom(this.http.delete<void>(`${API_ADMIN}/categorias/${id}`));
  }

  /** A ordem do menu e das páginas do portal. Devolve a lista na ordem nova. */
  ordenarCategorias(ids: number[]) {
    return firstValueFrom(
      this.http.put<CategoriaResumo[]>(`${API_ADMIN}/categorias/ordem`, { ids }),
    );
  }

  temas() {
    return firstValueFrom(this.http.get<Temas>(`${API_ADMIN}/temas`));
  }

  criarTema(dados: DadosDoTema) {
    return firstValueFrom(this.http.post<TemaResumo>(`${API_ADMIN}/temas`, dados));
  }

  /** Renomear troca o nome nos conteúdos e na fileira da home. */
  salvarTema(id: number, dados: DadosDoTema) {
    return firstValueFrom(this.http.put<TemaResumo>(`${API_ADMIN}/temas/${id}`, dados));
  }

  /** Tira o tema dos conteúdos e a fileira dele da home. */
  apagarTema(id: number) {
    return firstValueFrom(this.http.delete<void>(`${API_ADMIN}/temas/${id}`));
  }

  colecoes() {
    return firstValueFrom(this.http.get<Colecao[]>(`${API_ADMIN}/colecoes`));
  }

  criarColecao(c: DadosDaColecao) {
    return firstValueFrom(this.http.post<Colecao>(`${API_ADMIN}/colecoes`, c));
  }

  salvarColecao(id: number, c: DadosDaColecao) {
    return firstValueFrom(this.http.put<Colecao>(`${API_ADMIN}/colecoes/${id}`, c));
  }

  apagarColecao(id: number) {
    return firstValueFrom(this.http.delete<void>(`${API_ADMIN}/colecoes/${id}`));
  }

  enviarFundoDaColecao(id: number, tamanhos: Record<number, Blob>, focoX: number, focoY: number) {
    const corpo = new FormData();
    for (const [largura, blob] of Object.entries(tamanhos))
      corpo.append(`tamanho${largura}`, blob, `fundo-${largura}.jpg`);
    corpo.append('focoX', String(focoX));
    corpo.append('focoY', String(focoY));
    return firstValueFrom(this.http.put<Colecao>(`${API_ADMIN}/colecoes/${id}/fundo`, corpo));
  }

  focarFundoDaColecao(id: number, x: number, y: number) {
    return firstValueFrom(
      this.http.put<Colecao>(`${API_ADMIN}/colecoes/${id}/fundo/foco`, { x, y }),
    );
  }

  removerFundoDaColecao(id: number) {
    return firstValueFrom(this.http.delete<Colecao>(`${API_ADMIN}/colecoes/${id}/fundo`));
  }

  vitrine() {
    return firstValueFrom(this.http.get<Vitrine>(`${API_ADMIN}/vitrine`));
  }

  salvarVitrine(
    destaque: number | null,
    frase: string,
    fileiras: string[],
    personalizadas: FileiraParaSalvar[],
  ) {
    return firstValueFrom(
      this.http.put<Vitrine>(`${API_ADMIN}/vitrine`, { destaque, frase, fileiras, personalizadas }),
    );
  }
}
