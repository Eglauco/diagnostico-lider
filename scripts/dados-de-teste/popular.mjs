#!/usr/bin/env node
/**
 * Dados de teste da aba Desenvolvimento do painel: a empresa
 * "Vale Norte Logística (teste)", com 60 líderes fictícios, o diagnóstico de cada um, a conta no
 * Portal do Líder e 13 semanas de uso: o tempo assistido hora a hora e aula a aula (com as aulas que mais
 * reveem), as visitas, onde cada um parou
 * em cada conteúdo, as tentativas das avaliações dos módulos (com as que refez), as curtidas e as
 * indicações do gestor. Cinco
 * veteranos já usavam o portal antes do diagnóstico (há mais de um ano; um deles, há mais de dois), com
 * férias e meses mais fortes e mais fracos, para a aba Ritmo de estudo mostrar o mês, o semestre e o ano.
 *
 * As datas são relativas a hoje (o uso termina ontem): rodar de novo apaga a empresa de teste e cria
 * tudo outra vez. Os e-mails são @valenorte.example (não existem) e a empresa não tem gestor nem prazo,
 * então nenhum e-mail automático sai para ela. Com --producao, os dados vão para o banco do Railway
 * (pelo railway ssh no serviço Postgres), para o cliente testar o produto cheio; as senhas vão para
 * acesso-de-teste-producao.txt (também fora do git), e as do banco local continuam as mesmas.
 *
 * Para ver a Minha jornada cheia, entre no portal como Clara Vasconcelos, a líder de demonstração (mais
 * de um ano de portal, a meta da semana, pausas, horário de estudo, três diagnósticos, avaliações
 * refeitas, certificados e indicações), ou como um dos que chegaram agora (os primeiros passos). As duas
 * contas têm senha de verdade, sorteada a cada vez e guardada em scripts/dados-de-teste/acesso-de-teste.txt
 * (fora do git).
 *
 *   node scripts/dados-de-teste/popular.mjs --seu-email voce@exemplo.com   cria (ou recria)
 *   node scripts/dados-de-teste/popular.mjs --limpar                       só apaga
 *   node scripts/dados-de-teste/popular.mjs --sql [--seu-email ...]        mostra o SQL, sem rodar
 *   node scripts/dados-de-teste/popular.mjs --producao [--limpar|--sql]   o mesmo, no banco de produção
 *
 * --seu-email (opcional): você entra como um dos líderes da empresa. A aba mostra o uso de verdade da
 * sua conta do portal (o script não mexe nela) e o gestor deixa duas indicações para você.
 *
 * O banco: localhost:5432/diagnostico_lider (postgres/root), ou PGHOST, PGPORT, PGDATABASE, PGUSER e
 * PGPASSWORD. O psql: o da instalação do PostgreSQL no Windows, o do PATH ou o da variável PSQL.
 */
import { spawnSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes, randomInt } from 'node:crypto';
import { existsSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// =================================================================== o que o script cria

const EMPRESA = 'Vale Norte Logística (teste)';
const CODIGO = 'valenorte';
const DOMINIO = 'valenorte.example';
const QUEM_INDICA = `pessoas@${DOMINIO}`;
const FUSO = 'America/Sao_Paulo';
const HORA = 3600;
/** Nenhuma sessão passa disto (23h50): o dia não vira. */
const FIM_DO_DIA = 23 * HORA + 50 * 60;

const CARGOS = [
  ['Líder de turno', 14],
  ['Supervisor', 16],
  ['Coordenador', 14],
  ['Gerente', 11],
  ['Diretor', 5],
];
const TEMPOS_NO_CARGO = [
  ['MENOS_DE_1', 15],
  ['DE_1_A_2', 30],
  ['DE_3_A_5', 35],
  ['MAIS_DE_5', 20],
];

/** Os líderes fictícios (o e-mail sai do primeiro e do último nome). */
const NOMES = [
  'Ana Beatriz Moura', 'Bruno Cavalcanti', 'Carla Mendes', 'Daniel Fontes', 'Eduarda Lins', 'Fábio Teixeira',
  'Gabriela Nóbrega', 'Henrique Saldanha', 'Isabela Prado', 'João Victor Arruda', 'Karina Bastos', 'Leonardo Quintela',
  'Mariana Esteves', 'Nicolas Barreto', 'Olívia Sampaio', 'Paulo Henrique Dias', 'Raquel Siqueira', 'Rafael Godoy',
  'Sabrina Toledo', 'Tiago Monteiro', 'Vanessa Paiva', 'Vinícius Amaral', 'Wesley Carvalho', 'Yasmin Coutinho',
  'Alexandre Peixoto', 'Bianca Furtado', 'Caio Lacerda', 'Débora Antunes', 'Elias Cordeiro', 'Fernanda Viana',
  'Gustavo Rezende', 'Helena Bittencourt', 'Igor Magalhães', 'Juliana Falcão', 'Kleber Rangel', 'Larissa Aguiar',
  'Marcelo Brandão', 'Natália Guimarães', 'Otávio Pimentel', 'Priscila Moraes', 'Renato Vilela', 'Simone Cardoso',
  'Thiago Albuquerque', 'Valéria Couto', 'Wagner Leal', 'Aline Medeiros', 'Bernardo Seixas', 'Cíntia Matos',
  'Diego Fragoso', 'Elaine Macedo', 'Felipe Barros', 'Gisele Tavares', 'Hugo Damasceno', 'Ingrid Valadares',
  'Jorge Batista', 'Lívia Assunção', 'Maurício Sales', 'Nádia Figueiredo', 'Rodrigo Pacheco', 'Tatiana Dutra',
];

/** Quantos líderes de cada jeito no portal. */
const PERFIS = [
  ['SEM_CONTA', 6],
  ['NUNCA_ASSISTIU', 2],
  ['PAROU', 6],
  ['DESACELEROU', 8],
  ['EM_RITMO', 18],
  ['ACELERANDO', 9],
  ['CHEGOU_AGORA', 3],
];
/** A situação que a aba calcula para cada perfil (as regras de situacaoPeloUso, no front). */
const SITUACAO_ESPERADA = {
  SEM_CONTA: 'SEM_CONTA',
  NUNCA_ASSISTIU: 'PAROU',
  PAROU: 'PAROU',
  DESACELEROU: 'DESACELEROU',
  EM_RITMO: 'EM_RITMO',
  ACELERANDO: 'ACELERANDO',
  CHEGOU_AGORA: 'ACELERANDO',
};

/** Quem ainda não respondeu o diagnóstico. */
const SEM_RESPOSTA = [
  ['NAO_ABRIU', 3],
  ['ABRIU', 3],
  ['COMECOU', 2],
];

/** As indicações do gestor: o conteúdo, há quantos dias e para quantos líderes. */
const INDICACOES = [
  { conteudo: 'conversas-dificeis', ha: 34, lideres: 6 },
  { conteudo: 'feedback-que-move', ha: 19, lideres: 4 },
  { conteudo: 'a-curva-da-carreira', ha: 9, lideres: 5 },
  { conteudo: 'visibilidade-sem-vaidade', ha: 3, lideres: 3 },
];
/** As suas (com --seu-email): aparecem na fileira "Indicados pelo seu gestor" do portal. */
const SUAS_INDICACOES = [
  { conteudo: 'feedback-que-move', ha: 5 },
  { conteudo: 'a-curva-da-carreira', ha: 2 },
];

/** O quanto cada conteúdo atrai (os que não estão aqui valem 3). */
const POPULARIDADE = {
  'conversas-dificeis': 9,
  'agenda-de-lider': 8,
  'destrave-sua-carreira': 7,
  'feedback-que-move': 6,
  'liderar-a-distancia': 5,
  'do-tecnico-ao-gestor': 5,
  'visibilidade-sem-vaidade': 4,
  'fora-do-plato': 4,
  'reunioes-que-resolvem': 4,
  'decisoes-sob-pressao': 2,
  'cultura-de-alta-performance': 2,
  'a-curva-da-carreira': 9,
  'por-que-bons-lideres-param': 7,
  'o-preco-do-silencio': 6,
  'lideranca-na-era-da-ia': 6,
};
/** Os conteúdos que pesam mais para quem foi pior numa dimensão do diagnóstico. */
const FOCO_DA_DIMENSAO = {
  DIRECAO: ['destrave-sua-carreira', 'fora-do-plato', 'primeiros-90-dias', 'decisoes-sob-pressao', 'a-curva-da-carreira', 'carreira-nao-e-escada'],
  DESENVOLVIMENTO: ['lider-que-forma-lideres', 'feedback-que-move', 'do-tecnico-ao-gestor', 'cultura-de-alta-performance', 'equipes-que-confiam', 'energia-para-liderar'],
  VISIBILIDADE: ['visibilidade-sem-vaidade', 'influencia-sem-cargo', 'conversas-dificeis', 'reunioes-que-resolvem', 'por-que-bons-lideres-param', 'gestao-para-cima'],
};

/** Quando cada um costuma assistir: a janela de início (segundos do dia), o celular e o fim de semana. */
const HABITOS = {
  manha: { de: 6 * HORA + 20 * 60, ate: 8 * HORA + 40 * 60, celular: 0.85, fimDeSemana: 0.4 },
  almoco: { de: 12 * HORA, ate: 13 * HORA + 30 * 60, celular: 0.65, fimDeSemana: 0.3 },
  tarde: { de: 14 * HORA, ate: 17 * HORA + 30 * 60, celular: 0.15, fimDeSemana: 0.15 },
  noite: { de: 19 * HORA + 30 * 60, ate: 22 * HORA + 40 * 60, celular: 0.55, fimDeSemana: 1 },
};

/**
 * A líder de demonstração, para ver a Minha jornada cheia (e a mesma pessoa no Desenvolvimento do painel): mais
 * de um ano de portal, a meta da semana trocada, as pausas do fim de ano e de julho, o horário de
 * estudo, umas semanas abaixo da meta, três diagnósticos (de Travada a Ascensão), avaliações refeitas,
 * certificados emitidos, ganhos e pendentes, indicações, Minha lista e curtidas.
 */
const DEMO = {
  nome: 'Clara Vasconcelos',
  cargo: 'Gerente',
  tempo: 'DE_3_A_5',
  whatsapp: '5500902000001',
  /** Criou o acesso ao portal dois dias depois do primeiro diagnóstico, às 21h05. */
  contaHa: 400,
  contaAs: 21 * HORA + 5 * 60,
  /**
   * Os diagnósticos: há quantos dias, a que horas, a pontuação perto de qual (de 0 a 100) e se foi pelo
   * link da empresa (os outros, pelo link aberto: a palestra em que conheceu o portal e a volta seis meses
   * depois). A visibilidade continua a dimensão mais baixa: é o foco das sugestões e da indicação mais nova.
   */
  diagnosticos: [
    { ha: 402, as: 20 * HORA + 12 * 60, alvo: 33 },
    { ha: 214, as: 7 * HORA + 52 * 60, alvo: 56 },
    { ha: 95, as: 7 * HORA + 48 * 60, alvo: 78, daEmpresa: true },
  ],
  fraca: 'VISIBILIDADE',
  /** As indicações do gestor (vai: começou a ver depois de receber; a mais nova, ainda não). */
  indicacoes: [
    { conteudo: 'conversas-dificeis', ha: 34, vai: true },
    { conteudo: 'feedback-que-move', ha: 19, vai: true },
    { conteudo: 'a-curva-da-carreira', ha: 9, vai: true },
    { conteudo: 'visibilidade-sem-vaidade', ha: 3, vai: false },
  ],
  /**
   * Ela não começa estes sozinha, para sobrar o que ver: um indicado, a lista, um que nunca abriu e um que
   * provou numa sessão há 40 dias e largou no meio (fica em andamento, atrás do que está vendo agora).
   */
  reservados: [
    'visibilidade-sem-vaidade',
    'a-curva-da-carreira',
    'decisoes-sob-pressao',
    'lideranca-na-era-da-ia',
    'pedir-ajuda-e-estrategia',
    'do-tecnico-ao-gestor',
  ],
  provou: { conteudo: 'do-tecnico-ao-gestor', ha: 40 },
  /** Minha lista: dois que ainda não começou (e o conteúdo parado há mais tempo, se houver). */
  lista: ['decisoes-sob-pressao', 'lideranca-na-era-da-ia'],
  /** A meta da semana: 15 minutos ao criar o acesso e 30 a partir da 14ª semana. */
  metas: [
    { semana: 0, minutos: 15 },
    { semana: 13, minutos: 30 },
  ],
  /** O horário de estudo (0: segunda), combinado há 26 semanas: segunda e quarta, às 7h30, 20 minutos. */
  horario: { dias: [0, 2], hora: '07:30', minutos: 20 },
  horarioHaSemanas: 26,
  /**
   * As pausas declaradas: as férias (duas semanas a partir da segunda-feira que cai entre estes dias, as
   * mais recentes) e uma semana de folga há 6 semanas, que aparece no gráfico das últimas 12 semanas.
   */
  pausas: [
    { entre: ['12-18', '12-24'], semanas: 2 },
    { entre: ['07-06', '07-12'], semanas: 2 },
    { ha: 6, semanas: 1 },
  ],
  /** Os avisos que ela já fechou: o de que a empresa acompanha o uso (está no portal há mais de um ano). */
  avisos: ['uso'],
};
/** O código do certificado: o alfabeto e o tamanho de CertificadosDoPortal. */
const ALFABETO_DO_CERTIFICADO = '23456789BCDFGHJKMNPQRSTVWXZ';
/** --producao: o banco do Railway, pelo railway ssh no serviço Postgres (o projeto pode vir de RAILWAY_PROJETO). */
const PRODUCAO = process.argv.includes('--producao');
const RAILWAY = { projeto: process.env.RAILWAY_PROJETO ?? '81753154-adda-4a24-9a6a-085b73a993cd', ambiente: 'production', servico: 'Postgres' };
/** Onde a líder de demonstração entra. */
const ENDERECO = PRODUCAO ? 'https://diagnostico-lider-production.up.railway.app' : 'http://localhost:4200';
/** As senhas de verdade das contas de teste (fora do git): rodar de novo troca as senhas. Produção tem o arquivo dela. */
const ACESSO = join(dirname(fileURLToPath(import.meta.url)), PRODUCAO ? 'acesso-de-teste-producao.txt' : 'acesso-de-teste.txt');

// =================================================================== argumentos e banco

const args = process.argv.slice(2);
function opcao(nome) {
  const i = args.findIndex((a) => a === nome || a.startsWith(`${nome}=`));
  if (i < 0) return null;
  return args[i].includes('=') ? args[i].slice(args[i].indexOf('=') + 1) : (args[i + 1] ?? '');
}
const SO_LIMPAR = args.includes('--limpar');
const SO_SQL = args.includes('--sql');
const SEU_EMAIL = (opcao('--seu-email') ?? '').trim().toLowerCase() || null;
if (SEU_EMAIL && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(SEU_EMAIL)) sair(`E-mail inválido em --seu-email: ${SEU_EMAIL}`);
// Em produção, a conta de uma pessoa de verdade não entra nos dados de teste (nem ganha indicações).
if (PRODUCAO && SEU_EMAIL) sair('Em produção, sem --seu-email: os dados de teste não usam contas de verdade.');

function acharPsql() {
  if (process.env.PSQL) return process.env.PSQL;
  const base = 'C:\\Program Files\\PostgreSQL';
  if (existsSync(base)) {
    const versoes = readdirSync(base)
      .filter((v) => existsSync(join(base, v, 'bin', 'psql.exe')))
      .sort((a, b) => Number.parseFloat(b) - Number.parseFloat(a));
    if (versoes.length) return join(base, versoes[0], 'bin', 'psql.exe');
  }
  return 'psql';
}
const PSQL = acharPsql();
const AMBIENTE = {
  ...process.env,
  PGHOST: process.env.PGHOST ?? 'localhost',
  PGPORT: process.env.PGPORT ?? '5432',
  PGDATABASE: process.env.PGDATABASE ?? 'diagnostico_lider',
  PGUSER: process.env.PGUSER ?? 'postgres',
  PGPASSWORD: process.env.PGPASSWORD ?? 'root',
  PGCLIENTENCODING: 'UTF8',
};

function sair(mensagem) {
  process.stderr.write(`${mensagem}\n`);
  process.exit(1);
}

/** O CLI do Railway: o railway.exe que o npm instala (o "railway" do PATH é um atalho .cmd, que o spawn não roda). */
function acharRailway() {
  if (process.env.RAILWAY) return process.env.RAILWAY;
  const global = join(dirname(process.execPath), 'node_modules', '@railway', 'cli', 'bin', 'railway.exe');
  return existsSync(global) ? global : 'railway';
}

/**
 * Roda o SQL no psql (numa transação, parando no primeiro erro) e devolve a saída. Em produção, o psql é o
 * do contêiner do Postgres (o railway ssh devolve o código de saída dele, e o aviso da chave SSH vai para o
 * stderr); o SQL vai pela entrada padrão, sem limite de tamanho.
 */
function psql(sql, { consulta = false } = {}) {
  const opcoes = ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...(consulta ? ['-A', '-t'] : []), '-f', '-'];
  const [comando, argumentos, entrada] = PRODUCAO
    ? [
        acharRailway(),
        ['ssh', '-p', RAILWAY.projeto, '-e', RAILWAY.ambiente, '-s', RAILWAY.servico, '--', 'psql', '-h', 'localhost', ...opcoes],
        `set client_encoding = 'UTF8';\n${sql}`,
      ]
    : [PSQL, opcoes, sql];
  const r = spawnSync(comando, argumentos, {
    input: entrada,
    env: AMBIENTE,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (r.error) sair(`Não deu para rodar o psql (${comando}): ${r.error.message}`);
  if (r.status !== 0) sair(`O psql parou com erro:\n${r.stderr}`);
  return r.stdout;
}
const consultar = (sql) => JSON.parse(psql(sql, { consulta: true }).trim() || 'null');

// =================================================================== SQL

const texto = (s) => (s === null || s === undefined ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const em = (d, s) => `pg_temp.em(${d}, ${Math.round(s)})`;
const ms = (d, s) => `pg_temp.ms(${d}, ${Math.round(s)})`;

/** Um insert por blocos de linhas: "insert ... select ... from (values" + linhas + ") v(...) ...". */
function inserir(antes, linhas, depois) {
  const blocos = [];
  for (let i = 0; i < linhas.length; i += 400) {
    blocos.push(`${antes}\n${linhas.slice(i, i + 400).map((l) => `  (${l.join(', ')})`).join(',\n')}\n${depois};`);
  }
  return blocos.join('\n\n');
}

/** Apaga a empresa de teste e tudo dela, inclusive as contas do portal @valenorte.example. */
const LIMPAR = `
do $$
declare
  emp bigint;
begin
  delete from portal_conta where email like '%@${DOMINIO}';
  delete from portal_codigo where email like '%@${DOMINIO}';
  -- as indicações não guardam mais a empresa (V50): saem pelo e-mail
  delete from portal_indicacao where lower(email) like '%@${DOMINIO}';
  -- os diagnósticos pelo link aberto (os da líder de demonstração): não são da empresa
  delete from diagnostico where empresa_id is null and lower(email) like '%@${DOMINIO}';
  select id into emp from empresa where lower(nome) = lower(${texto(EMPRESA)});
  if emp is null then
    return;
  end if;
  delete from palco_resposta where palco_id in (select id from palco where empresa_id = emp);
  delete from palco where empresa_id = emp;
  delete from convite where campanha_id in (select id from campanha where empresa_id = emp);
  update diagnostico set substituido_por = null
   where substituido_por in (select id from diagnostico where empresa_id = emp or campanha_id in (select id from campanha where empresa_id = emp));
  delete from diagnostico where empresa_id = emp or campanha_id in (select id from campanha where empresa_id = emp);
  delete from campanha where empresa_id = emp;
  delete from empresa where id = emp;
end $$;
`;

const FUNCOES = `
-- "d dias atrás, s segundos depois da meia-noite" no horário de Brasília (o dia de hoje é o 0).
create function pg_temp.em(dias int, segundos int) returns timestamptz language sql stable as $$
  select ((date_trunc('day', now() at time zone '${FUSO}') - make_interval(days => dias) + make_interval(secs => segundos)) at time zone '${FUSO}')
$$;
create function pg_temp.ms(dias int, segundos int) returns bigint language sql stable as $$
  select (extract(epoch from pg_temp.em(dias, segundos)) * 1000)::bigint
$$;
`;

if (SO_LIMPAR) {
  psql(`begin;\n${LIMPAR}\ncommit;\n`);
  if (existsSync(ACESSO)) unlinkSync(ACESSO);
  console.log(`Pronto: a empresa "${EMPRESA}" e as contas @${DOMINIO} foram apagadas.`);
  process.exit(0);
}

// =================================================================== o acaso (repetível)

function mulberry32(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let gerador = mulberry32(20261205);
const acaso = () => gerador();
/** Roda com outro acaso (repetível) e volta ao de antes: o que vem depois sai igual, com ou sem isto. */
function aParte(semente, fazer) {
  const antes = gerador;
  gerador = mulberry32(semente);
  try {
    return fazer();
  } finally {
    gerador = antes;
  }
}
/** O acaso das aulas revistas, à parte: com ele, o resto dos dados sai igual ao de antes de o portal gravar a aula. */
const revisao = mulberry32(20261208);
const entre = (min, max) => min + acaso() * (max - min);
const inteiro = (min, max) => Math.floor(entre(min, max + 1));
const chance = (p) => acaso() < p;
const umDe = (lista) => lista[Math.floor(acaso() * lista.length)];
function pesado(pares) {
  const total = pares.reduce((t, [, p]) => t + p, 0);
  let r = acaso() * total;
  for (const [valor, peso] of pares) {
    r -= peso;
    if (r < 0) return valor;
  }
  return pares.at(-1)[0];
}
function embaralhar(lista) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(acaso() * (i + 1));
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}
const repetir = (pares) => pares.flatMap(([valor, n]) => Array(n).fill(valor));
const hex = (n) => Array.from({ length: n }, () => Math.floor(acaso() * 16).toString(16)).join('');
function uuid() {
  const h = hex(32).split('');
  h[12] = '4';
  h[16] = '89ab'[Math.floor(acaso() * 4)];
  return `${h.slice(0, 8).join('')}-${h.slice(8, 12).join('')}-${h.slice(12, 16).join('')}-${h.slice(16, 20).join('')}-${h.slice(20).join('')}`;
}
const ALFANUMERICO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const BCRYPT = `./${ALFANUMERICO}`;
const sorteio = (alfabeto, n) => Array.from({ length: n }, () => alfabeto[Math.floor(acaso() * alfabeto.length)]).join('');
/** Um hash bcrypt válido de uma senha que ninguém sabe: a conta existe, mas não dá para entrar com ela. */
const senhaInutil = () => `{bcrypt}$2a$10$${sorteio(BCRYPT, 53)}`;

// =================================================================== o banco de hoje

const banco = consultar(`
select json_build_object(
  'conteudos', (select json_agg(json_build_object(
      'slug', c.slug,
      'palestra', exists(select 1 from conteudo_categoria k where k.id = c.categoria_id and k.slug = 'palestras'),
      'aulas', (select json_agg(json_build_array('a' || a.id, a.segundos) order by m.ordem, a.ordem)
                  from conteudo_modulo m join conteudo_aula a on a.modulo_id = m.id where m.conteudo_id = c.id),
      'modulos', (select json_agg(json_build_array(m.ordem,
                    (select count(*) from conteudo_aula a where a.modulo_id = m.id),
                    (select count(*) from conteudo_pergunta p where p.modulo_id = m.id),
                    (select coalesce(json_agg(json_build_array(p.id,
                        (select coalesce(json_agg(json_build_array(x.id, x.correta) order by x.ordem), '[]'::json)
                           from conteudo_alternativa x where x.pergunta_id = p.id)) order by p.ordem), '[]'::json)
                       from conteudo_pergunta p where p.modulo_id = m.id)) order by m.ordem)
                    from conteudo_modulo m where m.conteudo_id = c.id))
    order by c.id) from conteudo c where c.estado = 'PUBLICADO'),
  'versao', (select json_build_object('id', v.id, 'questionario', v.questionario_id)
               from questionario_versao v where v.questionario_id = 1 and v.status = 'PUBLICADA'),
  'perguntas', (select json_agg(json_build_object(
      'id', p.id, 'codigo', p.codigo, 'dimensao', p.dimensao_id, 'dimensaoCodigo', d.codigo,
      'opcoes', (select json_agg(json_build_object('id', o.id, 'pontos', o.pontos) order by o.ordem) from opcao o where o.pergunta_id = p.id))
    order by p.ordem)
      from pergunta p join dimensao d on d.id = p.dimensao_id
     where p.versao_id = (select id from questionario_versao where questionario_id = 1 and status = 'PUBLICADA')),
  'linkAberto', exists(select 1 from campanha where codigo = 'geral'),
  'faixas', (select json_agg(json_build_object('id', f.id, 'min', f.pontuacao_minima, 'max', f.pontuacao_maxima))
      from faixa_resultado f where f.versao_id = (select id from questionario_versao where questionario_id = 1 and status = 'PUBLICADA')),
  'voce', ${SEU_EMAIL ? `(select json_build_object(
      'nome', coalesce((select nome from portal_conta where email = ${texto(SEU_EMAIL)}),
                       (select d.nome from diagnostico d where lower(d.email) = ${texto(SEU_EMAIL)} order by d.concluido_em desc nulls last limit 1)),
      'temConta', exists(select 1 from portal_conta where email = ${texto(SEU_EMAIL)}),
      'pontos', (select json_object_agg(p.codigo, o.pontos)
                   from resposta r join pergunta p on p.id = r.pergunta_id join opcao o on o.id = r.opcao_id
                  where r.diagnostico_id = (select d.id from diagnostico d
                                             where lower(d.email) = ${texto(SEU_EMAIL)} and d.status = 'CONCLUIDO'
                                             order by d.concluido_em desc limit 1))))` : 'null'}
);
`);

if (!banco.versao) sair('Não achei a versão publicada do questionário principal.');
if (!banco.perguntas?.length || !banco.faixas?.length) sair('O questionário principal está sem perguntas ou sem faixas.');

/**
 * Os conteúdos publicados que têm vídeo (o tempo total vem das aulas). modulos: [número, quantas aulas,
 * quantas perguntas na avaliação, as perguntas: [id, [[id da alternativa, se é a certa], ...]]], na ordem.
 */
const CONTEUDOS = new Map(
  (banco.conteudos ?? [])
    .map((c) => ({ ...c, aulas: c.aulas ?? [], modulos: c.modulos ?? [], total: (c.aulas ?? []).reduce((t, [, s]) => t + s, 0) }))
    .filter((c) => c.total > 0)
    .map((c) => [c.slug, c]),
);
if (CONTEUDOS.size < 4) sair('O portal precisa de pelo menos 4 conteúdos publicados com aulas para gerar o uso.');
const existe = (slug) => CONTEUDOS.has(slug);

/** Hoje em Brasília (o dia 0) e o dia da semana de "d dias atrás" (0: domingo). */
const HOJE = new Date(
  `${new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())}T12:00:00Z`,
);
const diaDaSemana = (d) => new Date(HOJE.getTime() - d * 86_400_000).getUTCDay();
const fimDeSemana = (d) => [0, 6].includes(diaDaSemana(d));

// =================================================================== o diagnóstico

const PONTOS_POSSIVEIS = banco.perguntas.map((p) => p.opcoes.map((o) => o.pontos));

/** O índice de 0 a 100 (como a CalculadoraResultado): a pior resposta vale 0 e a melhor 100. */
function indice(pontos, possiveis) {
  const minimo = possiveis.reduce((t, ps) => t + Math.min(...ps), 0);
  const maximo = possiveis.reduce((t, ps) => t + Math.max(...ps), 0);
  if (maximo === minimo) return 100;
  const obtido = pontos.reduce((t, p) => t + p, 0);
  return Math.round(Math.min(100, Math.max(0, (100 * (obtido - minimo)) / (maximo - minimo))));
}
const faixaDe = (pontuacao) => banco.faixas.find((f) => pontuacao >= f.min && pontuacao <= f.max);

/** As respostas, a pontuação, a faixa e as dimensões; a faixa sorteada antes (1/4 travada, metade no platô). */
function diagnostico(pontosFixos = null) {
  const alvo = pesado([['TRAVADA', 25], ['PLATO', 50], ['ASCENSAO', 25]]);
  const ordenadas = [...banco.faixas].sort((a, b) => a.min - b.min);
  const faixaAlvo = { TRAVADA: ordenadas[0], PLATO: ordenadas[1] ?? ordenadas[0], ASCENSAO: ordenadas.at(-1) }[alvo];
  let pontos = pontosFixos;
  for (let t = 0; !pontos && t < 500; t++) {
    const tentativa = PONTOS_POSSIVEIS.map((ps) => umDe(ps));
    const p = indice(tentativa, PONTOS_POSSIVEIS);
    if (p >= faixaAlvo.min && p <= faixaAlvo.max) pontos = tentativa;
  }
  pontos ??= PONTOS_POSSIVEIS.map((ps) => umDe(ps));
  const pontuacao = indice(pontos, PONTOS_POSSIVEIS);
  const respostas = banco.perguntas.map((p, i) => ({ pergunta: p.id, opcao: p.opcoes.find((o) => o.pontos === pontos[i]).id }));
  // uma pergunta por dimensão no questionário de hoje, mas a conta junta as perguntas de cada uma
  const porDimensao = new Map();
  banco.perguntas.forEach((p, i) => {
    const d = porDimensao.get(p.dimensao) ?? { codigo: p.dimensaoCodigo, pontos: [], possiveis: [] };
    d.pontos.push(pontos[i]);
    d.possiveis.push(PONTOS_POSSIVEIS[i]);
    porDimensao.set(p.dimensao, d);
  });
  const dimensoes = [...porDimensao].map(([id, d]) => ({ id, codigo: d.codigo, pontuacao: indice(d.pontos, d.possiveis) }));
  const pior = Math.min(...dimensoes.map((d) => d.pontuacao));
  const fraca = umDe(dimensoes.filter((d) => d.pontuacao === pior)).codigo;
  return { pontuacao, faixa: faixaDe(pontuacao)?.id ?? null, respostas, dimensoes, fraca };
}

// =================================================================== os líderes

function emailDe(nome, usados) {
  const partes = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s+/);
  let base = `${partes[0]}.${partes.at(-1)}`;
  for (let n = 2; usados.has(base); n++) base = `${partes[0]}.${partes.at(-1)}${n}`;
  usados.add(base);
  return `${base}@${DOMINIO}`;
}

const tokens = new Set();
function token() {
  let t;
  do t = sorteio(ALFANUMERICO, 10);
  while (tokens.has(t));
  tokens.add(t);
  return t;
}

const usados = new Set();
const nomes = embaralhar([...NOMES]);
const perfis = embaralhar(repetir(PERFIS));
const pendentes = embaralhar(repetir(SEM_RESPOSTA));
if (nomes.length < perfis.length + pendentes.length) sair('Faltam nomes para tantos líderes.');

/** Dois que responderam tarde (entre 30 e 75 dias atrás) e dois que entraram no portal tarde. */
const lideres = [];
perfis.forEach((perfil, i) => {
  const nome = nomes[i];
  const d = diagnostico();
  const habito = pesado([['manha', 30], ['almoco', 20], ['tarde', 25], ['noite', 25]]);
  lideres.push({
    nome,
    email: emailDe(nome, usados),
    token: token(),
    cargo: pesado(CARGOS),
    tempo: pesado(TEMPOS_NO_CARGO),
    perfil,
    respondeu: true,
    diag: { ...d, id: uuid() },
    habito,
    outroHabito: pesado(Object.keys(HABITOS).filter((h) => h !== habito).map((h) => [h, 1])),
    sessaoMedia: entre(12, 32),
    whatsapp: `5500900${String(i + 1).padStart(6, '0')}`,
    foco: (FOCO_DA_DIMENSAO[d.fraca] ?? []).filter(existe),
    indicacoes: [],
  });
});
pendentes.forEach((situacao, j) => {
  const nome = nomes[perfis.length + j];
  lideres.push({
    nome,
    email: emailDe(nome, usados),
    token: token(),
    cargo: pesado(CARGOS),
    tempo: pesado(TEMPOS_NO_CARGO),
    perfil: null,
    respondeu: false,
    situacao,
    diag: situacao === 'COMECOU' ? { id: uuid(), respostas: diagnostico().respostas.slice(0, 1) } : null,
    whatsapp: `5500901${String(j + 1).padStart(6, '0')}`,
    indicacoes: [],
  });
});

const respondentes = lideres.filter((l) => l.respondeu);

// Quando cada um respondeu e entrou no portal (dias atrás) e, para quem parou, desde quando.
const tardios = new Set([
  ...embaralhar(respondentes.filter((l) => l.perfil === 'SEM_CONTA')).slice(0, 2),
  ...embaralhar(respondentes.filter((l) => l.perfil === 'EM_RITMO')).slice(0, 2),
]);
for (const l of respondentes) {
  if (tardios.has(l)) l.respondeuHa = l.perfil === 'SEM_CONTA' ? inteiro(30, 70) : inteiro(58, 75);
  else l.respondeuHa = pesado([[inteiro(95, 98), 4], [inteiro(91, 94), 3], [inteiro(86, 90), 2]]);
  l.respondeuAs = inteiro(7 * HORA + 30 * 60, 21 * HORA + 30 * 60);
  l.duracao = inteiro(150, 540);
  if (l.perfil === 'SEM_CONTA') continue;
  if (l.perfil === 'CHEGOU_AGORA') l.contaHa = inteiro(9, 20);
  else if (tardios.has(l)) l.contaHa = l.respondeuHa - inteiro(0, 2);
  else l.contaHa = l.respondeuHa - pesado([[0, 5], [inteiro(1, 3), 3], [inteiro(4, 6), 2]]);
  l.contaAs = l.contaHa === l.respondeuHa ? l.respondeuAs + l.duracao + inteiro(60, 900) : inteiro(7 * HORA, 22 * HORA);
  l.parouHa = l.perfil === 'PAROU' ? inteiro(23, Math.min(65, l.contaHa - 14)) : null;
  // minutos por semana: quem desacelerou vinha forte; quem chegou agora precisa de 1 hora em 2 semanas
  l.ritmo = l.perfil === 'DESACELEROU' ? entre(60, 120) : l.perfil === 'CHEGOU_AGORA' ? entre(60, 100) : entre(20, 90);
}

/** O peso de cada mês no uso antigo dos veteranos: menos nas festas e nas férias (dezembro, janeiro e julho). */
const SAZONALIDADE = [0.6, 0.85, 1.15, 1.1, 1.15, 1, 0.65, 1.1, 1.15, 1.1, 1, 0.55];
/** O mês (0 a 11) e o ano do meio da semana k (0: os últimos 7 dias). */
const meioDaSemana = (k) => new Date(HOJE.getTime() - (7 * k + 3) * 86_400_000);

/** As férias de um veterano: 2 ou 3 semanas sem vídeo em janeiro ou em julho, na maioria dos anos. */
function feriasDe(l) {
  const porMes = new Map();
  for (let k = 14; k * 7 < l.contaHa; k++) {
    const dia = meioDaSemana(k);
    if (![0, 6].includes(dia.getUTCMonth())) continue;
    const chave = `${dia.getUTCFullYear()}-${dia.getUTCMonth()}`;
    porMes.set(chave, [...(porMes.get(chave) ?? []), k]);
  }
  const ferias = new Set();
  for (const semanas of porMes.values()) {
    if (!chance(0.75)) continue;
    const n = Math.min(semanas.length, inteiro(2, 3));
    const de = inteiro(0, semanas.length - n);
    for (const k of semanas.slice(de, de + n)) ferias.add(k);
  }
  return ferias;
}

// Os veteranos: já usavam o portal antes do diagnóstico (o acesso é de mais de um ano; o primeiro, de
// mais de dois). As últimas 13 semanas seguem o perfil; as de antes, o ritmo de cada um pelos meses.
const NOMES_VETERANOS = ['Helena Bittencourt', 'Raquel Siqueira', 'Bruno Cavalcanti', 'Mariana Esteves', 'Gustavo Rezende'];
const PODE_SER_VETERANO = new Set(['EM_RITMO', 'ACELERANDO', 'DESACELEROU', 'PAROU']);
const veteranos = respondentes
  .filter((l) => PODE_SER_VETERANO.has(l.perfil) && !tardios.has(l))
  .sort((a, b) => Number(!NOMES_VETERANOS.includes(a.nome)) - Number(!NOMES_VETERANOS.includes(b.nome)))
  .slice(0, 5);
veteranos.forEach((l, i) => {
  l.veterano = true;
  l.contaHa = i === 0 ? inteiro(780, 820) : inteiro(390, 470);
  l.contaAs = inteiro(7 * HORA, 22 * HORA);
  if (l.perfil === 'PAROU') l.parouHa = inteiro(23, 65);
  l.ferias = feriasDe(l);
});

// As indicações do gestor (antes do uso: quem recebe às vezes começa pelo conteúdo indicado).
for (const ind of INDICACOES.filter((i) => existe(i.conteudo))) {
  const candidatos = respondentes.filter((l) => !l.indicacoes.some((x) => x.conteudo === ind.conteudo));
  const escolhidos = new Set();
  while (escolhidos.size < Math.min(ind.lideres, candidatos.length)) {
    escolhidos.add(pesado(candidatos.filter((l) => !escolhidos.has(l)).map((l) => [l, l.perfil === 'SEM_CONTA' || l.perfil === 'NUNCA_ASSISTIU' ? 1 : 3])));
  }
  let n = 0;
  for (const l of escolhidos) l.indicacoes.push({ conteudo: ind.conteudo, ha: ind.ha, as: 10 * HORA + 12 * 60 + n++ * 7, vai: chance(0.7) });
}

// =================================================================== o uso no portal

/** Os minutos de uma semana de mais de 13 semanas atrás (só os veteranos chegam lá): o ritmo pelo mês. */
function minutosAntigos(l, k) {
  if (l.ferias.has(k) || chance(0.07)) return 0;
  // as primeiras semanas com o acesso: a novidade puxa mais tempo
  const novidade = l.contaHa / 7 - k < 8 ? 1.5 : 1;
  return l.ritmo * SAZONALIDADE[meioDaSemana(k).getUTCMonth()] * novidade * entre(0.7, 1.3);
}

/** Os minutos de cada semana (0: os últimos 7 dias; 13: de 91 a 97 dias atrás), pelo perfil; os veteranos vão até a semana em que criaram o acesso. */
function minutosPorSemana(l) {
  const r = l.ritmo;
  const recente = l.perfil === 'DESACELEROU' ? inteiro(0, 1) : null;
  return Array.from({ length: l.veterano ? Math.ceil(l.contaHa / 7) + 1 : 14 }, (_, k) => {
    if (k >= 14) return minutosAntigos(l, k);
    switch (l.perfil) {
      case 'EM_RITMO':
        return k > 1 && chance(0.08) ? 0 : r * entre(0.75, 1.25);
      case 'ACELERANDO':
        return k < 2 ? r * entre(1.7, 2.5) : chance(0.1) ? 0 : r * entre(0.6, 1.1);
      case 'CHEGOU_AGORA':
        return r * entre(1, 1.5);
      case 'DESACELEROU':
        return k < 2 ? (k === recente ? r * entre(0.25, 0.7) : 0) : r * entre(0.8, 1.2);
      case 'PAROU':
        return r * entre(0.6, 1.2);
      default:
        return 0;
    }
  });
}

/** As sessões de vídeo (dia, início, duração, aparelho), da mais antiga para a mais recente. */
function sessoesDe(l) {
  const sessoes = [];
  minutosPorSemana(l).forEach((minutos, k) => {
    const dias = [];
    for (let d = 7 * k; d < 7 * k + 7; d++) {
      if (d >= 1 && d < l.contaHa && (l.parouHa === null || d >= l.parouHa)) dias.push(d);
    }
    const total = minutos * 60 * (dias.length / 7);
    if (!dias.length || total < 120) return;
    const n = Math.max(1, Math.round(total / (l.sessaoMedia * 60)));
    for (let i = 0; i < n; i++) {
      const h = HABITOS[chance(0.72) ? l.habito : l.outroHabito];
      const d = pesado(dias.map((x) => [x, fimDeSemana(x) ? h.fimDeSemana : 1]));
      const quer = Math.min(Math.max(Math.round((total / n) * entre(0.7, 1.3)), 240), 80 * 60);
      let inicio = null;
      for (let t = 0; t < 8 && inicio === null; t++) {
        const s = inteiro(h.de, h.ate);
        const fim = Math.min(s + quer, FIM_DO_DIA);
        if (sessoes.every((o) => o.d !== d || fim + 120 < o.inicio || s > o.inicio + o.segundos + 120)) inicio = s;
      }
      if (inicio === null) continue;
      sessoes.push({ d, inicio, segundos: Math.min(quer, FIM_DO_DIA - inicio), aparelho: chance(h.celular) ? 'CELULAR' : 'COMPUTADOR' });
    }
  });
  return sessoes.sort((a, b) => b.d - a.d || a.inicio - b.inicio);
}

/**
 * O próximo conteúdo: às vezes retoma um começado; senão sorteia pelo gosto (o foco do diagnóstico pesa 3
 * vezes). Os reservados (só a líder de demonstração tem) ficam de fora: ela só começa um deles pela indicação.
 */
function proximoConteudo(l, estado, querPalestra = chance(0.3)) {
  const livres = [...CONTEUDOS.values()].filter((c) => !estado.get(c.slug)?.concluido && !l.reservados?.has(c.slug));
  const doTipo = livres.filter((c) => c.palestra === querPalestra);
  const opcoes = doTipo.length ? doTipo : livres;
  if (!opcoes.length) return null;
  const comecados = opcoes.filter((c) => estado.has(c.slug));
  if (comecados.length && chance(0.5)) return umDe(comecados).slug;
  return pesado(opcoes.map((c) => [c.slug, (POPULARIDADE[c.slug] ?? 3) * (l.foco.includes(c.slug) ? 3 : 1)]));
}

/**
 * Viu o catálogo inteiro: revê um concluído do começo, pelo gosto (de preferência outro que não o que
 * acabou de ver). Como no portal, o conteúdo continua concluído enquanto revê, e a conclusão e as
 * avaliações ficam com a data da primeira vez.
 */
function rever(l, estado, menos = null) {
  const vistos = [...estado].filter(([slug, e]) => e.concluido && slug !== menos).map(([slug]) => slug);
  const slug = vistos.length ? pesado(vistos.map((x) => [x, (POPULARIDADE[x] ?? 3) * (l.foco.includes(x) ? 3 : 1)])) : menos;
  if (slug) estado.get(slug).visto = 0;
  return slug;
}

/** Passa as sessões pelos conteúdos: o que foi visto de cada um e os trechos (sessão × conteúdo). */
function assistir(l, sessoes) {
  const estado = new Map();
  const trechos = [];
  const aSeguir = l.indicacoes.filter((i) => i.vai);
  let atual = null;
  for (const s of sessoes) {
    const indicada = aSeguir.find((i) => i.ha >= s.d && !estado.get(i.conteudo)?.concluido);
    if (indicada) {
      atual = indicada.conteudo;
      aSeguir.splice(aSeguir.indexOf(indicada), 1);
    } else if (l.provou && s.d <= l.provou.ha && !estado.has(l.provou.conteudo)) {
      atual = l.provou.conteudo;
    } else if (!atual || chance(0.1)) {
      atual = proximoConteudo(l, estado) ?? rever(l, estado);
    }
    let t = s.inicio;
    let falta = s.segundos;
    while (falta > 0 && atual) {
      const c = CONTEUDOS.get(atual);
      const e = estado.get(atual) ?? { visto: 0, concluido: false };
      const agora = Math.min(falta, c.total - e.visto);
      if (agora > 0) trechos.push({ d: s.d, inicio: t, segundos: agora, aparelho: s.aparelho, conteudo: atual, de: e.visto });
      e.visto += agora;
      e.ultimo = { d: s.d, s: t + agora };
      if (!e.concluido && e.visto >= c.total) {
        e.concluido = true;
        e.concluidoEm = e.ultimo;
      }
      estado.set(atual, e);
      t += agora;
      falta -= agora;
      if (e.visto >= c.total) atual = proximoConteudo(l, estado, chance(0.45)) ?? rever(l, estado, atual);
    }
    // o que provou numa sessão fica parado no meio (é reservado: não volta a ele sozinha)
    if (atual && atual === l.provou?.conteudo) atual = null;
  }
  return { estado, trechos };
}

/** Os minutos assistidos por dia (0 a 90) e o total, como a aba lê. */
function minutosPorDia(trechos) {
  const dias = Array(91).fill(0);
  let total = 0;
  for (const t of trechos) {
    total += t.segundos;
    if (t.d < 91) dias[t.d] += t.segundos / 60;
  }
  return { dias, minutosTotal: Math.round(total / 60) };
}

/** A mesma regra do front (situacaoPeloUso em uso-real.ts). */
function situacao(temConta, minutosTotal, dias) {
  if (!temConta) return 'SEM_CONTA';
  const soma = (xs) => xs.reduce((t, x) => t + x, 0);
  const ultimo = dias.findIndex((m) => m > 0);
  if (minutosTotal < 1 || ultimo < 0 || ultimo >= 21) return 'PAROU';
  const ultimas = soma(dias.slice(0, 14));
  const ritmoRecente = ultimas / 2;
  const ritmoAntes = soma(dias.slice(14, 56)) / 6;
  if (ritmoAntes > 0 && ritmoRecente < ritmoAntes / 2) return 'DESACELEROU';
  if (ritmoRecente >= ritmoAntes * 1.3 && ultimas >= 60) return 'ACELERANDO';
  return 'EM_RITMO';
}

/** A aula difícil de cada conteúdo (a mais revista): fixa pelo endereço, nunca a primeira de quem tem mais de uma. */
function aulaDificil(c) {
  const h = [...c.slug].reduce((t, ch) => (t * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return c.aulas.length > 1 ? 1 + (h % (c.aulas.length - 1)) : 0;
}

/**
 * Os pedaços de um trecho, aula a aula, na ordem do tempo: o que viu andando para a frente (pela posição no
 * conteúdo) e, às vezes, um pedaço que voltou para rever. O tempo do trecho não muda: quem revê pula outro
 * tanto do fim (pular para a frente não conta no player). A aula difícil é a mais revista.
 */
function pedacosDe(t) {
  const c = CONTEUDOS.get(t.conteudo);
  const pedacos = [];
  let posicao = t.de ?? 0;
  let falta = t.segundos;
  while (falta > 0) {
    let fim = 0;
    let i = 0;
    for (; i < c.aulas.length; i++) {
      fim += c.aulas[i][1];
      if (posicao < fim) break;
    }
    i = Math.min(i, c.aulas.length - 1);
    const aqui = Math.min(falta, Math.max(1, fim - posicao));
    pedacos.push({ aula: c.aulas[i][0], indice: i, segundos: aqui });
    posicao += aqui;
    falta -= aqui;
  }
  const dificil = aulaDificil(c);
  for (let k = 0; k < pedacos.length - 1; k++) {
    const p = pedacos[k];
    if (revisao() >= (p.indice === dificil ? 0.45 : 0.04)) continue;
    const ultimo = pedacos.at(-1);
    const volta = Math.min(Math.round(c.aulas[p.indice][1] * (0.2 + revisao() * 0.4)), ultimo.segundos - 1);
    if (volta < 30) continue;
    ultimo.segundos -= volta;
    pedacos.splice(k + 1, 0, { aula: p.aula, indice: p.indice, segundos: volta });
    break;
  }
  return pedacos;
}

/** O tempo de cada hora (por conteúdo, aula e aparelho), como o player soma no servidor. */
function porHora(trechos) {
  const mapa = new Map();
  for (const t of trechos) {
    let inicio = t.inicio;
    for (const p of pedacosDe(t)) {
      let falta = p.segundos;
      while (falta > 0) {
        const h = Math.floor(inicio / HORA);
        const nesta = Math.min(falta, (h + 1) * HORA - inicio);
        const chave = `${t.d}|${h}|${t.conteudo}|${p.aula}|${t.aparelho}`;
        mapa.set(chave, (mapa.get(chave) ?? 0) + nesta);
        inicio += nesta;
        falta -= nesta;
      }
    }
  }
  return [...mapa]
    .map(([chave, segundos]) => {
      const [d, h, conteudo, aula, aparelho] = chave.split('|');
      return { d: Number(d), h: Number(h), conteudo, aula, aparelho, segundos: Math.round(segundos) };
    })
    .filter((x) => x.segundos > 0);
}

/** As visitas: as sessões do mesmo dia com menos de 30 minutos entre si, a entrada ao criar a conta e umas só de olhar. */
function visitasDe(l, sessoes) {
  const visitas = [];
  for (const s of sessoes) {
    const ultima = visitas.at(-1);
    if (ultima && ultima.d === s.d && s.inicio - ultima.ate < 30 * 60) {
      ultima.ate = Math.min(s.inicio + s.segundos + inteiro(0, 200), 86_340);
      ultima.segundos += s.segundos;
      continue;
    }
    visitas.push({
      d: s.d,
      de: Math.max(0, s.inicio - inteiro(20, 180)),
      ate: Math.min(s.inicio + s.segundos + inteiro(0, 240), 86_340),
      aparelho: s.aparelho,
      segundos: s.segundos,
    });
  }
  const olhar = (d) => {
    const h = HABITOS[chance(0.6) ? l.habito : l.outroHabito];
    const de = inteiro(h.de, h.ate);
    if (visitas.some((v) => v.d === d && de < v.ate + 1800 && de + 600 > v.de - 1800)) return;
    visitas.push({ d, de, ate: de + inteiro(45, 480), aparelho: chance(h.celular) ? 'CELULAR' : 'COMPUTADOR', segundos: 0 });
  };
  // ao criar a conta, o portal abre
  visitas.push({ d: l.contaHa, de: l.contaAs, ate: Math.min(l.contaAs + inteiro(120, 600), 86_340), aparelho: chance(0.5) ? 'CELULAR' : 'COMPUTADOR', segundos: 0 });
  if (l.perfil === 'NUNCA_ASSISTIU') {
    for (let i = inteiro(1, 3); i > 0; i--) olhar(Math.max(1, l.contaHa - inteiro(1, 12)));
  } else {
    for (let k = 0; k * 7 < l.contaHa - 1; k++) {
      if (!chance(0.3)) continue;
      const d = inteiro(Math.max(1, 7 * k), Math.min(7 * k + 6, l.contaHa - 1));
      if (l.parouHa === null || d >= l.parouHa) olhar(d);
    }
    if (l.perfil === 'PAROU' && chance(0.35)) olhar(inteiro(2, 12));
  }
  return visitas.sort((a, b) => b.d - a.d || a.de - b.de);
}

const arredondar = (x) => Math.round(x * 1000) / 1000;

/**
 * Onde parou em cada conteúdo, no formato do PortalEstado (a aula é "a" + id), com a data da última vez.
 * Como no portal (salvarProgresso), rever um concluído guarda o ponto da revisão e o conteúdo continua
 * concluído, com a data da primeira vez (concluidoEm); a última vez (quando) é a da revisão, e assim a
 * última atividade bate com os minutos dos últimos dias.
 */
function progressoDe(slug, e) {
  const c = CONTEUDOS.get(slug);
  const quando = e.ultimo;
  const conclusao = e.concluido ? { concluido: true, concluidoEm: e.concluidoEm } : {};
  const revendo = e.concluido && e.visto > 0 && e.visto < c.total;
  if (e.concluido && !revendo) {
    const [aula, dur] = c.aulas.at(-1);
    const duracao = arredondar(dur + entre(0.05, 0.95));
    return { aula, segundos: duracao, duracao, quando, ...conclusao };
  }
  let antes = 0;
  for (let i = 0; i < c.aulas.length; i++) {
    const [aula, dur] = c.aulas[i];
    if (e.visto < antes + dur) {
      const dentro = e.visto - antes;
      if (dentro < 1 && i > 0) return { aula, segundos: 0, duracao: 0, quando, ...conclusao };
      return { aula, segundos: arredondar(dentro + entre(0, 0.99)), duracao: arredondar(dur + entre(0.05, 0.95)), quando, ...conclusao };
    }
    antes += dur;
  }
  return null;
}

/** A chance de acertar cada pergunta, pelo jeito no portal (quem acelera acerta mais). */
const MIRA = { ACELERANDO: 0.86, EM_RITMO: 0.8, DESACELEROU: 0.72, PAROU: 0.66 };

/**
 * Quando terminou de ver cada módulo pela primeira vez (o fim da última aula dele, na ordem do conteúdo),
 * pelos trechos: o dia, a hora e o aparelho da sessão. Rever um concluído não conta de novo.
 */
function finsDosModulos(trechos) {
  const visto = new Map();
  const fins = new Map();
  for (const t of trechos) {
    const c = CONTEUDOS.get(t.conteudo);
    const antes = visto.get(t.conteudo) ?? 0;
    if (antes >= c.total) continue;
    const depois = antes + t.segundos;
    visto.set(t.conteudo, depois);
    let fim = 0;
    let aula = 0;
    for (const [numero, aulas] of c.modulos) {
      for (let i = 0; i < aulas; i++) fim += c.aulas[aula++]?.[1] ?? 0;
      const chave = `${t.conteudo}:${numero}`;
      if (!fins.has(chave) && fim > antes && fim <= depois) fins.set(chave, { d: t.d, s: t.inicio + (fim - antes), aparelho: t.aparelho });
    }
  }
  return fins;
}

const outroAparelho = (a) => (a === 'CELULAR' ? 'COMPUTADOR' : 'CELULAR');
const notaDe = (acertos, total) => Math.round((acertos * 100) / total) / 10;

/**
 * As tentativas das avaliações dos módulos que terminou de ver, como o servidor guarda (portal_tentativa):
 * a maioria faz logo depois da última aula do módulo; quem fica abaixo de 7,0 costuma refazer em alguns
 * dias (e acerta mais depois de rever), uns poucos refazem até depois de passar, e quem é apressado às
 * vezes responde em segundos. As respostas vão como o servidor corrige, com as alternativas do banco.
 */
function tentativasDe(l, estado, trechos) {
  const mira = Math.min(0.95, Math.max(0.4, (MIRA[SITUACAO_ESPERADA[l.perfil]] ?? 0.78) + entre(-0.12, 0.1)));
  const apressado = chance(0.15);
  const lista = [];
  const fins = [...finsDosModulos(trechos)].sort(([, a], [, b]) => b.d - a.d || a.s - b.s);
  for (const [chave, fim] of fins) {
    const dois = chave.lastIndexOf(':');
    const slug = chave.slice(0, dois);
    const numero = Number(chave.slice(dois + 1));
    const perguntas = CONTEUDOS.get(slug).modulos.find(([n]) => n === numero)?.[3] ?? [];
    if (!perguntas.length || !chance(estado.get(slug)?.concluido ? 0.85 : 0.75)) continue;
    let quando = { d: fim.d, s: fim.s + inteiro(20, 240) };
    let aparelho = fim.aparelho;
    let pontaria = mira;
    for (let vez = 1; vez <= 5; vez++) {
      const correndo = vez === 1 && apressado && chance(0.5);
      const tempos = perguntas.map(() => (correndo ? inteiro(2, 4) : inteiro(12, 50)));
      const duracao = tempos.reduce((t, x) => t + x, 0) + (correndo ? inteiro(1, 4) : inteiro(5, 30));
      // Não passa da meia-noite: se não cabe mais no dia, fica para o dia seguinte (o uso termina ontem).
      if (quando.s + duracao > FIM_DO_DIA) {
        if (quando.d <= 1) break;
        quando = { d: quando.d - 1, s: inteiro(7 * HORA, 21 * HORA) };
      }
      const respostas = perguntas.map(([id, alternativas], i) => {
        const certa = alternativas.find(([, c]) => c);
        const erradas = alternativas.filter(([, c]) => !c);
        const acertou = !!certa && chance(correndo ? pontaria - 0.25 : pontaria);
        const escolhida = acertou ? certa : erradas.length ? umDe(erradas) : (alternativas[0] ?? null);
        return { pergunta: `p${id}`, alternativa: escolhida ? `q${escolhida[0]}` : null, certa: acertou, segundos: tempos[i] };
      });
      const acertos = respostas.filter((r) => r.certa).length;
      lista.push({ chave: uuid(), slug, numero, d: quando.d, inicio: quando.s, fim: quando.s + duracao, acertos, total: perguntas.length, aparelho, respostas });
      const passou = notaDe(acertos, perguntas.length) >= 7;
      // Refaz: abaixo de 7,0, quase sempre (cada vez menos); passou, só às vezes, para tirar uma nota maior.
      if (passou ? acertos === perguntas.length || !chance(0.06) : !chance(vez === 1 ? 0.7 : 0.55)) break;
      const dias = Math.min(quando.d - 1, chance(0.35) ? 0 : inteiro(1, 6));
      quando = dias > 0 ? { d: quando.d - dias, s: inteiro(7 * HORA, 22 * HORA) } : { d: quando.d, s: quando.s + duracao + inteiro(5 * 60, 90 * 60) };
      if (chance(0.3)) aparelho = outroAparelho(aparelho);
      pontaria = Math.min(0.97, pontaria + entre(0.06, 0.16));
    }
  }
  return lista;
}

/** O que o portal guarda para o líder ver "Sua nota" (PortalEstado): a última tentativa de cada módulo. */
function provasDe(tentativas) {
  const provas = new Map();
  for (const t of [...tentativas].sort((a, b) => b.d - a.d || a.fim - b.fim)) {
    provas.set(`${t.slug}:${t.numero}`, { acertos: t.acertos, total: t.total, quando: { d: t.d, s: t.fim } });
  }
  return provas;
}

let tentativasExtras = 0;
for (const l of respondentes) {
  if (l.perfil === 'SEM_CONTA') continue;
  let gerado = null;
  for (let tentativa = 0; tentativa < 80 && !gerado; tentativa++) {
    const sessoes = l.perfil === 'NUNCA_ASSISTIU' ? [] : sessoesDe(l);
    const { estado, trechos } = assistir(l, sessoes);
    const { dias, minutosTotal } = minutosPorDia(trechos);
    if (situacao(true, minutosTotal, dias) === SITUACAO_ESPERADA[l.perfil]) gerado = { sessoes, estado, trechos };
    else if (++tentativasExtras && tentativa % 20 === 19) l.ritmo *= 1.15;
  }
  if (!gerado) sair(`Não consegui gerar o uso de ${l.nome} no perfil ${l.perfil}.`);
  l.horas = porHora(gerado.trechos);
  l.visitas = visitasDe(l, gerado.sessoes);
  l.progresso = new Map([...gerado.estado].map(([slug, e]) => [slug, progressoDe(slug, e)]).filter(([, p]) => p));
  l.avaliacoes = new Map();
  for (const [slug, e] of gerado.estado) {
    if ((e.concluido || e.visto >= 600) && chance(e.concluido ? 0.6 : 0.3)) {
      l.avaliacoes.set(slug, pesado([['amei', 35], ['gostei', 48], ['nao', 17]]));
    }
  }
  l.tentativas = tentativasDe(l, gerado.estado, gerado.trechos);
  l.provas = provasDe(l.tentativas);
  l.lista = [];
  if (chance(0.6)) {
    const opcoes = [...CONTEUDOS.keys()].filter((s) => !gerado.estado.get(s)?.concluido);
    for (let i = inteiro(1, 3); i > 0 && opcoes.length; i--) {
      const s = pesado(opcoes.map((x) => [x, POPULARIDADE[x] ?? 3]));
      l.lista.push(s);
      opcoes.splice(opcoes.indexOf(s), 1);
    }
  }
  // o último acesso: o fim da visita mais recente
  const diaMaisRecente = Math.min(...l.visitas.map((v) => v.d));
  l.ultimoAcesso = { d: diaMaisRecente, s: Math.max(...l.visitas.filter((v) => v.d === diaMaisRecente).map((v) => v.ate)) };
}

// Você, como mais um líder (o seu uso é o de verdade: o script não toca na sua conta).
let voce = null;
if (SEU_EMAIL) {
  const pontos = banco.voce?.pontos ? banco.perguntas.map((p) => banco.voce.pontos[p.codigo]) : null;
  const d = diagnostico(pontos?.every((p) => Number.isInteger(p)) ? pontos : null);
  voce = {
    nome: banco.voce?.nome ?? SEU_EMAIL.split('@')[0],
    email: SEU_EMAIL,
    token: token(),
    cargo: 'Gerente',
    tempo: 'DE_3_A_5',
    perfil: 'VOCE',
    respondeu: true,
    diag: { ...d, id: uuid() },
    whatsapp: '5500900999999',
    respondeuHa: 93,
    respondeuAs: 10 * HORA + 14 * 60,
    duracao: 312,
    indicacoes: SUAS_INDICACOES.filter((i) => existe(i.conteudo)).map((i, n) => ({ ...i, as: 9 * HORA + 40 * 60 + n * 11 })),
  };
  lideres.push(voce);
  respondentes.push(voce);
}

// =================================================================== a líder de demonstração

/** A data (AAAA-MM-DD, em Brasília) de "d dias atrás". */
const dataDe = (d) => new Date(HOJE.getTime() - d * 86_400_000).toISOString().slice(0, 10);
/** Há quantos dias foi a segunda-feira desta semana do calendário; a da semana k é a de k semanas antes. */
const SEGUNDA = (diaDaSemana(0) + 6) % 7;
const segundaDa = (k) => SEGUNDA + 7 * k;

/**
 * O diagnóstico com a pontuação mais perto do alvo, de preferência com esta dimensão sozinha como a mais
 * baixa (no empate, o portal mostra a primeira do questionário como o foco).
 */
function diagnosticoPerto(alvo, fraca) {
  let melhor = null;
  for (let t = 0; t < 3000 && melhor?.custo !== 0; t++) {
    const d = diagnostico(PONTOS_POSSIVEIS.map((ps) => umDe(ps)));
    const pior = Math.min(...d.dimensoes.map((x) => x.pontuacao));
    const sozinha = d.dimensoes.filter((x) => x.pontuacao === pior).length === 1;
    const custo = Math.abs(d.pontuacao - alvo) * 10 + (d.fraca === fraca && sozinha ? 0 : 5);
    if (!melhor || custo < melhor.custo) melhor = { ...d, custo };
  }
  return melhor;
}

/**
 * As semanas do calendário (de segunda a domingo) da Clara, da semana em que criou o acesso até esta: os
 * dias em que estudou (de antes de ontem para trás, sem o dia do acesso), a meta, se estava em pausa e os
 * minutos. Quase todas passam da meta; quatro ficam abaixo (uma sem nada: ficou doente e não declarou
 * pausa), as pausas ficam paradas e esta semana vai pela metade, para a Sua semana mostrar o que falta.
 */
function semanasDaDemo() {
  const primeira = Math.ceil((DEMO.contaHa - SEGUNDA) / 7);
  const pausas = [];
  for (const p of DEMO.pausas) {
    let k = p.ha ?? null;
    for (let x = 2; k === null && x < primeira; x++) {
      const segunda = dataDe(segundaDa(x)).slice(5);
      if (segunda >= p.entre[0] && segunda <= p.entre[1]) k = x;
    }
    // da segunda-feira da semana k ao domingo da última semana da pausa
    if (k !== null && k >= 2 && k < primeira) pausas.push({ de: dataDe(segundaDa(k)), ate: dataDe(segundaDa(k - p.semanas + 1) - 6) });
  }
  pausas.sort((a, b) => a.de.localeCompare(b.de));
  const metas = DEMO.metas.map((m) => ({ desde: dataDe(segundaDa(primeira - m.semana)), minutos: m.minutos }));
  const semanas = [];
  for (let k = primeira; k >= 0; k--) {
    const segunda = segundaDa(k);
    const dias = [];
    for (let d = segunda; d > segunda - 7; d--) if (d >= 1 && d < DEMO.contaHa) dias.push(d);
    let meta = metas[0].minutos;
    for (const m of metas) if (m.desde <= dataDe(segunda)) meta = m.minutos;
    const pausa = pausas.some((p) => p.de <= dataDe(segunda - 6) && p.ate >= dataDe(segunda));
    semanas.push({ k, segunda, dias, meta, pausa, minutos: 0 });
  }
  // abaixo da meta: uma nas últimas 12 semanas (o gráfico mostra) e três sorteadas, uma delas sem nada
  const livres = semanas.filter((s) => !s.pausa && s.k >= 3 && s.k < primeira).map((s) => s.k);
  const recente = umDe(livres.filter((k) => k <= 11));
  const sorteadas = embaralhar(livres.filter((k) => k !== recente));
  const abaixo = new Set([recente, ...sorteadas.slice(0, 3)]);
  for (const s of semanas) {
    if (s.pausa) continue;
    if (s.k === 0) s.minutos = s.meta * entre(0.5, 0.7);
    else if (s.k === sorteadas[0]) s.minutos = 0;
    else if (abaixo.has(s.k)) s.minutos = s.meta * entre(0.35, 0.8);
    else s.minutos = s.meta * entre(1.1, 1.6) + 2;
  }
  return { semanas, pausas, metas };
}

/** Onde a Clara estuda: a janela de início de cada momento e a chance de ser pelo celular. */
const JANELAS_DA_DEMO = {
  horario: { de: 7 * HORA + 24 * 60, ate: 7 * HORA + 41 * 60, celular: 0.7 },
  noite: { de: 20 * HORA + 50 * 60, ate: 22 * HORA + 10 * 60, celular: 0.35 },
  almoco: { de: 12 * HORA + 10 * 60, ate: 13 * HORA, celular: 0.85 },
  fimDeSemana: { de: 8 * HORA + 30 * 60, ate: 10 * HORA + 30 * 60, celular: 0.5 },
};

/**
 * As sessões de vídeo de cada semana (uma a cada 20 minutos, mais ou menos): desde o horário combinado,
 * primeiro segunda e quarta às 7h30, e o resto à noite ou na manhã do fim de semana; antes dele, à noite
 * ou no almoço, em dias sorteados. Da mais antiga para a mais nova, como sessoesDe.
 */
function sessoesDaDemo(semanas) {
  const sessoes = [];
  for (const s of semanas) {
    const total = s.minutos * 60;
    if (total < 120 || !s.dias.length) continue;
    const comHorario = s.k <= DEMO.horarioHaSemanas;
    const lugares = [];
    if (comHorario) {
      for (const i of DEMO.horario.dias) if (s.dias.includes(s.segunda - i)) lugares.push({ d: s.segunda - i, janela: 'horario' });
    }
    for (const d of embaralhar(s.dias.filter((x) => !lugares.some((l) => l.d === x)))) {
      lugares.push({ d, janela: fimDeSemana(d) ? 'fimDeSemana' : comHorario ? 'noite' : pesado([['noite', 2], ['almoco', 1]]) });
    }
    const n = Math.min(lugares.length, Math.max(1, Math.round(total / (20 * 60))));
    const pesos = Array.from({ length: n }, () => entre(0.75, 1.25));
    const soma = pesos.reduce((t, p) => t + p, 0);
    lugares.slice(0, n).forEach((lugar, i) => {
      const j = JANELAS_DA_DEMO[lugar.janela];
      sessoes.push({
        d: lugar.d,
        inicio: inteiro(j.de, j.ate),
        segundos: Math.round((total * pesos[i]) / soma),
        aparelho: chance(j.celular) ? 'CELULAR' : 'COMPUTADOR',
      });
    });
  }
  return sessoes.sort((a, b) => b.d - a.d || a.inicio - b.inicio);
}

/** As respostas de uma tentativa com tantos acertos: as certas sorteadas entre as perguntas. */
function respostasCom(perguntas, acertos, tempos) {
  const certas = new Set(embaralhar([...perguntas.keys()]).slice(0, acertos));
  return perguntas.map(([id, alternativas], i) => {
    const certa = alternativas.find(([, c]) => c);
    const erradas = alternativas.filter(([, c]) => !c);
    const acertou = !!certa && certas.has(i);
    const escolhida = acertou ? certa : erradas.length ? umDe(erradas) : (alternativas[0] ?? null);
    return { pergunta: `p${id}`, alternativa: escolhida ? `q${escolhida[0]}` : null, certa: acertou, segundos: tempos[i] };
  });
}

/**
 * As tentativas da Clara, com roteiro: a maioria passa de primeira; umas ficam abaixo de 7,0 e ela refaz
 * no mesmo dia ou dias depois; um módulo de quatro perguntas passou com 7,5 e ela refez para tirar 10; o
 * último módulo visto de cada conteúdo em andamento ainda está sem nota (o próximo passo sugere a
 * avaliação); e dois conteúdos concluídos ficam sem o certificado, com o último módulo abaixo de 7,0 em
 * duas tentativas (perto de 75 dias atrás) ou com a avaliação por fazer (perto de 30).
 */
function tentativasDaDemo(estado, trechos) {
  const fins = [...finsDosModulos(trechos)]
    .map(([chave, fim]) => {
      const dois = chave.lastIndexOf(':');
      const slug = chave.slice(0, dois);
      const numero = Number(chave.slice(dois + 1));
      return { slug, numero, fim, perguntas: CONTEUDOS.get(slug).modulos.find(([n]) => n === numero)?.[3] ?? [] };
    })
    .filter((m) => m.perguntas.length)
    .sort((a, b) => b.fim.d - a.fim.d || a.fim.s - b.fim.s);
  const ultimoDe = new Map();
  for (const m of fins) ultimoDe.set(m.slug, m);
  const concluido = (m) => !!estado.get(m.slug)?.concluido;
  const semNota = new Set([...ultimoDe.values()].filter((m) => !concluido(m)));
  const ultimosConcluidos = [...ultimoDe.values()].filter(concluido);
  const pertoDe = (dias, menos) =>
    ultimosConcluidos.filter((m) => m !== menos && m.fim.d >= 10).sort((a, b) => Math.abs(a.fim.d - dias) - Math.abs(b.fim.d - dias))[0] ?? null;
  const abaixo = pertoDe(75, null);
  const porFazer = pertoDe(30, abaixo);
  const melhorou = fins.find((m) => m.perguntas.length === 4 && m.fim.d > 60 && m !== abaixo && m !== porFazer) ?? null;

  /** O mínimo de acertos para 7,0 (3 de 3, 3 de 4, 2 de 2). */
  const minimo = (total) => Math.ceil(0.7 * total - 1e-9);
  const passa = (total) => (chance(0.55) ? total : inteiro(minimo(total), total));
  const naoPassa = (total) => (chance(0.8) ? minimo(total) - 1 : inteiro(0, minimo(total) - 1));
  const lista = [];
  for (const m of fins) {
    if (semNota.has(m) || m === porFazer) continue;
    const total = m.perguntas.length;
    const roteiro =
      m === abaixo
        ? [Math.max(0, minimo(total) - 2), minimo(total) - 1]
        : m === melhorou
          ? [total - 1, total]
          : chance(0.68)
            ? [passa(total)]
            : [naoPassa(total), passa(total)];
    let quando = { d: m.fim.d, s: m.fim.s + inteiro(20, 240) };
    let aparelho = m.fim.aparelho;
    for (let vez = 0; vez < roteiro.length; vez++) {
      if (vez > 0) {
        const dias = m === melhorou ? inteiro(5, 20) : m === abaixo || chance(0.6) ? inteiro(1, 6) : 0;
        const d = Math.max(1, quando.d - dias);
        const janela = chance(0.6) ? JANELAS_DA_DEMO.horario : JANELAS_DA_DEMO.noite;
        quando = d < quando.d ? { d, s: inteiro(janela.de, janela.ate) } : { d, s: quando.s + inteiro(5 * 60, 60 * 60) };
        if (chance(0.3)) aparelho = outroAparelho(aparelho);
      }
      const tempos = m.perguntas.map(() => inteiro(12, 50));
      const duracao = tempos.reduce((t, x) => t + x, 0) + inteiro(5, 30);
      if (quando.s + duracao > FIM_DO_DIA) {
        if (quando.d <= 1) break;
        quando = { d: quando.d - 1, s: inteiro(JANELAS_DA_DEMO.horario.de, JANELAS_DA_DEMO.horario.ate) };
      }
      const respostas = respostasCom(m.perguntas, roteiro[vez], tempos);
      const acertos = respostas.filter((r) => r.certa).length;
      lista.push({ chave: uuid(), slug: m.slug, numero: m.numero, d: quando.d, inicio: quando.s, fim: quando.s + duracao, acertos, total, aparelho, respostas });
      quando = { d: quando.d, s: quando.s + duracao };
    }
  }
  return lista;
}

/** A nota em décimos, como o servidor arredonda (RegraDoCertificado.emDecimos): 2 de 3 é 67. */
const emDecimos = (acertos, total) => (total > 0 ? Math.round((Math.min(acertos, total) * 100) / total) : 0);
/** Se o momento a ({ d, s }) veio depois do b. */
const depoisDe = (a, b) => a.d < b.d || (a.d === b.d && a.s > b.s);

/**
 * Os certificados da Clara pela regra do servidor (RegraDoCertificado): concluiu e tirou 7,0 na melhor
 * tentativa de cada módulo com avaliação; cumpriu na conclusão ou na primeira nota 7,0 do último módulo,
 * o que veio depois. Cada um foi emitido (ganhou o código) na primeira vez que ela abriu, no mesmo dia ou
 * dias depois; os dois mais novos ela ainda não abriu (ganhou, mas estão sem código).
 */
function certificadosDaDemo(l) {
  const ganhos = [];
  for (const [slug, p] of l.progresso) {
    if (!p.concluido) continue;
    let cumpriu = p.concluidoEm;
    let falta = false;
    for (const [numero, , perguntas] of CONTEUDOS.get(slug).modulos) {
      if (!perguntas) continue;
      const passou = l.tentativas
        .filter((t) => t.slug === slug && t.numero === numero && emDecimos(t.acertos, t.total) >= 70)
        .map((t) => ({ d: t.d, s: t.fim }))
        .sort((a, b) => b.d - a.d || a.s - b.s)[0];
      if (!passou) {
        falta = true;
        break;
      }
      if (depoisDe(passou, cumpriu)) cumpriu = passou;
    }
    if (!falta) ganhos.push({ conteudo: slug, cumpriu });
  }
  ganhos.sort((a, b) => b.cumpriu.d - a.cumpriu.d || a.cumpriu.s - b.cumpriu.s);
  const codigos = new Set();
  return ganhos.slice(0, -2).map((g) => {
    let emitido = chance(0.6)
      ? { d: g.cumpriu.d, s: g.cumpriu.s + inteiro(40, 900) }
      : { d: g.cumpriu.d - inteiro(1, 9), s: inteiro(7 * HORA + 20 * 60, 22 * HORA) };
    if (emitido.d < 1 || emitido.s > FIM_DO_DIA) emitido = { d: g.cumpriu.d, s: Math.min(g.cumpriu.s + 60, FIM_DO_DIA) };
    let codigo;
    do codigo = sorteio(ALFABETO_DO_CERTIFICADO, 12);
    while (codigos.has(codigo));
    codigos.add(codigo);
    return { ...g, codigo, emitido };
  });
}

/**
 * Clara Vasconcelos (DEMO), com o próprio acaso: o resto dos dados sai igual com ou sem ela. Entra na
 * empresa como mais uma líder (o convite, o diagnóstico da empresa, a conta e o uso), com os dois
 * diagnósticos de antes pelo link aberto, as preferências da Minha jornada e os certificados emitidos.
 */
const demo = aParte(20261209, () => {
  // os diagnósticos com mais um acaso à parte: ajustar a pontuação deles não muda o uso
  const feitos = aParte(20261210, () => DEMO.diagnosticos.map((x) => ({ ...x, ...diagnosticoPerto(x.alvo, DEMO.fraca), id: uuid() })));
  const daEmpresa = feitos.find((x) => x.daEmpresa);
  const l = {
    nome: DEMO.nome,
    email: emailDe(DEMO.nome, usados),
    token: token(),
    cargo: DEMO.cargo,
    tempo: DEMO.tempo,
    perfil: 'EM_RITMO',
    demo: true,
    respondeu: true,
    diag: daEmpresa,
    // sem o link aberto (campanha "geral") no banco, fica só o diagnóstico da empresa
    abertos: banco.linkAberto ? feitos.filter((x) => !x.daEmpresa) : [],
    whatsapp: DEMO.whatsapp,
    respondeuHa: daEmpresa.ha,
    respondeuAs: daEmpresa.as,
    duracao: inteiro(200, 320),
    habito: 'manha',
    outroHabito: 'noite',
    contaHa: DEMO.contaHa,
    contaAs: DEMO.contaAs,
    parouHa: null,
    foco: (FOCO_DA_DIMENSAO[feitos.at(-1).fraca] ?? []).filter(existe),
    reservados: new Set(DEMO.reservados.filter(existe)),
    provou: existe(DEMO.provou.conteudo) ? DEMO.provou : null,
    avisos: DEMO.avisos,
    indicacoes: DEMO.indicacoes.filter((i) => existe(i.conteudo)).map((i, n) => ({ ...i, as: 10 * HORA + 12 * 60 + n * 7 })),
  };
  const { semanas, pausas, metas } = semanasDaDemo();
  const sessoes = sessoesDaDemo(semanas);
  const { estado, trechos } = assistir(l, sessoes);
  l.horas = porHora(trechos);
  l.visitas = visitasDe(l, sessoes);
  l.progresso = new Map([...estado].map(([slug, e]) => [slug, progressoDe(slug, e)]).filter(([, p]) => p));
  l.tentativas = tentativasDaDemo(estado, trechos);
  l.provas = provasDe(l.tentativas);
  // as curtidas: os concluídos de que mais gostou (o foco pesa), e um de que não gostou
  const gosto = (s) => (POPULARIDADE[s] ?? 3) * (l.foco.includes(s) ? 3 : 1);
  const concluidos = embaralhar([...l.progresso].filter(([, p]) => p.concluido).map(([s]) => s)).sort((a, b) => gosto(b) - gosto(a));
  l.avaliacoes = new Map([
    ...concluidos.slice(0, 5).map((s) => [s, 'amei']),
    ...concluidos.slice(5, 8).map((s) => [s, 'gostei']),
    ...(concluidos.length > 9 ? [[concluidos.at(-1), 'nao']] : []),
  ]);
  const parados = [...l.progresso].filter(([, p]) => !p.concluido).sort(([, a], [, b]) => b.quando.d - a.quando.d || a.quando.s - b.quando.s);
  l.lista = [...new Set([...DEMO.lista.filter(existe), ...(parados.length > 1 ? [parados[0][0]] : [])])];
  l.jornada = { metas, pausas, contagemOculta: false, horario: DEMO.horario };
  l.certificados = certificadosDaDemo(l);
  const diaMaisRecente = Math.min(...l.visitas.map((v) => v.d));
  l.ultimoAcesso = { d: diaMaisRecente, s: Math.max(...l.visitas.filter((v) => v.d === diaMaisRecente).map((v) => v.ate)) };
  l.semanas = semanas;
  return l;
});
lideres.push(demo);
respondentes.push(demo);

/** Um dos que chegaram agora (o primeiro mês de acesso), para ver os primeiros passos da Minha jornada. */
const recemChegado = respondentes.find((l) => l.perfil === 'CHEGOU_AGORA') ?? null;

/** Uma senha de verdade, fácil de digitar (16 letras e números em grupos de 4), e o hash que o servidor confere. */
const LETRAS_DA_SENHA = 'abcdefghjkmnpqrstuvwxyz23456789';
function senhaNova() {
  const senha = Array.from({ length: 16 }, () => LETRAS_DA_SENHA[randomInt(LETRAS_DA_SENHA.length)])
    .join('')
    .match(/.{4}/g)
    .join('-');
  // O "{pbkdf2}" do Spring Security (Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_5: HMAC-SHA1, sal
  // de 8 bytes, 185.000 voltas, 256 bits; o sal e o hash juntos, em hexadecimal): 88 letras, que cabem
  // nas 100 da senha_hash (o "@SpringSecurity_v5_8" passaria).
  const sal = randomBytes(8);
  const hash = pbkdf2Sync(senha, sal, 185_000, 32, 'sha1');
  return { senha, hash: `{pbkdf2}${Buffer.concat([sal, hash]).toString('hex')}` };
}
const acessos = [demo, recemChegado].filter(Boolean).map((l) => ({ l, ...senhaNova() }));
for (const a of acessos) a.l.senha = a.hash;

// =================================================================== o SQL

const sql = [];
sql.push('begin;', LIMPAR, FUNCOES);

sql.push(`
insert into empresa (nome, criado_em) values (${texto(EMPRESA)}, ${em(101, 10 * HORA)});
insert into campanha (codigo, nome, questionario_id, empresa_id, ativa, criado_em)
  select ${texto(CODIGO)}, ${texto('Vale Norte Logística — líderes 2026 (teste)')}, ${banco.versao.questionario}, id, true, ${em(101, 10 * HORA + 600)}
    from empresa where nome = ${texto(EMPRESA)};
${inserir(
  'insert into cargo (empresa_id, nome, ordem, criado_em)\n  select e.id, v.nome, v.ordem, ' + em(101, 10 * HORA + 300) + ' from (values',
  CARGOS.map(([nome], i) => [texto(nome), i]),
  `) v(nome, ordem) join empresa e on e.nome = ${texto(EMPRESA)}`,
)}`);
// Os diagnósticos (concluídos e os dois começados), as respostas e as dimensões. Os da empresa vão sem WhatsApp:
// desde a V47 o diagnóstico da empresa não pede o número.
// Os diagnósticos (concluídos e os dois começados), as respostas e as dimensões.
const linhasDiag = [];
const linhasResp = [];
const linhasDim = [];
for (const l of lideres.filter((x) => x.diag)) {
  if (l.respondeu) {
    const ini = l.respondeuAs;
    const fim = ini + l.duracao;
    linhasDiag.push([
      texto(l.diag.id), texto(l.nome), texto(l.email), texto(l.whatsapp), "'CONCLUIDO'", l.diag.pontuacao, l.diag.faixa ?? 'null::bigint',
      "'ENVIADO'", em(l.respondeuHa, fim + 30), em(l.respondeuHa, ini), em(l.respondeuHa, fim), texto(l.cargo), texto(l.tempo),
    ]);
    l.diag.respostas.forEach((r, i) => linhasResp.push([texto(l.diag.id), r.pergunta, r.opcao, em(l.respondeuHa, ini + 40 + i * Math.floor((l.duracao - 60) / l.diag.respostas.length))]));
    l.diag.dimensoes.forEach((d) => linhasDim.push([texto(l.diag.id), d.id, d.pontuacao]));
  } else {
    l.comecouHa = inteiro(40, 95);
    l.comecouAs = inteiro(8 * HORA, 21 * HORA);
    linhasDiag.push([
      texto(l.diag.id), texto(l.nome), texto(l.email), texto(l.whatsapp), "'EM_ANDAMENTO'", 'null::int', 'null::bigint',
      "'NAO_ENVIADO'", 'null::timestamptz', em(l.comecouHa, l.comecouAs), 'null::timestamptz', texto(l.cargo), texto(l.tempo),
    ]);
    l.diag.respostas.forEach((r) => linhasResp.push([texto(l.diag.id), r.pergunta, r.opcao, em(l.comecouHa, l.comecouAs + 45)]));
  }
}
// Os de antes da líder de demonstração, pelo link aberto (sem empresa): a evolução da Sua curva.
const linhasAberto = [];
for (const l of lideres) {
  for (const a of l.abertos ?? []) {
    linhasAberto.push([
      texto(a.id), texto(l.nome), texto(l.email), texto(l.whatsapp), a.pontuacao, a.faixa ?? 'null::bigint',
      em(a.ha, a.as), em(a.ha, a.as + 245), em(a.ha, a.as + 275), texto(l.tempo),
    ]);
    a.respostas.forEach((r, i) => linhasResp.push([texto(a.id), r.pergunta, r.opcao, em(a.ha, a.as + 40 + i * 60)]));
    a.dimensoes.forEach((d) => linhasDim.push([texto(a.id), d.id, d.pontuacao]));
  }
}
sql.push(
  inserir(
    `insert into diagnostico (id, revisao, campanha_id, versao_id, empresa_id, nome, email, whatsapp, status, pontuacao, faixa_id,
                         status_email, email_enviado_em, consentimento_em, iniciado_em, concluido_em, cargo_id, cargo_outro, tempo_cargo)
  select v.id::uuid, 0, c.id, ${banco.versao.id}, c.empresa_id, v.nome, v.email, null, v.status, v.pontuacao, v.faixa,
         v.status_email, v.enviado, v.inicio, v.inicio, v.fim, g.id, false, v.tempo
    from (values`,
    linhasDiag,
    `) v(id, nome, email, whatsapp, status, pontuacao, faixa, status_email, enviado, inicio, fim, cargo, tempo)
    join campanha c on c.codigo = ${texto(CODIGO)}
    join cargo g on g.empresa_id = c.empresa_id and g.nome = v.cargo`,
  ),
  inserir(
    `insert into diagnostico (id, revisao, campanha_id, versao_id, empresa_id, nome, email, whatsapp, status, pontuacao, faixa_id,
                         status_email, email_enviado_em, consentimento_em, iniciado_em, concluido_em, cargo_outro, tempo_cargo)
  select v.id::uuid, 0, c.id, ${banco.versao.id}, null, v.nome, v.email, v.whatsapp, 'CONCLUIDO', v.pontuacao, v.faixa,
         'ENVIADO', v.enviado, v.inicio, v.inicio, v.fim, false, v.tempo
    from (values`,
    linhasAberto,
    `) v(id, nome, email, whatsapp, pontuacao, faixa, inicio, fim, enviado, tempo)
    join campanha c on c.codigo = 'geral'`,
  ),
  inserir(
    'insert into resposta (diagnostico_id, pergunta_id, opcao_id, respondida_em)\n  select v.d::uuid, v.p, v.o, v.quando from (values',
    linhasResp,
    ') v(d, p, o, quando)',
  ),
  inserir(
    'insert into diagnostico_dimensao (diagnostico_id, dimensao_id, pontuacao)\n  select v.d::uuid, v.dim, v.pts from (values',
    linhasDim,
    ') v(d, dim, pts)',
  ),
);

// Os convites (todos importados da planilha e enviados no mesmo dia) e a linha do tempo de cada um.
const CRIADO = { d: 100, s: 9 * HORA + 12 * 60 };
const ENVIADO = { d: 99, s: 8 * HORA + 30 * 60 };
const linhasConvite = [];
const linhasEvento = [];
lideres.forEach((l, i) => {
  const enviado = ENVIADO.s + i * 2;
  const evento = (tipo, d, s, detalhe = null) => linhasEvento.push([texto(l.token), texto(tipo), em(d, s), texto(detalhe)]);
  evento('CRIADO', CRIADO.d, CRIADO.s, 'Importado da planilha.');
  evento('ENVIADO', ENVIADO.d, enviado, `Para ${l.email}.`);
  let primeiro = null;
  let ultimo = null;
  let acessos = 0;
  if (l.respondeu) {
    const antes = chance(0.25) ? Math.min(ENVIADO.d, l.respondeuHa + inteiro(1, 5)) : null;
    primeiro = antes !== null ? { d: antes, s: inteiro(9 * HORA, 20 * HORA) } : { d: l.respondeuHa, s: l.respondeuAs - inteiro(30, 600) };
    ultimo = { d: l.respondeuHa, s: l.respondeuAs };
    acessos = antes !== null ? inteiro(2, 3) : 1;
    evento('ABERTO', primeiro.d, primeiro.s, chance(0.6) ? 'Pelo celular.' : 'Pelo computador.');
    evento('COMECOU_RESPONDER', l.respondeuHa, l.respondeuAs, `Respondeu ${banco.perguntas.length} de ${banco.perguntas.length} perguntas.`);
    evento('CONCLUIDO', l.respondeuHa, l.respondeuAs + l.duracao);
    evento('RESULTADO_ENVIADO', l.respondeuHa, l.respondeuAs + l.duracao + 30, `Para ${l.email}, com o PDF.`);
  } else if (l.situacao === 'ABRIU') {
    primeiro = { d: inteiro(60, 98), s: inteiro(8 * HORA, 21 * HORA) };
    acessos = inteiro(1, 2);
    ultimo = acessos > 1 ? { d: Math.max(2, primeiro.d - inteiro(3, 30)), s: inteiro(8 * HORA, 21 * HORA) } : primeiro;
    evento('ABERTO', primeiro.d, primeiro.s, chance(0.5) ? 'Pelo celular.' : 'Pelo computador.');
  } else if (l.situacao === 'COMECOU') {
    primeiro = { d: l.comecouHa, s: l.comecouAs - inteiro(20, 300) };
    ultimo = { d: l.comecouHa, s: l.comecouAs };
    acessos = 1;
    evento('ABERTO', primeiro.d, primeiro.s, 'Pelo celular.');
    evento('COMECOU_RESPONDER', l.comecouHa, l.comecouAs + 45, `Respondeu 1 de ${banco.perguntas.length} perguntas.`);
  }
  linhasConvite.push([
    texto(l.token), texto(l.nome), texto(l.email), texto(l.cargo), em(CRIADO.d, CRIADO.s), em(ENVIADO.d, enviado),
    primeiro ? em(primeiro.d, primeiro.s) : 'null::timestamptz', ultimo ? em(ultimo.d, ultimo.s) : 'null::timestamptz', acessos,
    l.diag ? `${texto(l.diag.id)}::uuid` : 'null::uuid',
  ]);
});
sql.push(
  inserir(
    `insert into convite (campanha_id, token, nome, email, cargo_id, cargo_outro, criado_em, enviado_em, envios,
                     primeiro_acesso_em, ultimo_acesso_em, acessos, diagnostico_id, origem)
  select c.id, v.token, v.nome, v.email, g.id, false, v.criado, v.enviado, 1, v.primeiro, v.ultimo, v.acessos, v.diag, 'PLANILHA'
    from (values`,
    linhasConvite,
    `) v(token, nome, email, cargo, criado, enviado, primeiro, ultimo, acessos, diag)
    join campanha c on c.codigo = ${texto(CODIGO)}
    join cargo g on g.empresa_id = c.empresa_id and g.nome = v.cargo`,
  ),
  inserir(
    'insert into convite_evento (convite_id, tipo, quando, detalhe)\n  select c.id, v.tipo, v.quando, v.detalhe from (values',
    linhasEvento,
    ') v(token, tipo, quando, detalhe) join convite c on c.token = v.token',
  ),
);

// As contas do portal, o que cada uma guarda (onde parou, curtidas, Minha lista) e o uso.
const comConta = respondentes.filter((l) => l.perfil && l.perfil !== 'SEM_CONTA' && l.perfil !== 'VOCE');
sql.push(
  inserir(
    'insert into portal_conta (email, nome, senha_hash, criada_em, credenciais_em, ultimo_acesso, ativa)\n  select v.email, v.nome, v.senha, v.criada, v.criada, v.ultimo, true from (values',
    comConta.map((l) => {
      // o sorteio da senha inútil vem sempre, para as outras saírem iguais com ou sem as senhas de verdade
      const inutil = senhaInutil();
      return [texto(l.email), texto(l.nome), texto(l.senha ?? inutil), em(l.contaHa, l.contaAs), em(l.ultimoAcesso.d, l.ultimoAcesso.s)];
    }),
    ') v(email, nome, senha, criada, ultimo)',
  ),
);

function dadosDoPortal(l) {
  const progresso = [...l.progresso].map(([slug, p]) => {
    const campos = [
      `'aula', ${texto(p.aula)}`,
      `'segundos', ${p.segundos}`,
      `'duracao', ${p.duracao}`,
      `'quando', ${ms(p.quando.d, p.quando.s)}`,
      ...(p.concluido ? ["'concluido', true", `'concluidoEm', ${ms(p.concluidoEm.d, p.concluidoEm.s)}`] : []),
    ];
    return `${texto(slug)}, jsonb_build_object(${campos.join(', ')})`;
  });
  // de 40 em 40 pares: o jsonb_build_object aceita no máximo 100 argumentos
  const pares = [...l.provas].map(
    ([chave, p]) => `${texto(chave)}, jsonb_build_object('acertos', ${p.acertos}, 'total', ${p.total}, 'quando', ${ms(p.quando.d, p.quando.s)})`,
  );
  const provas = [];
  for (let i = 0; i < pares.length; i += 40) provas.push(`jsonb_build_object(${pares.slice(i, i + 40).join(', ')})`);
  return `jsonb_build_object(
    'lista', ${texto(JSON.stringify(l.lista))}::jsonb,
    'avaliacoes', ${texto(JSON.stringify(Object.fromEntries(l.avaliacoes)))}::jsonb,
    'progresso', ${progresso.length ? `jsonb_build_object(${progresso.join(', ')})` : "'{}'::jsonb"},
    'provas', ${provas.length ? provas.join(' || ') : "'{}'::jsonb"},
    'lembretes', '[]'::jsonb, 'avisos', ${texto(JSON.stringify(l.avisos ?? []))}::jsonb${
      l.jornada ? `, 'jornada', ${texto(JSON.stringify(l.jornada))}::jsonb` : ''
    })::text`;
}
sql.push(
  inserir(
    'insert into portal_estado (conta_id, dados, atualizado_em)\n  select c.id, v.dados, v.quando from (values',
    comConta.map((l) => [texto(l.email), dadosDoPortal(l), em(l.ultimoAcesso.d, l.ultimoAcesso.s)]),
    ') v(email, dados, quando) join portal_conta c on c.email = v.email',
  ),
  inserir(
    'insert into portal_tentativa (conta_id, chave, conteudo, modulo, iniciada_em, terminada_em, acertos, total, aparelho, respostas)\n' +
      '  select c.id, v.chave::uuid, v.conteudo, v.modulo, pg_temp.em(v.d, v.de), pg_temp.em(v.d, v.ate), v.acertos, v.total, v.aparelho, v.respostas from (values',
    comConta.flatMap((l) =>
      l.tentativas.map((t) => [texto(l.email), texto(t.chave), texto(t.slug), t.numero, t.d, t.inicio, t.fim, t.acertos, t.total, texto(t.aparelho), texto(JSON.stringify(t.respostas))]),
    ),
    ') v(email, chave, conteudo, modulo, d, de, ate, acertos, total, aparelho, respostas) join portal_conta c on c.email = v.email',
  ),
  inserir(
    'insert into portal_uso (conta_id, hora, conteudo, aula, aparelho, segundos)\n  select c.id, pg_temp.em(v.d, v.h * 3600), v.conteudo, v.aula, v.aparelho, v.seg from (values',
    comConta.flatMap((l) => l.horas.map((h) => [texto(l.email), h.d, h.h, texto(h.conteudo), texto(h.aula), texto(h.aparelho), h.segundos])),
    ') v(email, d, h, conteudo, aula, aparelho, seg) join portal_conta c on c.email = v.email',
  ),
  inserir(
    'insert into portal_visita (conta_id, inicio, fim, aparelho, segundos)\n  select c.id, pg_temp.em(v.d, v.de), pg_temp.em(v.d, v.ate), v.aparelho, v.seg from (values',
    comConta.flatMap((l) => l.visitas.map((v) => [texto(l.email), v.d, v.de, v.ate, texto(v.aparelho), v.segundos])),
    ') v(email, d, de, ate, aparelho, seg) join portal_conta c on c.email = v.email',
  ),
);

// Os certificados já emitidos (com o código), com o retrato que CertificadosDoPortal.emitir guarda: o nome
// do conteúdo, a categoria, os mentores (um por linha), a duração somada das aulas e se tinha avaliação.
const linhasCertificado = comConta.flatMap((l) =>
  (l.certificados ?? []).map((c) => [texto(l.email), texto(c.conteudo), texto(c.codigo), em(c.cumpriu.d, c.cumpriu.s), em(c.emitido.d, c.emitido.s)]),
);
if (linhasCertificado.length) {
  sql.push(
    inserir(
      `insert into portal_certificado (codigo, conta_id, conteudo, nome, conteudo_nome, categoria, mentores, segundos, avaliado, concluido_em, emitido_em)
  select v.codigo, a.id, c.slug, a.nome, c.nome, k.nome,
         coalesce((select string_agg(m.nome, E'\\n' order by d.ordem)
                     from conteudo_do_mentor d join conteudo_mentor m on m.id = d.mentor_id where d.conteudo_id = c.id), ''),
         (select coalesce(sum(au.segundos), 0) from conteudo_modulo mo join conteudo_aula au on au.modulo_id = mo.id where mo.conteudo_id = c.id),
         exists(select 1 from conteudo_modulo mo join conteudo_pergunta p on p.modulo_id = mo.id where mo.conteudo_id = c.id),
         v.concluido, v.emitido
    from (values`,
      linhasCertificado,
      `) v(email, conteudo, codigo, concluido, emitido)
    join portal_conta a on a.email = v.email
    join conteudo c on c.slug = v.conteudo
    join conteudo_categoria k on k.id = c.categoria_id`,
    ),
  );
}

const linhasIndicacao = respondentes.flatMap((l) => l.indicacoes.map((i) => [texto(l.email), texto(i.conteudo), em(i.ha, i.as)]));
if (linhasIndicacao.length) {
  sql.push(
    inserir(
      'insert into portal_indicacao (email, conteudo, indicada_por, indicada_em)\n  select v.email, v.conteudo, ' +
        texto(QUEM_INDICA) +
        ', v.quando from (values',
      linhasIndicacao,
      ') v(email, conteudo, quando)',
    ),
  );
}
sql.push('commit;');
const script = sql.join('\n\n');

if (SO_SQL) {
  process.stdout.write(`${script}\n`);
  process.exit(0);
}

psql(script);

// As senhas de verdade vão para um arquivo fora do git, neste computador (nunca para a tela).
if (acessos.length) {
  const agora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' }).format(new Date());
  writeFileSync(
    ACESSO,
    [
      `Acesso de teste ao Portal do Líder (${PRODUCAO ? 'produção' : 'só o banco local'}; este arquivo fica fora do git)`,
      `Criado por scripts/dados-de-teste/popular.mjs${PRODUCAO ? ' --producao' : ''} em ${agora}. Rodar o script de novo troca as senhas.`,
      '',
      `Entre em ${ENDERECO}/portal-lider/entrar com o e-mail e a senha.`,
      '',
      ...acessos.flatMap((a) => [
        a.l.demo
          ? `${a.l.nome}: a Minha jornada cheia (mais de um ano de portal)`
          : `${a.l.nome}: chegou há ${a.l.contaHa} dias (mostra os primeiros passos)`,
        `  E-mail: ${a.l.email}`,
        `  Senha:  ${a.senha}`,
        '',
      ]),
    ].join('\n'),
    'utf8',
  );
}

// =================================================================== o resumo

const resumo = consultar(`
select json_build_object(
  'empresa', (select id from empresa where nome = ${texto(EMPRESA)}),
  'convites', (select count(*) from convite c join campanha p on p.id = c.campanha_id where p.codigo = ${texto(CODIGO)}),
  'contas', (select count(*) from portal_conta where email like '%@${DOMINIO}'),
  'horas', (select count(*) from portal_uso u join portal_conta c on c.id = u.conta_id where c.email like '%@${DOMINIO}'),
  'visitas', (select count(*) from portal_visita v join portal_conta c on c.id = v.conta_id where c.email like '%@${DOMINIO}'),
  'tentativas', (select count(*) from portal_tentativa t join portal_conta c on c.id = t.conta_id where c.email like '%@${DOMINIO}'),
  'indicacoes', (select count(*) from portal_indicacao where email like '%@${DOMINIO}'),
  'certificados', (select count(*) from portal_certificado p join portal_conta c on c.id = p.conta_id where c.email like '%@${DOMINIO}')
);`);

const porSituacao = {};
for (const l of respondentes.filter((x) => x.perfil !== 'VOCE')) {
  const s = SITUACAO_ESPERADA[l.perfil];
  porSituacao[s] = (porSituacao[s] ?? 0) + 1;
}
const ROTULOS = { SEM_CONTA: 'sem acesso', PAROU: 'parou', DESACELEROU: 'desacelerou', EM_RITMO: 'em ritmo', ACELERANDO: 'acelerando' };
console.log(`Pronto: "${EMPRESA}" (id ${resumo.empresa}), link dos líderes /c/${CODIGO}.`);
console.log(
  `  ${resumo.convites} líderes: ${respondentes.length} responderam${voce ? ' (você incluído)' : ''} e ${lideres.length - respondentes.length} ainda não.`,
);
console.log(`  No portal: ${Object.entries(ROTULOS).map(([k, r]) => `${porSituacao[k] ?? 0} ${r}`).join(', ')}${voce ? ', mais você (o seu uso de verdade)' : ''}.`);
console.log(`  ${resumo.contas} contas de teste, ${resumo.horas} horas com vídeo, ${resumo.visitas} visitas, ${resumo.tentativas} tentativas de avaliação e ${resumo.indicacoes} indicações da equipe.`);
{
  const p = [...demo.progresso.values()];
  const concluidos = p.filter((x) => x.concluido).length;
  console.log(
    `  ${demo.nome}, a líder de demonstração: ${concluidos} conteúdos concluídos, ${p.length - concluidos} em andamento, ` +
      `${demo.tentativas.length} tentativas, ${resumo.certificados} certificados emitidos e ${demo.abertos.length + 1} diagnósticos.`,
  );
}
if (acessos.length) console.log(`  Para entrar no portal como ${acessos.map((a) => a.l.nome).join(' ou ')}: o e-mail e a senha estão em ${ACESSO}.`);
console.log(`  Veteranos (o acesso há mais de um ano): ${veteranos.map((l) => `${l.nome} (${Math.floor(l.contaHa / 30.44)} meses)`).join(', ')}.`);
if (SEU_EMAIL && !banco.voce?.temConta) console.log(`  Atenção: ${SEU_EMAIL} ainda não tem conta no portal; crie o acesso para o seu uso aparecer na aba.`);
if (tentativasExtras > 0) console.log(`  (${tentativasExtras} sorteios refeitos para cada líder cair na situação certa.)`);
