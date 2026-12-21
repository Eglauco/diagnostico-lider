#!/usr/bin/env node
/**
 * Mais dados de teste para demonstrar o painel, além da Vale Norte do popular.mjs:
 *
 * - duas empresas só com o diagnóstico: a Serra Clara Alimentos, com todos os convidados respondidos e a
 *   avaliação encerrada (o consolidado pronto), e a Horizonte Saúde, no meio da avaliação (quem
 *   respondeu, quem começou, quem só abriu o convite e quem nem abriu);
 * - as respostas pelo link aberto (o Diagnóstico geral), de gente de várias empresas, nos últimos 4 meses;
 * - dois palcos na Vale Norte: o da convenção, encerrado, com a plateia, e um aberto, sem respostas, para
 *   testar ao vivo com o celular.
 *
 * Nenhum e-mail sai: as empresas não têm gestor nem prazo, os e-mails são @*.example (não existem) e o
 * palco não manda e-mail. As datas são relativas a hoje; rodar de novo apaga e cria tudo outra vez.
 * Tokens dos convites, ids e as chaves do telão vêm do sorteio do sistema (não dá para adivinhar).
 *
 *   node scripts/dados-de-teste/demonstracao.mjs [--producao]            cria (ou recria)
 *   node scripts/dados-de-teste/demonstracao.mjs --limpar [--producao]   só apaga
 *   node scripts/dados-de-teste/demonstracao.mjs --sql [--producao]      mostra o SQL, sem rodar
 *
 * Rode depois do popular.mjs (os palcos são da Vale Norte). O banco é o mesmo do popular.mjs: o local
 * (PGHOST etc.) ou, com --producao, o do Railway, pelo railway ssh no serviço Postgres.
 */
import { spawnSync } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

// =================================================================== o que o script cria

const FUSO = 'America/Sao_Paulo';
const HORA = 3600;
/** A empresa do popular.mjs: os palcos ficam nela. */
const VALE_NORTE = 'Vale Norte Logística (teste)';

const TEMPOS_NO_CARGO = [
  ['MENOS_DE_1', 15],
  ['DE_1_A_2', 30],
  ['DE_3_A_5', 35],
  ['MAIS_DE_5', 20],
];

/**
 * As empresas só com o diagnóstico. respostas: entre quantos dias atrás (do primeiro ao último).
 * encerradaHa: o prazo que já passou (sem gestor, o consolidado não sai por e-mail; com todos
 * respondidos, não há lembrete).
 */
const EMPRESAS = [
  {
    nome: 'Serra Clara Alimentos (teste)',
    codigo: 'serraclara',
    campanha: 'Serra Clara Alimentos — líderes 2026 (teste)',
    dominio: 'serraclara.example',
    whatsapp: '5500903',
    criadaHa: 52,
    enviadoHa: 50,
    encerradaHa: 28,
    respondidos: 32,
    pendentes: [],
    respostas: [49, 30],
    faixas: [['TRAVADA', 22], ['PLATO', 53], ['ASCENSAO', 25]],
    cargos: [['Líder de produção', 12], ['Supervisor', 9], ['Coordenador', 6], ['Gerente', 4], ['Diretor', 1]],
  },
  {
    nome: 'Horizonte Saúde (teste)',
    codigo: 'horizontesaude',
    campanha: 'Horizonte Saúde — líderes 2026 (teste)',
    dominio: 'horizontesaude.example',
    whatsapp: '5500904',
    criadaHa: 13,
    enviadoHa: 12,
    respondidos: 26,
    pendentes: [['NAO_ABRIU', 9], ['ABRIU', 6], ['COMECOU', 3]],
    respostas: [12, 1],
    faixas: [['TRAVADA', 40], ['PLATO', 44], ['ASCENSAO', 16]],
    cargos: [['Coordenador de enfermagem', 14], ['Supervisor', 12], ['Gerente de unidade', 10], ['Gerente', 6], ['Diretor', 2]],
  },
];

