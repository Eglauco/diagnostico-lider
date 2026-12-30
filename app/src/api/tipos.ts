/**
 * O que a API entrega ao app (o mesmo que entrega ao site). Os contratos só crescem: um campo novo do servidor é
 * opcional aqui, e um valor de enum desconhecido não pode quebrar a tela.
 */
import type { Categoria, Colecao, FileiraPersonalizada, Mentor, TemaDoPortal, Titulo } from '@/dominio/catalogo';
import type {
  EstadoDaAssinatura,
  EstadoDaCobranca,
  MotivoDoPlano,
  Periodo,
  PlanoDaPessoa,
  SituacaoDaVenda,
} from '@/dominio/planos';
import type { AssuntoDoPush } from '@/dominio/push';

export type Papel = 'LIDER' | 'EQUIPE' | 'MENTOR';

/** Quem está no app (o mesmo formato de /api/portal/sessao). */
export interface Pessoa {
  nome: string;
  email: string;
  inicial: string;
  papeis: Papel[];
  /** O cadastro público de quem é mentor (o id da página dele); nulo para os outros. */
  mentor?: { id: string; nome: string } | null;
  faixa: 'TRAVADA' | 'PLATO' | 'ASCENSAO' | null;
  faixaTitulo: string | null;
  dimensaoFraca: string | null;
  dimensaoFracaCodigo: string | null;
  indicados: string[];
  /** O endereço da foto pequena (128 px), relativo à API; null sem foto. */
  foto: string | null;
  /** Falta aceitar os Termos de uso de agora: o app só abre a tela de aceite e o que funciona sem ele. */
  aceitarTermos?: boolean;
  /** Uma conta de demonstração: as pessoas e as conversas que ela vê são fictícias, e as telas dizem isso. */
  demonstracao?: boolean;
  /** O plano dela (nulo: ainda não há conteúdos do plano pago). */
  plano?: PlanoDaPessoa | null;
}

/** O que /api/app/v1/entrar, /cadastro e /senha devolvem. */
export interface SessaoDoApp {
  token: string;
  pessoa: Pessoa;
}

export interface ConfiguracaoDoApp {
  versaoMinima: string;
  versaoRecomendada: string;
  aviso: string | null;
}

/** Uma imagem do catálogo: as larguras e os endereços (assinados, mudam a cada leitura), e o ponto de foco. */
export interface ImagemDoCatalogo {
  chave: string;
  urls: Record<string, string>;
  largura: number;
  altura: number;
  focoX: number;
  focoY: number;
}

export interface CatalogoDaApi {
  titulos: Titulo[];
  colecoes: Colecao[];
  destaque: string | null;
  destaqueFrase: string;
  fileiras: string[];
  personalizadas?: FileiraPersonalizada[];
  imagens: ImagemDoCatalogo[];
  mentores: Mentor[];
  temas?: TemaDoPortal[];
  categorias?: Categoria[];
}

// ------------------------------------------------------------------ avisos (o sino)

export interface Aviso {
  id: number;
  tipo: string;
  categoria: string;
  paraVoce: boolean;
  titulo: string;
  texto: string;
  link: string | null;
  conteudo: string | null;
  quando: string;
  lido: boolean;
  novo: boolean;
  adiavel: boolean;
}

export interface ContagemDeAvisos {
  novos: number;
  naoLidos: number;
}

export interface Avisos {
  contagem: ContagemDeAvisos;
  avisos: Aviso[];
  mais: boolean;
}

/** As escolhas de avisos da conta (valem no app e no site). */
export interface PreferenciasDeAvisos {
  resumoSemanal: boolean;
  /** As categorias desligadas no sino, no site. */
  sinoSem: string[];
  /** Os assuntos que não tocam o celular. */
  pushSem: AssuntoDoPush[];
}

// ------------------------------------------------------------------ ranking

export type TipoDePonto = 'certificado' | 'conteudo' | 'avaliacao' | 'aula';

/** Uma linha do Top 10. perfil: o código do perfil na comunidade (só com o nome ligado e o perfil visível). */
export interface Colocado {
  posicao: number;
  /** "Clara S." com o nome ligado; "C. S." com ele desligado. */
  nome: string;
  comNome: boolean;
  pontos: number;
  voce: boolean;
  perfil: string | null;
  /** Relativa à API (/api/portal/comunidade/lideres/.../128.jpg): pede o token. */
  foto: string | null;
}