/** Quem respondeu pelo link aberto: a empresa que digitou (ou nenhuma) e o domínio do e-mail. */
const LINK_ABERTO = {
  quantos: 96,
  dias: [120, 1],
  faixas: [['TRAVADA', 30], ['PLATO', 45], ['ASCENSAO', 25]],
  whatsapp: '5500905',
  empresas: [
    ['Construtora Pedra Lisa (teste)', 'pedralisa.example', 3],
    ['Banco Ipê Roxo (teste)', 'iperoxo.example', 3],
    ['Transportes Rota Sul (teste)', 'rotasul.example', 2],
    ['Agro Cerrado Vivo (teste)', 'cerradovivo.example', 2],
    ['Rede Farma Bem (teste)', 'farmabem.example', 2],
    ['Nuvem Clara Tecnologia (teste)', 'nuvemclara.example', 3],
    ['Hotéis Mar Aberto (teste)', 'maraberto.example', 1],
    ['Energia Ventos do Norte (teste)', 'ventosdonorte.example', 2],
    ['Escola Saber Mais (teste)', 'sabermais.example', 1],
    ['Casa Feliz Varejo (teste)', 'casafeliz.example', 2],
    [null, 'email.example', 3],
  ],
};

/**
 * Os palcos da Vale Norte. A convenção: criada na véspera, a plateia respondendo em 20 minutos (a maioria
 * logo no começo) e o palco encerrado no fim da palestra. O aberto: sem respostas, para testar ao vivo.
 */
const PALCOS = [
  {
    titulo: 'Convenção de líderes Vale Norte 2026',
    criadoHa: 16,
    criadoAs: 14 * HORA + 5 * 60,
    diaHa: 15,
    inicio: 19 * HORA + 12 * 60,
    fim: 19 * HORA + 32 * 60,
    encerradoAs: 19 * HORA + 58 * 60,
    respostas: 148,
    faixas: [['TRAVADA', 28], ['PLATO', 52], ['ASCENSAO', 20]],
  },
  { titulo: 'Encontro de líderes de dezembro', criadoHa: 1, criadoAs: 16 * HORA + 40 * 60, respostas: 0 },
];

/** Os nomes fictícios (nenhum repete os da Vale Norte nem os dos mentores). */
const PRIMEIROS = [
  'Adriana', 'Alessandro', 'Amanda', 'André', 'Antônio', 'Beatriz', 'Benedito', 'Camila', 'Carlos', 'Cecília',
  'Cláudia', 'Cristiano', 'Denise', 'Douglas', 'Edson', 'Elisa', 'Emerson', 'Fabiana', 'Flávia', 'Francisco',
  'Gilberto', 'Giovana', 'Heloísa', 'Hélio', 'Irene', 'Ivan', 'Jaqueline', 'Joana', 'José Carlos', 'Júlio',
  'Kátia', 'Laura', 'Lucas', 'Luciana', 'Luís Fernando', 'Manuela', 'Márcia', 'Mateus', 'Michele', 'Milton',
  'Mônica', 'Nelson', 'Patrícia', 'Pedro', 'Regina', 'Ricardo', 'Roberta', 'Rogério', 'Sandra', 'Sérgio',
  'Silvana', 'Sofia', 'Teresa', 'Ulisses', 'Vera', 'Vitor', 'Viviane', 'Washington', 'Zilda', 'Érica',
];
const SOBRENOMES = [
  'Abreu', 'Almeida', 'Andrade', 'Araújo', 'Azevedo', 'Barbosa', 'Bezerra', 'Borges', 'Bragança', 'Calado',
  'Campos', 'Castro', 'Costa', 'Cunha', 'Diniz', 'Duarte', 'Estrela', 'Evangelista', 'Farias', 'Fonseca',
  'Freitas', 'Galvão', 'Gomes', 'Gonçalves', 'Holanda', 'Jardim', 'Lopes', 'Machado', 'Marques', 'Martins',
  'Mattos', 'Miranda', 'Moreira', 'Nascimento', 'Neves', 'Novaes', 'Oliveira', 'Pedrosa', 'Pereira', 'Pinto',
  'Queiroz', 'Ramos', 'Reis', 'Ribeiro', 'Rocha', 'Rodrigues', 'Santana', 'Santos', 'Sena', 'Silveira',
  'Soares', 'Souza', 'Teles', 'Távora', 'Valente', 'Vieira', 'Xavier', 'Zanetti', 'Correia', 'Brito',
];

// =================================================================== argumentos e banco

const args = process.argv.slice(2);
const SO_LIMPAR = args.includes('--limpar');
const SO_SQL = args.includes('--sql');
const PRODUCAO = args.includes('--producao');
const RAILWAY = { projeto: process.env.RAILWAY_PROJETO ?? '81753154-adda-4a24-9a6a-085b73a993cd', ambiente: 'production', servico: 'Postgres' };

function sair(mensagem) {
  process.stderr.write(`${mensagem}\n`);
  process.exit(1);
}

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
/** O CLI do Railway: o railway.exe que o npm instala (o "railway" do PATH é um atalho .cmd, que o spawn não roda). */
function acharRailway() {
  if (process.env.RAILWAY) return process.env.RAILWAY;
  const global = join(dirname(process.execPath), 'node_modules', '@railway', 'cli', 'bin', 'railway.exe');
  return existsSync(global) ? global : 'railway';
}
const AMBIENTE = {
  ...process.env,
  PGHOST: process.env.PGHOST ?? 'localhost',
  PGPORT: process.env.PGPORT ?? '5432',
  PGDATABASE: process.env.PGDATABASE ?? 'diagnostico_lider',
  PGUSER: process.env.PGUSER ?? 'postgres',
  PGPASSWORD: process.env.PGPASSWORD ?? 'root',
  PGCLIENTENCODING: 'UTF8',
};

/** Roda o SQL no psql (parando no primeiro erro) e devolve a saída; em produção, pelo railway ssh. */
function psql(sql, { consulta = false } = {}) {
  const opcoes = ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...(consulta ? ['-A', '-t'] : []), '-f', '-'];
  const [comando, argumentos, entrada] = PRODUCAO
    ? [
        acharRailway(),
        ['ssh', '-p', RAILWAY.projeto, '-e', RAILWAY.ambiente, '-s', RAILWAY.servico, '--', 'psql', '-h', 'localhost', ...opcoes],
        `set client_encoding = 'UTF8';\n${sql}`,
      ]
    : [acharPsql(), opcoes, sql];
  const r = spawnSync(comando, argumentos, { input: entrada, env: AMBIENTE, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error) sair(`Não deu para rodar o psql (${comando}): ${r.error.message}`);
  if (r.status !== 0) sair(`O psql parou com erro:\n${r.stderr}`);
  return r.stdout;
}
const consultar = (sql) => JSON.parse(psql(sql, { consulta: true }).trim() || 'null');

// =================================================================== SQL