/** A sua posição (null na conta da equipe, que não entra no ranking). */
export interface PosicaoDaPessoa {
  posicao: number | null;
  pontos: number;
}

/** Quanto falta para passar quem está logo acima. */
export interface Proximo {
  posicao: number;
  faltam: number;
}

/** Um ponto ganho no mês: dia do mês, o que foi e quantos pontos. */
export interface Lancamento {
  dia: number;
  tipo: TipoDePonto;
  titulo: string;
  detalhe: string | null;
  pontos: number;
  numero: number | null;
  de: number | null;
}

/** O que está perto de dar pontos (progresso de 0 a 1). */
export interface Oportunidade {
  tipo: TipoDePonto;
  titulo: string;
  detalhe: string;
  pontos: number;
  progresso: number | null;
}

export interface RegrasDoRanking {
  certificado: number;
  conteudo: number;
  avaliacao: number;
  aula: number;
  aulasPorDia: number;
  pontosPorCredito: number;
}

/** O ranking do ano do calendário. */
export interface Placar {
  ano: number;
  participantes: number;
  top: Colocado[];
  voce: PosicaoDaPessoa | null;
  corte: number | null;
  proximo: Proximo | null;
}

/** GET /api/portal/ranking: o mês nos campos de cima e o ano em "anual" (a troca entre os dois é só na tela). */
export interface Ranking {
  ano: number;
  mesNumero: number;
  /** "dezembro". */
  mes: string;
  mesCurto: string;
  hoje: number;
  diasNoMes: number;
  participantes: number | null;
  top: Colocado[];
  /** Null antes do primeiro ponto do mês. */
  voce: PosicaoDaPessoa | null;
  mostrarNome: boolean;
  lancamentos: Lancamento[];
  /** Os pontos somados do dia 1 até hoje. */
  acumulado: number[];
  /** Os pontos do 10º lugar. */
  corte: number | null;
  proximo: Proximo | null;
  oportunidades: Oportunidade[];
  regras: RegrasDoRanking;
  anual: Placar;
}

// ------------------------------------------------------------------ comunidade

/** O momento de liderança que o próprio líder declara (nunca a faixa do diagnóstico). */
export type Momento = 'primeira' | 'lideres' | 'gerencia' | 'transicao';

/** Um líder como aparece nos posts, nas respostas, na busca e no perfil. Sem empresa: nenhuma empresa lê aqui. */
export interface Membro {
  codigo: string;
  nome: string;
  /** A linha que o próprio líder escreve no perfil ("" sem ela). */
  linha: string;
  momento: Momento | null;
  /** A cor do círculo com a inicial (fixa por conta, calculada no servidor). */
  cor: string;
  /** A foto de 128 px, relativa à API (pede o token); a de 480 troca o "128" do fim. A do mentor é a do cadastro dele. */
  foto: string | null;
  /** O ponto de foco da foto do mentor ("50% 20%"). */
  foco?: string | null;
  /** É mentor: o id da página dele (o selo "Mentor" ao lado do nome). */
  mentor?: string | null;
}

/** Um líder que você bloqueou (a lista de desbloquear em Pessoas bloqueadas), desde quando. */
export interface Bloqueado {
  membro: Membro;
  desde: string;
}

export interface Cargo {
  cargo: string;
  inicio: number;
  /** Nulo: até hoje. */
  fim: number | null;
  detalhe: string | null;
}

export type TipoDePost = 'conversa' | 'ritual';

/** Um post no mural, na busca e no perfil (sem as respostas). */
export interface PostResumo {
  id: string;
  tipo: TipoDePost;
  /** Nulo: o post é da própria comunidade (a Pergunta de segunda) ou quem escreveu saiu. */
  autor: Membro | null;
  criadoEm: string;
  texto: string;
  /** O id do conteúdo do catálogo de que o post fala. */
  conteudo: string | null;
  ajudou: number;
  apoio: number;
  reagiu: boolean;
  /** Contando as respostas às respostas. */
  respostas: number;
  seguindo: boolean;
  fixado: boolean;
  seu: boolean;
}