const texto = (s) => (s === null || s === undefined ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const em = (d, s) => `pg_temp.em(${d}, ${Math.round(s)})`;

/** Um insert por blocos de linhas: "insert ... select ... from (values" + linhas + ") v(...) ...". */
function inserir(antes, linhas, depois) {
  const blocos = [];
  for (let i = 0; i < linhas.length; i += 400) {
    blocos.push(`${antes}\n${linhas.slice(i, i + 400).map((l) => `  (${l.join(', ')})`).join(',\n')}\n${depois};`);
  }
  return blocos.join('\n\n');
}

const DOMINIOS_DO_LINK = LINK_ABERTO.empresas.map(([, dominio]) => dominio);

/** Apaga o que este script cria: as duas empresas, as respostas do link aberto e os palcos da Vale Norte. */
const LIMPAR = `
do $$
declare
  emp bigint;
begin
  delete from palco_resposta where palco_id in (
    select p.id from palco p join empresa e on e.id = p.empresa_id
     where e.nome = ${texto(VALE_NORTE)} and p.titulo in (${PALCOS.map((p) => texto(p.titulo)).join(', ')}));
  delete from palco where titulo in (${PALCOS.map((p) => texto(p.titulo)).join(', ')})
     and empresa_id = (select id from empresa where nome = ${texto(VALE_NORTE)});
  delete from diagnostico
   where empresa_id is null and split_part(lower(email), '@', 2) in (${DOMINIOS_DO_LINK.map(texto).join(', ')});
  for emp in select id from empresa where nome in (${EMPRESAS.map((e) => texto(e.nome)).join(', ')}) loop
    delete from palco_resposta where palco_id in (select id from palco where empresa_id = emp);
    delete from palco where empresa_id = emp;
    delete from convite where campanha_id in (select id from campanha where empresa_id = emp);
    update diagnostico set substituido_por = null
     where substituido_por in (select id from diagnostico where empresa_id = emp or campanha_id in (select id from campanha where empresa_id = emp));
    delete from diagnostico where empresa_id = emp or campanha_id in (select id from campanha where empresa_id = emp);
    delete from campanha where empresa_id = emp;
    delete from empresa where id = emp;
  end loop;
end $$;
`;

const FUNCOES = `
-- "d dias atrás, s segundos depois da meia-noite" no horário de Brasília (o dia de hoje é o 0).
create function pg_temp.em(dias int, segundos int) returns timestamptz language sql stable as $$
  select ((date_trunc('day', now() at time zone '${FUSO}') - make_interval(days => dias) + make_interval(secs => segundos)) at time zone '${FUSO}')
$$;
`;

if (SO_LIMPAR) {
  psql(`begin;\n${LIMPAR}\ncommit;\n`);
  console.log(`Pronto: ${EMPRESAS.map((e) => `"${e.nome}"`).join(' e ')}, as respostas de teste do link aberto e os palcos de teste da Vale Norte foram apagados.`);
  process.exit(0);
}

// =================================================================== o acaso (repetível no formato; ids e tokens do sistema)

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
const acaso = mulberry32(20261210);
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
/** Um dia entre "de" e "ate" dias atrás, mais perto do primeiro (quem responde, responde logo). */
const diaCedo = (de, ate) => Math.max(ate, de - Math.floor(acaso() ** 2 * (de - ate + 1)));

/** Do sistema, não da semente: os tokens dos convites, o código do palco e a chave do telão. */
const sorteio = (alfabeto, n) => Array.from({ length: n }, () => alfabeto[randomInt(alfabeto.length)]).join('');
const ALFANUMERICO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
/** Os alfabetos do PalcoService: o código sem vogais (nenhuma palavra no telão) e a chave do telão. */
const ALFABETO_CODIGO = '23456789bcdfghjkmnpqrstvwxz';
const ALFABETO_CHAVE = '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';

// =================================================================== o banco de hoje

const banco = consultar(`
with principal as (
  select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
   where q.codigo = 'carreira-lider' and v.status = 'PUBLICADA' order by v.numero desc limit 1
), relampago as (
  select v.id from questionario_versao v join questionario q on q.id = v.questionario_id
   where q.codigo = 'palco-relampago' and v.status = 'PUBLICADA' order by v.numero desc limit 1
)
select json_build_object(
  'principal', json_build_object(
    'versao', (select id from principal),
    'questionario', (select questionario_id from questionario_versao where id = (select id from principal)),
    'perguntas', (select json_agg(json_build_object('id', p.id, 'dimensao', p.dimensao_id,
        'opcoes', (select json_agg(json_build_object('id', o.id, 'pontos', o.pontos) order by o.ordem) from opcao o where o.pergunta_id = p.id))
        order by p.ordem) from pergunta p where p.versao_id = (select id from principal)),
    'faixas', (select json_agg(json_build_object('id', f.id, 'codigo', f.codigo, 'min', f.pontuacao_minima, 'max', f.pontuacao_maxima))
        from faixa_resultado f where f.versao_id = (select id from principal))),
  'palco', json_build_object(
    'versao', (select id from relampago),
    'perguntas', (select json_agg(json_build_object('id', p.id, 'dimensao', p.dimensao_id,
        'opcoes', (select json_agg(json_build_object('id', o.id, 'pontos', o.pontos) order by o.ordem) from opcao o where o.pergunta_id = p.id))
        order by p.ordem) from pergunta p where p.versao_id = (select id from relampago)),
    'faixas', (select json_agg(json_build_object('id', f.id, 'codigo', f.codigo, 'min', f.pontuacao_minima, 'max', f.pontuacao_maxima))
        from faixa_resultado f where f.versao_id = (select id from relampago))),
  'valeNorte', (select id from empresa where nome = ${texto(VALE_NORTE)}),
  'linkAberto', exists(select 1 from campanha where codigo = 'geral'),
  'codigosDePalco', (select coalesce(json_agg(codigo), '[]'::json) from palco)
);`);

for (const q of ['principal', 'palco']) {
  if (!banco[q]?.versao || !banco[q].perguntas?.length || !banco[q].faixas?.length) sair(`O questionário "${q}" está sem versão publicada, perguntas ou faixas.`);
}
if (!banco.valeNorte) sair(`Falta a "${VALE_NORTE}": rode antes o popular.mjs${PRODUCAO ? ' --producao' : ''}.`);
if (!banco.linkAberto) sair('Falta a campanha do link aberto ("geral").');

// =================================================================== as respostas

/** O índice de 0 a 100 (como a CalculadoraResultado): a pior resposta vale 0 e a melhor 100. */
function indice(pontos, possiveis) {
  const minimo = possiveis.reduce((t, ps) => t + Math.min(...ps), 0);
  const maximo = possiveis.reduce((t, ps) => t + Math.max(...ps), 0);
  if (maximo === minimo) return 100;
  const obtido = pontos.reduce((t, p) => t + p, 0);
  return Math.round(Math.min(100, Math.max(0, (100 * (obtido - minimo)) / (maximo - minimo))));
}

/** As escolhas de uma pessoa que cai na faixa sorteada, a pontuação, a faixa e (no diagnóstico) as dimensões. */
function respostas(questionario, pesos) {
  const possiveis = questionario.perguntas.map((p) => p.opcoes.map((o) => o.pontos));
  const alvo = pesado(pesos);
  const faixaAlvo = questionario.faixas.find((f) => f.codigo === alvo) ?? umDe(questionario.faixas);
  let pontos = null;
  for (let t = 0; !pontos && t < 500; t++) {
    const tentativa = possiveis.map((ps) => umDe(ps));
    const p = indice(tentativa, possiveis);
    if (p >= faixaAlvo.min && p <= faixaAlvo.max) pontos = tentativa;
  }
  pontos ??= possiveis.map((ps) => umDe(ps));
  const pontuacao = indice(pontos, possiveis);
  const faixa = questionario.faixas.find((f) => pontuacao >= f.min && pontuacao <= f.max);
  const escolhas = questionario.perguntas.map((p, i) => ({ pergunta: p.id, opcao: p.opcoes.find((o) => o.pontos === pontos[i]).id }));
  const porDimensao = new Map();
  questionario.perguntas.forEach((p, i) => {
    if (p.dimensao === null) return;
    const d = porDimensao.get(p.dimensao) ?? { pontos: [], possiveis: [] };
    d.pontos.push(pontos[i]);
    d.possiveis.push(possiveis[i]);
    porDimensao.set(p.dimensao, d);
  });
  const dimensoes = [...porDimensao].map(([id, d]) => ({ id, pontuacao: indice(d.pontos, d.possiveis) }));
  return { pontuacao, faixa: faixa?.id ?? null, escolhas, dimensoes };
}

// =================================================================== as pessoas

const nomesUsados = new Set();
function nomeNovo() {
  for (let t = 0; t < 10_000; t++) {
    const nome = `${umDe(PRIMEIROS)} ${umDe(SOBRENOMES)}`;
    if (!nomesUsados.has(nome)) {
      nomesUsados.add(nome);
      return nome;
    }
  }
  return sair('Faltam combinações de nomes.');
}
const emailsUsados = new Set();
function emailDe(nome, dominio) {
  const partes = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s+/);
  let base = `${partes[0]}.${partes.at(-1)}`;
  for (let n = 2; emailsUsados.has(`${base}@${dominio}`); n++) base = `${partes[0]}.${partes.at(-1)}${n}`;
  emailsUsados.add(`${base}@${dominio}`);
  return `${base}@${dominio}`;
}
const tokens = new Set();
function token() {
  let t;
  do t = sorteio(ALFANUMERICO, 10);
  while (tokens.has(t));
  tokens.add(t);
  return t;
}