export interface Resposta {
  id: string;
  autor: Membro | null;
  criadoEm: string;
  texto: string;
  ajudou: number;
  reagiu: boolean;
  sua: boolean;
  /** As respostas a esta (só um nível: vazio no segundo). */
  respostas: Resposta[];
}

/** GET /api/portal/comunidade/posts/{id}: a conversa inteira. */
export interface Post extends PostResumo {
  lista: Resposta[];
}

/** GET /api/portal/comunidade/mural. cursor: o "antes" da próxima página (nulo no fim). */
export interface Mural {
  posts: PostResumo[];
  emAlta: PostResumo[];
  cursor: string | null;
}

export interface MeuPerfilNaComunidade {
  linha: string | null;
  sobre: string | null;
  temas: string[];
  trajetoria: Cargo[];
  momento: Momento | null;
  mostrarCertificados: boolean;
}

/** GET /api/portal/comunidade (e a volta do POST /regras e do PUT /perfil). */
export interface InicioDaComunidade {
  comunidade: {
    chave: string;
    titulo: string;
    quemLe: string;
    lideres: number | null;
    /** Nulo com menos de 5. */
    ativos: number | null;
    regras: string[];
    /** O que não pode, um a um, e o que acontece com quem faz. Um servidor de antes não manda. */
    proibido?: string[];
    consequencias?: string;
  };
  /** Nulo na conta da equipe. */
  voce: Membro | null;
  aceitouRegras: boolean;
  somenteLeitura: boolean;
  conteudosQueSigo: string[];
  sugestoesDispensadas: string[];
  meuPerfil: MeuPerfilNaComunidade | null;
  desde: string | null;
}

/** GET /api/portal/comunidade/lideres/{codigo}. certificados: nulo quando o líder os esconde (os seus você sempre vê). */
export interface PerfilDoLider {
  membro: Membro;
  desde: string;
  sobre: string | null;
  temas: string[];
  trajetoria: Cargo[];
  certificados: { conteudo: string; nome: string; emitidoEm: string }[] | null;
  conversas: PostResumo[];
  respostas: { post: PostResumo; resposta: Resposta }[];
}

/** GET /api/portal/comunidade/busca. */
export interface BuscaNaComunidade {
  lideres: Membro[];
  conversas: { post: PostResumo; trecho: string; respostaId: string | null }[];
  totais: { lideres: number; conversas: number };
}

/** GET /api/portal/comunidade/conteudos/{slug}: a roda de um conteúdo. */
export interface RodaDoConteudo {
  perguntaParaComecar: string | null;
  lideres: number | null;
  rostos: Membro[];
  conversas: number;
  semResposta: number;
}

// ------------------------------------------------------------------ perguntas das aulas

/** Uma dúvida que o mentor respondeu numa aula (sem o nome de quem perguntou), na página dele. */
export interface DuvidaRespondida {
  id: string;
  pergunta: string;
  resposta: string;
  respondidaEm: string;
  /** Quantos líderes marcaram "Resolveu minha dúvida". */
  resolveu: number;
  /** O id do conteúdo e o da aula em que a pergunta está. */
  conteudo: string;
  conteudoNome: string;
  aula: string;
  aulaNome: string;
}

/** GET /api/portal/comunidade/mentores/{id}: o que a página do mentor tem além do catálogo. */
export interface PaginaDoMentor {
  /** O mentor entra na plataforma: dá para perguntar a ele. */
  responde: boolean;
  /** A página é de quem está vendo. */
  suaPagina: boolean;
  duvidas: DuvidaRespondida[];
  /** O perfil dele na comunidade (nulo: sem acesso, bloqueado ou denunciado por você, ou escondido). */
  perfil: PerfilDoLider | null;
}

/** Para quem é a pergunta: o mentor da aula (fica na aula, para todos) ou a equipe da plataforma (só você e ela veem). */
export type DestinoDaPergunta = 'MENTOR' | 'EQUIPE';
/** Quem vê o seu nome numa pergunta ao mentor. */
export type QuemVeONome = 'NINGUEM' | 'MENTOR' | 'TODOS';

/** Quem assina uma resposta: o mentor (com a foto) ou a equipe da plataforma. */
export interface Assinatura {
  tipo: 'MENTOR' | 'EQUIPE';
  nome: string;
  foto: string | null;
  foco: string | null;
  /** O id da página do mentor. */
  mentor: string | null;
}

export interface RespostaDaAula {
  id: string;
  texto: string;
  respondidaEm: string;
  autor: Assinatura;
  /** Quantos marcaram "Resolveu minha dúvida" (já conta com você, quando marquei). */
  resolveu: number;
  marquei: boolean;
}

/** Uma pergunta como a API manda. autor: quem perguntou, só quando a pessoa mostra o nome a todos. */
export interface PerguntaAoMentor {
  id: string;
  texto: string;
  criadoEm: string;
  /** O ponto do vídeo onde a dúvida surgiu, em segundos. */
  noVideo: number | null;
  euTambem: number;
  marquei: boolean;
  sua: boolean;
  resposta: RespostaDaAula | null;
  para: DestinoDaPergunta;
  /** Só você e quem responde veem (as perguntas à equipe). */
  particular: boolean;
  /** O mentor passou para a equipe (ou a equipe, para o mentor). */
  passada: boolean;
  /** A sua escolha (nula nas perguntas dos colegas). */
  quemVeONome: QuemVeONome | null;
  autor: Membro | null;
  /** O "Perguntar de novo", em ordem. */
  continuacoes: PerguntaAoMentor[];
}

/** GET /api/portal/comunidade/perguntas: as de uma aula. */
export interface PerguntasDaAula {
  perguntas: PerguntaAoMentor[];
  /** Um mentor deste conteúdo entra na plataforma (sem isso, a equipe responde por ele). */
  mentorResponde: boolean;
  /** Você ensina este conteúdo: as perguntas chegam na sua tela. */
  suaAula: boolean;
}

/** Uma pergunta sua, com a aula em que você a fez (nula nas feitas à equipe fora de uma aula, antes do Suporte). */
export interface MinhaPergunta extends PerguntaAoMentor {
  conteudo: string | null;
  aula: string | null;
  conteudoNome: string | null;
  aulaNome: string | null;
}

/** Uma pergunta ao mentor da aula. Falar com a equipe é no Suporte. */
export interface NovaPergunta {
  conteudo: string;
  aula: string;
  texto: string;
  noVideo: number | null;
  quemVeONome: QuemVeONome;
}

/** abertas: as sem resposta; respondidas: as dos últimos 90 dias. */
export type SituacaoDaFila = 'abertas' | 'respondidas';

export interface AulaDaFila {
  conteudo: string;
  conteudoNome: string;
  /** A posição da aula no conteúdo (0: ela saiu do conteúdo). */
  numero: number;
  nome: string;
  id: string;
}

export interface PerguntaNaFila {
  id: string;
  texto: string;
  criadoEm: string;
  noVideo: number | null;
  euTambem: number;
  /** Desde quando espera quem responde hoje. */
  chegouEm: string;
  /** Quem passou a pergunta adiante (nulo: ninguém). */
  passadaPor: string | null;
  /** Quem perguntou, só quando o mentor pode saber. */
  autor: { nome: string; email: string | null; codigo: string } | null;
  /** O que já foi perguntado e respondido na mesma conversa. */
  antes: { pergunta: string; criadoEm: string; resposta: string | null; autor: Assinatura | null }[];
}

/** As perguntas de uma aula na tela do mentor: sem resposta, ou as que uma resposta cobriu. */
export interface ItemDaFila {
  aula: AulaDaFila | null;
  perguntas: PerguntaNaFila[];
  resposta: {
    id: string;
    texto: string;
    respondidaEm: string;
    editadaEm: string | null;
    autor: Assinatura;
    resolveu: number;
    podeCorrigir: boolean;
  } | null;
  daEquipe: boolean;
  particular: boolean;
}

/** GET /api/portal/mentor/perguntas. */
export interface FilaDoMentor {
  itens: ItemDaFila[];
  conteudos: { id: string; nome: string; esperando: number }[];
  /** Todas as sem resposta dos conteúdos dele (sem o filtro). */
  esperando: number;
}