const sql = ['begin;', LIMPAR, FUNCOES];
const linhasDiag = [];
const linhasResp = [];
const linhasDim = [];
const linhasConvite = [];
const linhasEvento = [];
const total = banco.principal.perguntas.length;

for (const empresa of EMPRESAS) {
  const pendentes = embaralhar(repetir(empresa.pendentes));
  const quantos = empresa.respondidos + pendentes.length;
  const pessoas = Array.from({ length: quantos }, (_, i) => {
    const nome = nomeNovo();
    return {
      nome,
      email: emailDe(nome, empresa.dominio),
      whatsapp: `${empresa.whatsapp}${String(i + 1).padStart(6, '0')}`,
      cargo: pesado(empresa.cargos),
      tempo: pesado(TEMPOS_NO_CARGO),
      token: token(),
      situacao: i < empresa.respondidos ? 'RESPONDEU' : pendentes[i - empresa.respondidos],
    };
  });
  embaralhar(pessoas);

  sql.push(`
insert into empresa (nome, criado_em, avaliacao_encerra_em)
  values (${texto(empresa.nome)}, ${em(empresa.criadaHa, 10 * HORA)}, ${empresa.encerradaHa ? em(empresa.encerradaHa, 18 * HORA) : 'null'});
insert into campanha (codigo, nome, questionario_id, empresa_id, ativa, criado_em)
  select ${texto(empresa.codigo)}, ${texto(empresa.campanha)}, ${banco.principal.questionario}, id, true, ${em(empresa.criadaHa, 10 * HORA + 600)}
    from empresa where nome = ${texto(empresa.nome)};
${inserir(
  'insert into cargo (empresa_id, nome, ordem, criado_em)\n  select e.id, v.nome, v.ordem, ' + em(empresa.criadaHa, 10 * HORA + 300) + ' from (values',
  empresa.cargos.map(([nome], i) => [texto(nome), i]),
  `) v(nome, ordem) join empresa e on e.nome = ${texto(empresa.nome)}`,
)}`);

  const criado = { d: empresa.criadaHa, s: 10 * HORA + 20 * 60 };
  const enviado = { d: empresa.enviadoHa, s: 8 * HORA + 30 * 60 };
  pessoas.forEach((l, i) => {
    const evento = (tipo, d, s, detalhe = null) => linhasEvento.push([texto(l.token), texto(tipo), em(d, s), texto(detalhe)]);
    evento('CRIADO', criado.d, criado.s + i * 2, 'Importado da planilha.');
    evento('ENVIADO', enviado.d, enviado.s + i * 2, `Para ${l.email}.`);
    let primeiro = null;
    let ultimo = null;
    let acessos = 0;
    let diag = null;
    if (l.situacao === 'RESPONDEU') {
      const r = respostas(banco.principal, empresa.faixas);
      const ha = diaCedo(empresa.respostas[0], empresa.respostas[1]);
      // no dia do envio, só depois de o convite chegar
      const ini = inteiro(ha === enviado.d ? enviado.s + 15 * 60 : 7 * HORA + 30 * 60, 21 * HORA + 30 * 60);
      const fim = ini + inteiro(80, 320);
      diag = randomUUID();
      linhasDiag.push([
        texto(diag), texto(l.nome), texto(l.email), texto(l.whatsapp), "'CONCLUIDO'", r.pontuacao, r.faixa ?? 'null::bigint',
        "'ENVIADO'", em(ha, fim + 30), em(ha, ini), em(ha, fim), texto(l.cargo), texto(l.tempo), texto(empresa.codigo),
      ]);
      r.escolhas.forEach((e, k) => linhasResp.push([texto(diag), e.pergunta, e.opcao, em(ha, ini + 30 + k * Math.floor((fim - ini - 40) / total))]));
      r.dimensoes.forEach((d) => linhasDim.push([texto(diag), d.id, d.pontuacao]));
      primeiro = chance(0.3) ? { d: Math.min(enviado.d, ha + inteiro(1, 4)), s: inteiro(9 * HORA, 20 * HORA) } : { d: ha, s: ini - inteiro(30, 600) };
      ultimo = { d: ha, s: ini };
      acessos = primeiro.d === ha ? 1 : inteiro(2, 3);
      evento('ABERTO', primeiro.d, primeiro.s, chance(0.65) ? 'Pelo celular.' : 'Pelo computador.');
      evento('COMECOU_RESPONDER', ha, ini, `Respondeu ${total} de ${total} perguntas.`);
      evento('CONCLUIDO', ha, fim);
      evento('RESULTADO_ENVIADO', ha, fim + 30, `Para ${l.email}, com o PDF.`);
    } else if (l.situacao === 'ABRIU') {
      primeiro = { d: inteiro(1, empresa.enviadoHa), s: inteiro(9 * HORA, 21 * HORA) };
      acessos = inteiro(1, 2);
      ultimo = acessos > 1 ? { d: Math.max(1, primeiro.d - inteiro(1, 4)), s: inteiro(9 * HORA, 21 * HORA) } : primeiro;
      evento('ABERTO', primeiro.d, primeiro.s, chance(0.5) ? 'Pelo celular.' : 'Pelo computador.');
    } else if (l.situacao === 'COMECOU') {
      const r = respostas(banco.principal, empresa.faixas);
      const ha = inteiro(1, empresa.enviadoHa - 1);
      const ini = inteiro(8 * HORA, 21 * HORA);
      diag = randomUUID();
      linhasDiag.push([
        texto(diag), texto(l.nome), texto(l.email), texto(l.whatsapp), "'EM_ANDAMENTO'", 'null::int', 'null::bigint',
        "'NAO_ENVIADO'", 'null::timestamptz', em(ha, ini), 'null::timestamptz', texto(l.cargo), texto(l.tempo), texto(empresa.codigo),
      ]);
      linhasResp.push([texto(diag), r.escolhas[0].pergunta, r.escolhas[0].opcao, em(ha, ini + 40)]);
      primeiro = { d: ha, s: ini - inteiro(20, 300) };
      ultimo = { d: ha, s: ini };
      acessos = 1;
      evento('ABERTO', primeiro.d, primeiro.s, 'Pelo celular.');
      evento('COMECOU_RESPONDER', ha, ini + 40, `Respondeu 1 de ${total} perguntas.`);
    }
    linhasConvite.push([
      texto(l.token), texto(l.nome), texto(l.email), texto(l.cargo), em(criado.d, criado.s + i * 2), em(enviado.d, enviado.s + i * 2),
      primeiro ? em(primeiro.d, primeiro.s) : 'null::timestamptz', ultimo ? em(ultimo.d, ultimo.s) : 'null::timestamptz', acessos,
      diag ? `${texto(diag)}::uuid` : 'null::uuid', texto(empresa.codigo),
    ]);
  });
}