export type AvisoPorEmail = 'NA_HORA' | 'UMA_VEZ_POR_DIA' | 'DESLIGADO';

// ------------------------------------------------------------------ certificados, perfil, jornada

/** Um certificado ganho. Sem código, ainda não foi aberto: ele nasce na primeira vez que a pessoa abre. */
export interface CertificadoDaPessoa {
  conteudo: string;
  nome: string;
  categoria: string;
  codigo: string | null;
  concluidoEm: string;
  /** A carga horária em minutos (0: o conteúdo não tinha a duração). */
  minutos: number;
  avaliado: boolean;
}

/** Um módulo em que falta a nota 7,0. melhorEmDecimos: 75 é 7,5; nula, ainda não fez a avaliação. */
export interface FaltaDoCertificado {
  modulo: number;
  nome: string;
  melhorEmDecimos: number | null;
}

export interface CertificadoPendente {
  conteudo: string;
  nome: string;
  categoria: string;
  faltam: FaltaDoCertificado[];
}

/** GET /api/portal/certificados (o mesmo formato do site). */
export interface Certificados {
  nome: string;
  certificados: CertificadoDaPessoa[];
  pendentes: CertificadoPendente[];
}

/** O Meu perfil. whatsapp: "(11) 98765-4321" ou vazio. */
export interface Perfil {
  nome: string;
  email: string;
  whatsapp: string;
  whatsappSugerido: boolean;
  foto: { pequena: string; grande: string } | null;
}

export interface PerfilSalvo {
  perfil: Perfil;
  pessoa: Pessoa;
}

/** GET /api/portal/jornada: o uso da própria pessoa, as notas, o diagnóstico e as indicações. */
export interface JornadaDoServidor {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
  desde: string | null;
  conteudos: string[];
  /** [dias atrás, hora, segundos assistidos, 1 no celular ou 0 no computador, índice do conteúdo]. */
  horas: number[][];
  visitas: number[][];
  notas: NotaDoServidor[];
  diagnostico: DiagnosticoDaJornada | null;
  medidas: { em: string; pontuacao: number; faixa: string }[];
  indicacoes: { conteudo: string; em: string }[];
}

export interface NotaDoServidor {
  conteudo: string;
  modulo: number;
  numero: number;
  em: string;
  acertos: number;
  total: number;
  segundos: number;
}

export interface DiagnosticoDaJornada {
  id: string;
  concluidoEm: string;
  pontuacao: number;
  faixa: string;
  faixaTitulo: string;
  faixaResumo: string;
  faixaMinima: number;
  faixaMaxima: number;
  dimensoes: { codigo: string; nome: string; descricao: string; pontuacao: number }[];
}

/** POST /api/portal/tentativas: a nota que o servidor deu (ele corrige; o app não sabe o gabarito). */
export interface ResultadoDaTentativa {
  acertos: number;
  total: number;
  numero: number;
}

// ------------------------------------------------------------------ Loja

export type EntregaDaLoja = 'na-hora' | 'agendado' | 'fisico';
export type EscolhaDaLoja = 'pergunta' | 'turma' | 'destinatario' | 'dedicatoria';
export type SituacaoDoBloqueio = 'em-breve' | 'esgotado' | 'limite' | 'consulta';

/** As fotos já recortadas em 4:3, assinadas por 7 dias: src com 480 px, srcset com 480 e 1.200. */
export interface FotoDaLoja {
  legenda: string;
  src: string;
  srcset: string;
}

/** Uma data de um encontro ao vivo, com as vagas. */
export interface OpcaoDaLoja {
  id: string;
  /** "quinta, 14 de janeiro, às 19h", no horário de Brasília. */
  rotulo: string;
  detalhe: string | null;
  /** Vagas que restam (só vem quando é escassez de verdade: 5 ou menos). */
  restam: number | null;
  inicio: string;
  fim: string;
  /** Faltam menos de 2 dias: quem pedir esta data agora já não consegue cancelar. */
  semCancelar: boolean;
}