// Os diagnósticos das empresas (concluídos e começados), pelo convite de cada um. Sem WhatsApp: desde a V47 o
// diagnóstico da empresa não pede o número.
sql.push(
  inserir(
    `insert into diagnostico (id, revisao, campanha_id, versao_id, empresa_id, nome, email, whatsapp, status, pontuacao, faixa_id,
                         status_email, email_enviado_em, consentimento_em, iniciado_em, concluido_em, cargo_id, cargo_outro, tempo_cargo)
  select v.id::uuid, 0, c.id, ${banco.principal.versao}, c.empresa_id, v.nome, v.email, null, v.status, v.pontuacao, v.faixa,
         v.status_email, v.enviado, v.inicio, v.inicio, v.fim, g.id, false, v.tempo
    from (values`,
    linhasDiag,
    `) v(id, nome, email, whatsapp, status, pontuacao, faixa, status_email, enviado, inicio, fim, cargo, tempo, campanha)
    join campanha c on c.codigo = v.campanha
    join cargo g on g.empresa_id = c.empresa_id and g.nome = v.cargo`,
  ),
);

// O link aberto: gente de várias empresas (a que cada um digitou), nos últimos meses.
const linhasAberto = [];
const empresasDoLink = LINK_ABERTO.empresas.map(([nome, dominio, peso]) => [[nome, dominio], peso]);
for (let i = 0; i < LINK_ABERTO.quantos; i++) {
  const [empresaInformada, dominio] = pesado(empresasDoLink);
  const nome = nomeNovo();
  const email = emailDe(nome, dominio);
  const r = respostas(banco.principal, LINK_ABERTO.faixas);
  const ha = inteiro(LINK_ABERTO.dias[1], LINK_ABERTO.dias[0]);
  const ini = inteiro(7 * HORA, 22 * HORA + 30 * 60);
  const fim = ini + inteiro(80, 320);
  const id = randomUUID();
  linhasAberto.push([
    texto(id), texto(nome), texto(email), texto(`${LINK_ABERTO.whatsapp}${String(i + 1).padStart(6, '0')}`), texto(empresaInformada),
    r.pontuacao, r.faixa ?? 'null::bigint', em(ha, ini), em(ha, fim), em(ha, fim + 30),
  ]);
  r.escolhas.forEach((e, k) => linhasResp.push([texto(id), e.pergunta, e.opcao, em(ha, ini + 30 + k * Math.floor((fim - ini - 40) / total))]));
  r.dimensoes.forEach((d) => linhasDim.push([texto(id), d.id, d.pontuacao]));
}
sql.push(
  inserir(
    `insert into diagnostico (id, revisao, campanha_id, versao_id, empresa_id, nome, email, whatsapp, empresa_informada, status, pontuacao,
                         faixa_id, status_email, email_enviado_em, consentimento_em, iniciado_em, concluido_em, cargo_outro)
  select v.id::uuid, 0, c.id, ${banco.principal.versao}, null, v.nome, v.email, v.whatsapp, v.empresa, 'CONCLUIDO', v.pontuacao,
         v.faixa, 'ENVIADO', v.enviado, v.inicio, v.inicio, v.fim, false
    from (values`,
    linhasAberto,
    `) v(id, nome, email, whatsapp, empresa, pontuacao, faixa, inicio, fim, enviado)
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
  inserir(
    `insert into convite (campanha_id, token, nome, email, cargo_id, cargo_outro, criado_em, enviado_em, envios,
                     primeiro_acesso_em, ultimo_acesso_em, acessos, diagnostico_id, origem)
  select c.id, v.token, v.nome, v.email, g.id, false, v.criado, v.enviado, 1, v.primeiro, v.ultimo, v.acessos, v.diag, 'PLANILHA'
    from (values`,
    linhasConvite,
    `) v(token, nome, email, cargo, criado, enviado, primeiro, ultimo, acessos, diag, campanha)
    join campanha c on c.codigo = v.campanha
    join cargo g on g.empresa_id = c.empresa_id and g.nome = v.cargo`,
  ),
  inserir(
    'insert into convite_evento (convite_id, tipo, quando, detalhe)\n  select c.id, v.tipo, v.quando, v.detalhe from (values',
    linhasEvento,
    ') v(token, tipo, quando, detalhe) join convite c on c.token = v.token',
  ),
);

// Os palcos da Vale Norte: o código e a chave do telão do sorteio do sistema, como o PalcoService faz.
const codigosUsados = new Set(banco.codigosDePalco);
const linhasPalco = [];
const linhasPlateia = [];
const linhasEscolha = [];
for (const palco of PALCOS) {
  let codigo;
  do codigo = sorteio(ALFABETO_CODIGO, 5);
  while (codigosUsados.has(codigo));
  codigosUsados.add(codigo);
  linhasPalco.push([
    texto(codigo), texto(sorteio(ALFABETO_CHAVE, 24)), texto(palco.titulo), em(palco.criadoHa, palco.criadoAs),
    palco.encerradoAs ? em(palco.diaHa, palco.encerradoAs) : 'null::timestamptz',
  ]);
  for (let i = 0; i < palco.respostas; i++) {
    const r = respostas(banco.palco, palco.faixas);
    // a maioria responde nos primeiros minutos, quando o QR Code aparece no telão
    const quando = palco.inicio + Math.floor(acaso() ** 2.2 * (palco.fim - palco.inicio));
    const id = randomUUID();
    linhasPlateia.push([texto(id), texto(codigo), r.pontuacao, r.faixa ?? 'null::bigint', em(palco.diaHa, quando), chance(0.06) ? 2 : 1]);
    r.escolhas.forEach((e) => linhasEscolha.push([texto(id), e.pergunta, e.opcao]));
  }
}
sql.push(
  inserir(
    `insert into palco (empresa_id, versao_id, codigo, chave_telao, titulo, criado_em, criado_por, encerrado_em)
  select e.id, ${banco.palco.versao}, v.codigo, v.chave, v.titulo, v.criado, null, v.encerrado
    from (values`,
    linhasPalco,
    `) v(codigo, chave, titulo, criado, encerrado) join empresa e on e.nome = ${texto(VALE_NORTE)}`,
  ),
);
if (linhasPlateia.length) {
  sql.push(
    inserir(
      'insert into palco_resposta (id, palco_id, pontuacao, faixa_id, respondido_em, vezes)\n  select v.id::uuid, p.id, v.pontuacao, v.faixa, v.quando, v.vezes from (values',
      linhasPlateia,
      ') v(id, codigo, pontuacao, faixa, quando, vezes) join palco p on p.codigo = v.codigo',
    ),
    inserir(
      'insert into palco_resposta_opcao (resposta_id, pergunta_id, opcao_id)\n  select v.r::uuid, v.p, v.o from (values',
      linhasEscolha,
      ') v(r, p, o)',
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

// =================================================================== o resumo

const resumo = consultar(`
select json_build_object(
  'empresas', (select json_agg(json_build_object('nome', e.nome,
      'convidados', (select count(*) from convite v join campanha c on c.id = v.campanha_id where c.empresa_id = e.id),
      'concluidos', (select count(*) from diagnostico d where d.empresa_id = e.id and d.status = 'CONCLUIDO')) order by e.id)
    from empresa e where e.nome in (${EMPRESAS.map((e) => texto(e.nome)).join(', ')})),
  'linkAberto', (select count(*) from diagnostico where empresa_id is null and split_part(lower(email), '@', 2) in (${DOMINIOS_DO_LINK.map(texto).join(', ')})),
  'palcos', (select json_agg(json_build_object('titulo', p.titulo, 'codigo', p.codigo,
      'respostas', (select count(*) from palco_resposta r where r.palco_id = p.id), 'aberto', p.encerrado_em is null) order by p.id)
    from palco p join empresa e on e.id = p.empresa_id where e.nome = ${texto(VALE_NORTE)})
);`);

console.log(`Pronto${PRODUCAO ? ' (produção)' : ''}:`);
for (const e of resumo.empresas ?? []) console.log(`  ${e.nome}: ${e.convidados} convidados, ${e.concluidos} diagnósticos concluídos.`);
console.log(`  Link aberto: ${resumo.linkAberto} diagnósticos de teste.`);
for (const p of resumo.palcos ?? []) {
  console.log(`  Palco "${p.titulo}" (código ${p.codigo}): ${p.respostas} respostas, ${p.aberto ? 'aberto' : 'encerrado'}.`);
}