export interface ItemDaLoja {
  /** O slug. */
  id: string;
  nome: string;
  resumo: string;
  preco: number;
  icone: string;
  entrega: EntregaDaLoja;
  recebe: string[];
  quando: string;
  quem: string;
  limite: string | null;
  cancelamento: string;
  etapas: string[];
  /** Até qual etapa dá para cancelar (-1: nunca). */
  cancelaAte: number;
  aprovacao: boolean;
  escolha: EscolhaDaLoja | null;
  /** As datas com vaga, da mais perto para a mais longe (só nos encontros ao vivo). */
  opcoes: OpcaoDaLoja[];
  /** As próximas datas que já encheram. */
  esgotadas: OpcaoDaLoja[];
  /** Os minutos de um encontro (nulo: o item não é um encontro). */
  duracao: number | null;
  /** Quando é o encontro em que você já tem vaga. */
  minhaVaga: string | null;
  novo: boolean;
  fotos: FotoDaLoja[];
  edicao: { total: number; restam: number; periodo: string } | null;
  trocas: number;
  bloqueio: { situacao: SituacaoDoBloqueio; titulo: string; texto: string } | null;
}

export interface EnderecoDeEntrega {
  nome: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface MovimentoDosCreditos {
  id: string;
  quando: string;
  tipo: 'ganho' | 'boas-vindas' | 'troca' | 'devolucao' | 'ajuste';
  /** Com sinal: + entra, - sai. */
  valor: number;
  titulo: string;
  detalhe: string | null;
  pedido: string | null;
}

/** GET /api/portal/loja. trocas: a chave dos pedidos (ligadas, ou o motivo de estarem desligadas). */
export interface Loja {
  trocas: { ligadas: boolean; motivo: 'geral' | 'equipe' | 'mentor' | null };
  /** Já sem o que está reservado em pedidos. */
  saldo: number;
  reservado: number;
  noMes: number;
  mes: string;
  porSemana: number | null;
  /** O slug do item da meta. */
  meta: string | null;
  emAndamento: number;
  boasVindas: MovimentoDosCreditos | null;
  endereco: EnderecoDeEntrega | null;
  /** Os slugs com o "Avise-me" ligado. */
  avisos: string[];
  trocasNoMes: number;
  limiteDoMes: number;
  /** Do mais barato ao mais caro. */
  itens: ItemDaLoja[];
  /** O pedido do seu encontro mais perto. */
  proximoEncontro: PedidoDaLoja | null;
}

export type SituacaoDoPedido = 'aberto' | 'concluido' | 'cancelado' | 'recusado';

/** O encontro ao vivo de um pedido em andamento. */
export interface EncontroDaLoja {
  inicio: string;
  fim: string;
  /** "quinta, 14 de janeiro, às 19h", no horário de Brasília. */
  quando: string;
  /** A data de antes, se a equipe mudou. */
  antes: string | null;
  /** O link da sala (de um dia antes até uma hora depois do fim). */
  sala: string | null;
  /** A sala já deveria estar no ar, e a equipe ainda não pôs o link. */
  semLink: boolean;
  /** Até quando dá para cancelar a vaga. */
  cancelaAte: string;
  /** O arquivo de agenda (Apple, Outlook e outras), que abre sem senha. */
  agenda: string;
  /** O Google Agenda com tudo preenchido. */
  google: string;
  /** O que você escreveu que quer levar. */
  levar: string | null;
}

export interface PedidoDaLoja {
  numero: string;
  item: string | null;
  nome: string;
  icone: string;
  preco: number;
  feitoEm: string;
  etapa: number;
  etapas: string[];
  datas: (string | null)[];
  previsto: string | null;
  cancelado: string | null;
  situacao: SituacaoDoPedido;
  detalhe: string | null;
  rastreio: string | null;
  reservado: boolean;
  podeCancelar: boolean;
  link: string | null;
  motivo: string | null;
  exemplar: number | null;
  sala: string | null;
  /** O encontro ao vivo, enquanto o pedido está em andamento. */
  encontro: EncontroDaLoja | null;
}

/** POST /api/portal/loja/trocas e o cancelar: o pedido e o saldo depois dele. */
export interface PedidoFeito {
  pedido: PedidoDaLoja;
  saldo: number;
}

/**
 * O corpo do POST /api/portal/loja/trocas (texto: a pergunta, o que você quer levar ao encontro, o nome da dedicatória ou o e-mail de
 * quem recebe).
 */
export interface NovoPedido {
  item: string;
  opcao: number | null;
  texto: string | null;
  comDedicatoria: boolean | null;
  semNome: boolean | null;
  endereco: EnderecoDeEntrega | null;
  guardarEndereco: boolean;
}

export interface ExtratoDaLoja {
  saldo: number;
  movimentos: MovimentoDosCreditos[];
}

// ------------------------------------------------------------------ o plano

export interface PlanoDoPortal {
  codigo: string;
  nome: string;
  frase: string;
  beneficios: string[];
}

/** Um jeito de pagar. O preço que a tela mostra é o da loja do celular (api/compras.ts): este é o cadastrado no painel. */
export interface PrecoDoPlano {
  id: number;
  periodo: Periodo;
  centavos: number;
  /** "R$ 49,90 por mês". */
  texto: string;
  /** "Renova todo mês, até você cancelar na App Store.": vai ao lado do botão. */
  autorizacao: string;
  /** O nome do produto na loja. */
  produto: string | null;
}

export interface MeuPlano {
  nome: string;
  completo: boolean;
  motivo: MotivoDoPlano;
  ate: string | null;
  podeAssinar: boolean;
  /** Ela já pagou, e quem recebe segura o pagamento para conferir: não precisa pagar de novo. */
  emAnalise?: boolean;
  assinatura: MinhaAssinatura | null;
}

export interface MinhaAssinatura {
  codigo: string;
  estado: EstadoDaAssinatura;
  periodo: Periodo;
  /** O que ela paga ("R$ 49,90 por mês"). */
  preco: string;
  /** "Visa, final 1234" (nulo: quem recebe o pagamento não disse). */
  pagamento: string | null;
  comecouEm: string | null;
  valeAte: string | null;
  /** Até quando os conteúdos ficam abertos numa assinatura em atraso ou cancelada. */
  abreAte: string | null;
  renova: boolean;
  /** O último instante para desistir com o dinheiro de volta (nulo: passou). */
  desisteAte: string | null;
  /** Quanto volta se ela desistir agora, "R$ 49,90" (nulo: passou). */
  devolucao?: string | null;
  podeCancelar: boolean;
  podeVoltar: boolean;
  cobrancas: CobrancaDoPlano[];
  /** Assinou pelo app: quem cobra é a loja do celular (nulo: assinou no site). */
  loja: AssinaturaNaLoja | null;
}

export interface AssinaturaNaLoja {
  codigo: 'apple' | 'google';
  nome: string;
  /** "na App Store", "no Google Play". */
  onde: string;
  /** A página em que a pessoa troca a forma de pagamento, cancela e volta a renovar. */
  gerenciar: string;
  /** Onde ela pede o dinheiro de volta (nulo: por aqui mesmo, em até 7 dias). */
  pedirDeVolta: string | null;
  produto: string;
}

export interface CobrancaDoPlano {
  em: string;
  /** O dia em que ela venceria, quando foi paga antes dele, como na troca do cartão (nulo: paga no dia). */
  venceria?: string | null;
  valor: string;
  estado: EstadoDaCobranca;
}

/** GET /api/portal/planos?loja=: os planos e a venda pela loja deste celular. O servidor também manda o que é do site, e o app não usa. */
export interface PaginaDosPlanos {
  situacao: SituacaoDaVenda;
  gratuito: PlanoDoPortal;
  pago: PlanoDoPortal;
  /** Vazia: ainda não dá para assinar por esta loja. */
  precos: PrecoDoPlano[];
  conteudos: { abertos: number; exclusivos: number };
  meu: MeuPlano;
  /** Pediu para saber quando der para assinar. */
  querSaber: boolean;
}

/** O que a loja confirmou de uma compra (POST …/comprovante). */
export interface Comprovado {
  situacao: 'VALENDO' | 'ESPERANDO' | 'DE_OUTRA_CONTA' | 'ACABOU' | 'DESCONHECIDA';
  /** O conteúdo que levou a pessoa a assinar. */
  conteudo: string | null;
  meu: MeuPlano;
}

/** O pedido foi feito. protocolo: o número que comprova. */
export interface FeitoNoPlano {
  protocolo: string;
  meu: MeuPlano;
}
