// Pedidos de exemplo da Loja, no banco LOCAL (localhost) ou, com --producao, no de produção (pelo railway ssh no serviço
// Postgres), para testar a tela de pedidos do painel
// (/administrador/store) com bastante coisa: esperando confirmação (alguns já atrasados), em andamento (em separação,
// a caminho com rastreio, turmas e horários reservados, perguntas esperando a live), concluídos desde outubro,
// cancelados (pelo líder e pela equipe) e recusados.
//
//   node scripts/dados-de-teste/store-local.mjs criar   -> até 68 pedidos dos líderes fictícios (e-mails @exemplo.com), só dos itens
//        que estão na Loja, com a linha do tempo de cada um, os créditos usados e devolvidos, o estoque e os exemplares das edições, e um
//        ajuste da equipe ("Créditos de exemplo") por líder, para o saldo cobrir os pedidos. Vai direto no banco:
//        nada de e-mail nem de sino.
//   node scripts/dados-de-teste/store-local.mjs criar --producao  -> o mesmo em produção, com os líderes fictícios de lá
//        (@valenorte.example, do popular.mjs), sem a Clara e a Priscila (o cliente entra com elas).
//   node scripts/dados-de-teste/store-local.mjs apagar [--producao]  -> apaga os pedidos (com o que a tela fez neles depois:
//        eventos, devoluções e avisos do sino), os ajustes de exemplo, e devolve o estoque.
//
// Os números dos pedidos e dos ajustes ficam em store-local-criados.json (produção: store-local-producao.json), nesta pasta
// e fora do git.
// Atenção: aprovar, avançar, recusar ou cancelar um pedido pela tela manda o e-mail de verdade ao líder (no dev, o
// EMAIL_DESVIAR_PARA desvia para a caixa do dono).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = dirname(fileURLToPath(import.meta.url));
const PRODUCAO = process.argv.includes('--producao');
const ESTADO = join(PASTA, PRODUCAO ? 'store-local-producao.json' : 'store-local-criados.json');
const RAILWAY = { projeto: '81753154-adda-4a24-9a6a-085b73a993cd', ambiente: 'production', servico: 'Postgres' };
const PSQL = process.env.PSQL ?? 'C:/Program Files/PostgreSQL/18/bin/psql.exe';
const EQUIPE = 'Equipe da Loja';
const HORA = 3600e3;
const DIA = 24 * HORA;
const AGORA = new Date();

// ------------------------------------------------------------------ o que vai para o banco

/** Cada pedido: o item, como está hoje, há quantos dias foi feito e o que mais ele precisa. */
const PEDIDOS = [
  // Concluídos, de outubro até esta semana.
  { item: 'aula-bonus', estado: 'concluido', dias: 72 },
  { item: 'aula-bonus', estado: 'concluido', dias: 51 },
  { item: 'aula-bonus', estado: 'concluido', dias: 30 },
  { item: 'aula-bonus', estado: 'concluido', dias: 12 },
  { item: 'aula-bonus', estado: 'concluido', dias: 4 },
  { item: 'kit-planejamento', estado: 'concluido', dias: 66 },
  { item: 'kit-planejamento', estado: 'concluido', dias: 40 },
  { item: 'kit-planejamento', estado: 'concluido', dias: 14 },
  { item: 'kit-planejamento', estado: 'concluido', dias: 6 },
  { item: 'acesso-antecipado', estado: 'concluido', dias: 58 },
  { item: 'acesso-antecipado', estado: 'concluido', dias: 25 },
  { item: 'acesso-antecipado', estado: 'concluido', dias: 9 },
  { item: 'pergunta-na-live', estado: 'concluido', dias: 70 },
  { item: 'pergunta-na-live', estado: 'concluido', dias: 48 },
  { item: 'pergunta-na-live', estado: 'concluido', dias: 33 },
  { item: 'pergunta-na-live', estado: 'concluido', dias: 19 },
  { item: 'pergunta-na-live', estado: 'concluido', dias: 10 },
  { item: 'carta', estado: 'concluido', dias: 61 },
  { item: 'carta', estado: 'concluido', dias: 28 },
  { item: 'carta', estado: 'concluido', dias: 11 },
  { item: 'caderneta', estado: 'concluido', dias: 64 },
  { item: 'caderneta', estado: 'concluido', dias: 37 },
  { item: 'caderneta', estado: 'concluido', dias: 18 },
  { item: 'livro', estado: 'concluido', dias: 55 },
  { item: 'livro', estado: 'concluido', dias: 29 },
  { item: 'livro', estado: 'concluido', dias: 16 },
  { item: 'livro-autografado', estado: 'concluido', dias: 45 },
  { item: 'edicao-numerada', estado: 'concluido', dias: 34 },
  { item: 'clube-do-livro', estado: 'concluido', dias: 60, turma: [2026, 10, 28, 19] },
  { item: 'clube-do-livro', estado: 'concluido', dias: 35, turma: [2026, 11, 25, 19] },
  { item: 'mentoria-grupo', estado: 'concluido', dias: 38, turma: [2026, 11, 19, 8] },
  { item: 'sessao-individual', estado: 'concluido', dias: 22, turma: [2026, 12, 2, 14] },

  // Em andamento.
  { item: 'caderneta', estado: 'andamento', etapa: 1, dias: 3 },
  { item: 'caderneta', estado: 'andamento', etapa: 2, dias: 6, nota: 'Combinado com o líder: entregar na portaria da empresa, em horário comercial.' },
  { item: 'caderneta', estado: 'andamento', etapa: 2, dias: 9, atrasado: true },
  { item: 'livro', estado: 'andamento', etapa: 1, dias: 4 },
  { item: 'livro', estado: 'andamento', etapa: 2, dias: 7 },
  { item: 'livro-autografado', estado: 'andamento', etapa: 1, dias: 8, nota: 'Dedicatória conferida com o mentor antes do autógrafo.' },
  { item: 'livro-autografado', estado: 'andamento', etapa: 2, dias: 13 },
  { item: 'edicao-numerada', estado: 'andamento', etapa: 1, dias: 10 },
  { item: 'clube-do-livro', estado: 'andamento', etapa: 0, dias: 5, opcao: 0 },
  { item: 'clube-do-livro', estado: 'andamento', etapa: 0, dias: 2, opcao: 0 },
  { item: 'clube-do-livro', estado: 'andamento', etapa: 1, dias: 12, opcao: 0 },
  { item: 'mentoria-grupo', estado: 'andamento', etapa: 0, dias: 6, opcao: 0 },
  { item: 'sessao-individual', estado: 'andamento', etapa: 1, dias: 15, opcao: 0 },
  { item: 'pergunta-na-live', estado: 'andamento', etapa: 0, dias: 3, nota: 'Pergunta separada para a live de quinta; o mentor já viu.' },
  { item: 'pergunta-na-live', estado: 'andamento', etapa: 0, dias: 1 },
  { item: 'carta', estado: 'andamento', etapa: 0, dias: 2 },
  { item: 'acesso-antecipado', estado: 'andamento', etapa: 0, dias: 4 },
  { item: 'aula-bonus', estado: 'andamento', etapa: 0, dias: 1 },

  // Esperando a confirmação da equipe (o de 6 dias já passou do prazo de 2 dias úteis).
  { item: 'livro', estado: 'aguardando', dias: 0 },
  { item: 'caderneta', estado: 'aguardando', dias: 1 },
  { item: 'caderneta', estado: 'aguardando', dias: 6 },
  { item: 'livro-autografado', estado: 'aguardando', dias: 2 },
  { item: 'edicao-numerada', estado: 'aguardando', dias: 3 },
  { item: 'mentoria-grupo', estado: 'aguardando', dias: 1, opcao: 1 },
  { item: 'sessao-individual', estado: 'aguardando', dias: 2, opcao: 2 },
  { item: 'aula-bonus', estado: 'aguardando', dias: 0, primeira: true },
  { item: 'pergunta-na-live', estado: 'aguardando', dias: 1, primeira: true },

  // Cancelados e recusados.
  { item: 'clube-do-livro', estado: 'cancelado-lider', dias: 9, opcao: 0 },
  { item: 'pergunta-na-live', estado: 'cancelado-lider', dias: 20 },
  { item: 'carta', estado: 'cancelado-lider', dias: 44 },
  {
    item: 'caderneta', estado: 'cancelado-equipe', etapa: 1, dias: 26,
    motivo: 'A transportadora não atende o CEP informado. Os créditos voltaram para o líder pedir de novo com outro endereço.',
  },
  {
    item: 'mentoria-grupo', estado: 'cancelado-equipe', dias: 20, opcao: 0,
    motivo: 'O mentor remarcou a turma de 12 de janeiro e o líder preferiu os créditos de volta.',
  },
  { item: 'livro', estado: 'recusado', dias: 23, motivo: 'O CEP informado não existe. Peça de novo com o endereço completo.' },
  { item: 'edicao-numerada', estado: 'recusado', dias: 47, motivo: 'O endereço é de fora do Brasil, e a Loja entrega só no país.' },
  {
    item: 'sessao-individual', estado: 'recusado', dias: 8, opcao: 2,
    motivo: 'O mentor não tem agenda para sessões individuais neste horário. Escolha outro, se quiser.',
  },
  { item: 'livro-autografado', estado: 'recusado', dias: 27, motivo: 'A edição deste trimestre acabou antes da confirmação.' },
];

const PERGUNTAS = [
  'Como dar feedback para quem era meu colega de time até o mês passado?',
  'O que fazer quando a equipe concorda na reunião e depois não cumpre o combinado?',
  'Como delegar sem sentir que estou empurrando trabalho para o time?',
  'Vale a pena ter conversa individual toda semana com uma equipe de 15 pessoas?',
  'Como lidar com um ótimo técnico que não quer liderar, mas a empresa quer promover?',
  'Qual a primeira coisa que você faria nos primeiros 90 dias como gerente?',
  'Como cobrar prazo de outra área que não responde a mim?',
  'Como recuperar a confiança da equipe depois de uma mudança mal comunicada?',
  'Como separar o líder do amigo quando preciso cobrar alguém próximo?',
  'O que fazer com quem entrega muito, mas desgasta todo o time?',
];

const RUAS = ['Rua das Acácias', 'Avenida dos Ipês', 'Rua do Comércio', 'Rua Sete de Setembro', 'Rua das Palmeiras',
  'Rua Santa Rita', 'Avenida Brasil', 'Rua Tiradentes', 'Rua XV de Novembro', 'Rua dos Andradas'];
const BAIRROS = ['Centro', 'Jardim América', 'Vila Nova', 'Boa Vista', 'São José', 'Santa Mônica', 'Jardim das Flores'];
const COMPLEMENTOS = [null, null, 'Apto 42', 'Casa 2', 'Bloco B, apto 101', 'Sala 3', null];
const CIDADES = [
  ['São Paulo', 'SP', 1000, 5999], ['Campinas', 'SP', 13000, 13099], ['Belo Horizonte', 'MG', 30000, 31999],
  ['Curitiba', 'PR', 80000, 82999], ['Porto Alegre', 'RS', 90000, 91999], ['Recife', 'PE', 50000, 52999],
  ['Goiânia', 'GO', 74000, 74899], ['Joinville', 'SC', 89200, 89239], ['Vitória', 'ES', 29000, 29099],
];

// ------------------------------------------------------------------ sorteio repetível

let semente = 20261216;
function aleatorio() {
  semente = (semente + 0x6d2b79f5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const entre = (a, b) => a + Math.floor(aleatorio() * (b - a + 1));
const um = (lista) => lista[Math.floor(aleatorio() * lista.length)];
function embaralhar(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

// ------------------------------------------------------------------ datas no fuso de Brasília (UTC-3, sem horário de verão)

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro',
  'novembro', 'dezembro'];

function local(d) {
  const x = new Date(d.getTime() - 3 * HORA);
  return { ano: x.getUTCFullYear(), mes: x.getUTCMonth() + 1, dia: x.getUTCDate(), hora: x.getUTCHours(),
    minuto: x.getUTCMinutes(), semana: x.getUTCDay() };
}
const em = (ano, mes, dia, hora, minuto = 0) => new Date(Date.UTC(ano, mes - 1, dia, hora + 3, minuto));
const mais = (d, horas) => new Date(d.getTime() + horas * HORA);

/** Há tantos dias, numa hora de expediente (hoje: umas horas atrás). */
function diasAtras(dias) {
  if (dias === 0) return new Date(AGORA.getTime() - entre(1, 5) * HORA - entre(0, 59) * 60e3);
  const l = local(new Date(AGORA.getTime() - dias * DIA));
  return em(l.ano, l.mes, l.dia, entre(7, 21), entre(0, 59));
}

/** Como FormatosDaLoja.diasUteis: n dias úteis depois, às 18h. */
function diasUteis(d, n) {
  let l = local(d);
  let x = em(l.ano, l.mes, l.dia, 12);
  for (let contados = 0; contados < n;) {
    x = new Date(x.getTime() + DIA);
    const s = local(x).semana;
    if (s !== 0 && s !== 6) contados++;
  }
  l = local(x);
  return em(l.ano, l.mes, l.dia, 18);
}

/** Daqui a n dias, às 18h (a data que a equipe marca ao avançar). */
function daquiA(n) {
  const l = local(new Date(AGORA.getTime() + n * DIA));
  return em(l.ano, l.mes, l.dia, 18);
}

function diaEMes(d) {
  const l = local(d);
  return `${l.dia === 1 ? '1º' : l.dia} de ${MESES[l.mes - 1]}`;
}

/** Como FormatosDaLoja.diaComHora: "quarta, 30 de dezembro, às 19h". */
function diaComHora(d) {
  const l = local(d);
  return `${SEMANA[l.semana]}, ${diaEMes(d)}, às ${l.hora}h${l.minuto ? String(l.minuto).padStart(2, '0') : ''}`;
}

/** A live da pergunta: a quinta-feira às 19h que vem pelo menos 2 dias depois do pedido. */
function proximaLive(d) {
  let x = mais(d, 48);
  while (local(x).semana !== 4) x = mais(x, 24);
  const l = local(x);
  return em(l.ano, l.mes, l.dia, 19);
}

const mesDe = (d) => `${local(d).ano}-${local(d).mes}`;

// ------------------------------------------------------------------ banco

/** O railway do npm global (o .exe ao lado do node) ou o do PATH, como no popular.mjs. */
function acharRailway() {
  if (process.env.RAILWAY) return process.env.RAILWAY;
  const global = join(dirname(process.execPath), 'node_modules', '@railway', 'cli', 'bin', 'railway.exe');
  return existsSync(global) ? global : 'railway';
}

function psql(texto) {
  const opcoes = ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-f', '-'];
  const [comando, argumentos] = PRODUCAO
    ? [acharRailway(), ['ssh', '-p', RAILWAY.projeto, '-e', RAILWAY.ambiente, '-s', RAILWAY.servico, '--', 'psql', '-h', 'localhost', '-U', 'postgres', '-d', 'railway', ...opcoes]]
    : [PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'diagnostico_lider', ...opcoes]];
  const r = spawnSync(comando, argumentos, {
    input: "set client_encoding = 'UTF8';\n" + texto,
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD ?? 'root' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}

const linhas = (saida) => (saida ? saida.split(/\r?\n/).map((l) => l.split('|')) : []);
const sql = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v)
  : v instanceof Date ? `'${v.toISOString()}'::timestamptz` : typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function semAcento(t) {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// ------------------------------------------------------------------ criar

function criar() {
  if (existsSync(ESTADO)) {
    throw new Error('Os pedidos de exemplo já existem. Rode "apagar" antes de criar de novo.');
  }

  const lideres = linhas(psql(`
    select c.id, c.nome, coalesce(d.empresa_id::text, ''), coalesce(e.nome, '')
    from portal_conta c
    left join lateral (
      select d.empresa_id from diagnostico d
      where d.status = 'CONCLUIDO' and lower(d.email) = lower(c.email)
      order by (d.substituido_por is null) desc, d.concluido_em desc, d.id
      limit 1
    ) d on true
    left join empresa e on e.id = d.empresa_id
    where c.ativa
      and (c.email ilike '%@exemplo.com' or c.email ilike '%.example')
      and lower(c.email) not in (select lower(email) from usuario)
      and c.nome not ilike 'clara%'
      and c.nome not ilike 'priscila%'
      and not exists (select 1 from loja_pedido p where p.conta_id = c.id)
    order by c.id;`)).map(([id, nome, empresaId, empresa]) => ({
    id: Number(id), nome, empresaId: empresaId ? Number(empresaId) : null, empresa,
    pedidos: [], itens: new Set(), endereco: null,
  }));
  if (lideres.length < 20) throw new Error(`Poucos líderes fictícios no banco (${lideres.length}).`);

  const itens = new Map(linhas(psql(`
    select id, slug, nome, preco, entrega, aprovacao, replace(etapas, E'\\n', '¦'), coalesce(estoque::text, ''),
           coalesce(edicao_total::text, '')
    from loja_item where situacao = 'PUBLICADO';`)).map(([id, slug, nome, preco, entrega, aprovacao, etapas, estoque, edicao]) => [
    slug, { id: Number(id), slug, nome, preco: Number(preco), entrega, aprovacao: aprovacao === 't', etapas: etapas.split('¦'),
      estoque: estoque ? Number(estoque) : null, edicao: edicao ? Number(edicao) : null },
  ]));
  const opcoes = new Map();
  for (const [id, itemId, inicio, vagas] of linhas(psql(`
    select o.id, o.item_id, extract(epoch from o.inicio)::bigint, coalesce(o.vagas, 0)
    from loja_opcao o where o.ativa and o.inicio > now() + interval '1 day' order by o.item_id, o.inicio;`))) {
    const lista = opcoes.get(Number(itemId)) ?? [];
    lista.push({ id: Number(id), inicio: new Date(Number(inicio) * 1000), vagas: Number(vagas) });
    opcoes.set(Number(itemId), lista);
  }

  // Os pedidos na ordem em que foram feitos, cada um com o seu líder.
  const pedidos = PEDIDOS.filter((p) => itens.has(p.item))
    .map((p) => ({ ...p, item: itens.get(p.item), feito: diasAtras(p.dias) }))
    .sort((a, b) => a.feito - b.feito);
  if (!pedidos.length) throw new Error('Nenhum item dos pedidos de exemplo está publicado no banco.');
  const fora = [...new Set(PEDIDOS.map((p) => p.item))].filter((slug) => !itens.has(slug));

  const grupo = embaralhar(lideres);
  for (const p of pedidos) {
    const cabe = (l) => !l.itens.has(p.item.slug) && (!p.primeira || l.pedidos.length === 0)
      && l.pedidos.filter((q) => mesDe(q.feito) === mesDe(p.feito)).length < 3;
    const repetidos = grupo.filter((l) => cabe(l) && l.pedidos.length > 0 && l.pedidos.length < 3);
    const novos = grupo.filter((l) => cabe(l) && l.pedidos.length === 0);
    const lider = (aleatorio() < 0.4 && repetidos.length ? um(repetidos) : novos[0]) ?? um(grupo.filter(cabe));
    if (!lider) throw new Error(`Nenhum líder cabe no pedido de ${p.item.slug}.`);
    lider.pedidos.push(p);
    lider.itens.add(p.item.slug);
    p.lider = lider;
    p.primeiraTroca = lider.pedidos.length === 1;
  }

  // Os exemplares das edições numeradas: o menor número livre no dia do pedido.
  for (const item of [...itens.values()].filter((i) => i.edicao)) {
    const doItem = pedidos.filter((p) => p.item === item);
    for (const p of doItem) {
      const ocupados = new Set(doItem.filter((q) => q !== p && q.exemplar && q.feito < p.feito
        && !(q.fim && q.fim < p.feito)).map((q) => q.exemplar));
      let n = 1;
      while (ocupados.has(n)) n++;
      p.exemplar = n;
      p.fim = ['cancelado-lider', 'cancelado-equipe', 'recusado'].includes(p.estado) ? mais(p.feito, 30) : null;
    }
  }

  const blocos = [];
  const resumo = {};
  const ajustes = [];
  for (const l of lideres.filter((x) => x.pedidos.length)) {
    const total = l.pedidos.reduce((s, p) => s + p.item.preco, 0);
    const valor = total + entre(0, 30) * 10;
    const quando = mais(l.pedidos[0].feito, -entre(20, 70));
    ajustes.push(`insert into loja_movimento (conta_id, tipo, valor, titulo, detalhe, pedido_id, em, usuario_id, usuario_nome)
      values (${l.id}, 'AJUSTE', ${valor}, 'Ajuste da equipe', 'Créditos de exemplo para testar a Loja', null, ${sql(quando)}, null, ${sql(EQUIPE)})
      returning id into mid; insert into criados values ('ajuste', mid);`);
  }

  for (const p of pedidos) {
    blocos.push(pedidoEmSql(p, opcoes));
    resumo[p.estado] = (resumo[p.estado] ?? 0) + 1;
  }

  const estoque = [...itens.values()].filter((i) => i.estoque !== null).map((i) => {
    const n = pedidos.filter((p) => p.item === i && ['concluido', 'andamento', 'aguardando'].includes(p.estado)).length;
    return n ? `update loja_item set estoque = greatest(estoque - ${n}, 0) where id = ${i.id};` : '';
  }).join('\n');

  const saida = psql(`
    begin;
    create temp table criados (tipo text, id bigint);
    do $bloco$
    declare pid bigint; mid bigint;
    begin
    ${ajustes.join('\n')}
    ${blocos.join('\n')}
    end
    $bloco$;
    ${estoque}
    select tipo, string_agg(id::text, ',' order by id) from criados group by tipo;
    commit;`);
  const criados = Object.fromEntries(linhas(saida).map(([tipo, ids]) => [tipo, ids.split(',').map(Number)]));
  writeFileSync(ESTADO, JSON.stringify({ criadoEm: AGORA.toISOString(), pedidos: criados.pedido ?? [], ajustes: criados.ajuste ?? [] }, null, 2));

  const nomes = { concluido: 'concluídos', andamento: 'em andamento', aguardando: 'esperando confirmação',
    'cancelado-lider': 'cancelados pelo líder', 'cancelado-equipe': 'cancelados pela equipe', recusado: 'recusados' };
  console.log(`${criados.pedido?.length ?? 0} pedidos de ${lideres.filter((x) => x.pedidos.length).length} líderes:`);
  for (const [estado, n] of Object.entries(resumo)) console.log(`  ${n} ${nomes[estado]}`);
  if (fora.length) console.log(`Sem pedidos, porque saíram da Loja: ${fora.join(', ')}.`);
}

/** O SQL de um pedido: a linha do pedido, o débito no extrato, a linha do tempo e, se voltou, a devolução. */
function pedidoEmSql(p, opcoes) {
  const { item, lider, feito } = p;
  const ultima = item.etapas.length - 1;
  const fisico = item.entrega === 'FISICO';
  const pedeAprovacao = item.aprovacao || fisico || item.preco >= 1200 || p.primeiraTroca;
  const eventos = [];
  const evento = (tipo, etapa, texto, quando, equipe) => eventos.push({ tipo, etapa, texto, quando, equipe });

  // A escolha do líder.
  let opcao = null;
  let opcaoTexto = null;
  if (p.turma) {
    const inicio = em(...p.turma);
    opcaoTexto = `${item.slug === 'sessao-individual' ? 'Horário de ' : 'Turma de '}${diaComHora(inicio)}`;
    p.inicio = inicio;
  } else if (p.opcao !== undefined) {
    const lista = opcoes.get(item.id) ?? [];
    opcao = lista[Math.min(p.opcao, lista.length - 1)];
    if (!opcao) throw new Error(`O item ${item.slug} não tem datas abertas no banco.`);
    opcaoTexto = `${opcao.vagas === 1 ? 'Horário de ' : 'Turma de '}${diaComHora(opcao.inicio)}`;
  }
  const primeiroNome = lider.nome.split(' ')[0];
  let escolha = null;
  if (item.slug === 'pergunta-na-live') {
    escolha = `Pergunta: “${um(PERGUNTAS)}”${aleatorio() < 0.3 ? ' (sem o seu nome)' : ''}`;
  } else if (item.slug === 'livro-autografado') {
    escolha = aleatorio() < 0.75 ? `Dedicatória para ${primeiroNome}` : 'Só o autógrafo';
  } else if (item.slug === 'carta') {
    escolha = lider.empresa && aleatorio() < 0.6 ? `Para você e rh@${semAcento(lider.empresa).split(/\W+/)[0]}.example` : 'Para o seu e-mail';
  }

  // O endereço (o mesmo para todos os físicos do líder).
  if (fisico && !lider.endereco) {
    const [cidade, uf, de, ate] = um(CIDADES);
    lider.endereco = {
      nome: lider.nome, cep: `${String(entre(de, ate)).padStart(5, '0')}-${String(entre(0, 999)).padStart(3, '0')}`,
      rua: um(RUAS), numero: String(entre(12, 2400)), complemento: um(COMPLEMENTOS), bairro: um(BAIRROS), cidade, uf,
    };
  }

  // A linha do tempo.
  evento('CRIADO', 0, pedeAprovacao ? 'Pedido feito; créditos reservados até a equipe confirmar' : 'Pedido feito', feito, false);
  let t = feito;
  let etapa = 0;
  let situacao = 'ABERTO';
  let aguarda = false;
  let concluido = null;
  let cancelado = null;
  let motivo = null;
  let rastreio = null;
  let previsto = null;
  let devolucao = null;

  const aprovar = () => {
    if (!pedeAprovacao) return;
    t = mais(t, entre(2, 26));
    evento('APROVADO', 0, 'Pedido aprovado', t, true);
  };
  const avancar = (ate) => {
    while (etapa < ate) {
      etapa++;
      if (p.inicio || opcao) {
        const inicio = p.inicio ?? opcao.inicio;
        t = etapa === ultima ? mais(inicio, 1.5) : new Date(Math.max(mais(t, entre(4, 30)), mais(inicio, -entre(48, 120))));
      } else if (item.slug === 'pergunta-na-live') {
        t = mais(proximaLive(feito), 1.25);
      } else if (fisico) {
        t = mais(t, entre(20, 60));
        if (etapa === ultima - 1) {
          rastreio = `QX${entre(100000000, 999999999)}BR`;
          evento('RASTREIO', etapa - 1, `Rastreio: ${rastreio}`, t, true);
          t = mais(t, 0.02);
        }
      } else {
        t = mais(t, entre(2, 40));
      }
      evento('ETAPA', etapa, item.etapas[etapa], t, true);
    }
  };

  switch (p.estado) {
    case 'concluido':
      aprovar();
      avancar(ultima);
      situacao = 'CONCLUIDO';
      concluido = t;
      break;
    case 'andamento':
      aprovar();
      avancar(p.etapa);
      if (opcao) previsto = opcao.inicio;
      else if (item.entrega === 'NA_HORA') previsto = diasUteis(t, 2);
      else if (fisico && p.etapa >= 1) previsto = p.atrasado ? daquiA(-1) : daquiA(entre(2, 6));
      break;
    case 'aguardando':
      aguarda = true;
      previsto = diasUteis(feito, 2);
      break;
    case 'cancelado-lider':
      t = mais(t, entre(3, 30));
      situacao = 'CANCELADO';
      cancelado = t;
      evento('CANCELADO', 0, 'Cancelado por você; créditos devolvidos', t, false);
      devolucao = { detalhe: 'cancelado', equipe: false };
      break;
    case 'cancelado-equipe':
      aprovar();
      avancar(p.etapa ?? 0);
      t = mais(t, entre(10, 50));
      situacao = 'CANCELADO';
      cancelado = t;
      motivo = p.motivo;
      evento('CANCELADO', etapa, motivo, t, true);
      devolucao = { detalhe: 'cancelado pela equipe', equipe: true };
      break;
    case 'recusado':
      t = mais(t, entre(5, 40));
      situacao = 'RECUSADO';
      cancelado = t;
      motivo = p.motivo;
      evento('RECUSADO', 0, motivo, t, true);
      devolucao = { detalhe: 'recusado', equipe: true };
      break;
    default:
      throw new Error(`Estado desconhecido: ${p.estado}`);
  }
  if (p.nota) {
    const ultimo = eventos.at(-1).quando;
    evento('NOTA', etapa, p.nota, mais(ultimo, entre(1, 6)), true);
  }

  // Nada no futuro: se a linha do tempo passou de agora, ela é comprimida entre o pedido e meia hora atrás.
  const limite = new Date(AGORA.getTime() - 30 * 60e3);
  const fim = Math.max(...eventos.map((e) => e.quando.getTime()));
  if (fim > limite.getTime()) {
    const escala = (limite.getTime() - feito.getTime()) / (fim - feito.getTime());
    const ajustar = (d) => (d ? new Date(feito.getTime() + (d.getTime() - feito.getTime()) * escala) : d);
    for (const e of eventos) e.quando = ajustar(e.quando);
    concluido = ajustar(concluido);
    cancelado = ajustar(cancelado);
  }

  const e = fisico ? lider.endereco : {};
  const colunas = {
    conta_id: lider.id, item_id: item.id, item_nome: item.nome, preco: item.preco,
    etapas: item.etapas.join('\n'), etapa, situacao, aguarda_aprovacao: aguarda, opcao_id: opcao?.id ?? null,
    opcao_texto: opcaoTexto, escolha_texto: escolha, exemplar: p.exemplar ?? null,
    endereco_nome: e.nome ?? null, endereco_cep: e.cep ?? null, endereco_rua: e.rua ?? null, endereco_numero: e.numero ?? null,
    endereco_complemento: e.complemento ?? null, endereco_bairro: e.bairro ?? null, endereco_cidade: e.cidade ?? null,
    endereco_uf: e.uf ?? null, rastreio, previsto_em: previsto, feito_em: feito, concluido_em: concluido,
    cancelado_em: cancelado, motivo,
  };
  const partes = [
    `insert into loja_pedido (${Object.keys(colunas).join(', ')}) values (${Object.values(colunas).map(sql).join(', ')})
      returning id into pid; insert into criados values ('pedido', pid);`,
    `insert into loja_movimento (conta_id, tipo, valor, titulo, detalhe, pedido_id, em, usuario_id, usuario_nome)
      values (${lider.id}, 'TROCA', ${-item.preco}, ${sql(item.nome)}, 'Pedido ' || pid, pid, ${sql(feito)}, null, null);`,
    `insert into loja_evento (pedido_id, tipo, etapa, texto, em, usuario_id, usuario_nome) values ${eventos
      .map((x) => `(pid, '${x.tipo}', ${x.etapa}, ${sql(x.texto)}, ${sql(x.quando)}, null, ${x.equipe ? sql(EQUIPE) : 'null'})`)
      .join(', ')};`,
  ];
  if (devolucao) {
    partes.push(`insert into loja_movimento (conta_id, tipo, valor, titulo, detalhe, pedido_id, em, usuario_id, usuario_nome)
      values (${lider.id}, 'DEVOLUCAO', ${item.preco}, ${sql(item.nome)}, 'Pedido ' || pid || ' ${devolucao.detalhe}', pid,
      ${sql(cancelado)}, null, ${devolucao.equipe ? sql(EQUIPE) : 'null'});`);
  }
  return partes.join('\n');
}

// ------------------------------------------------------------------ apagar

function apagar() {
  if (!existsSync(ESTADO)) {
    console.log('Não há pedidos de exemplo para apagar.');
    return;
  }
  const { pedidos, ajustes } = JSON.parse(readFileSync(ESTADO, 'utf8'));
  const ids = pedidos.length ? pedidos.join(',') : '0';
  const movimentos = ajustes.length ? ajustes.join(',') : '0';
  const saida = psql(`
    begin;
    update loja_item i set estoque = i.estoque + v.n
    from (select item_id, count(*) as n from loja_pedido where id in (${ids}) and situacao in ('ABERTO', 'CONCLUIDO')
          group by item_id) v
    where v.item_id = i.id and i.estoque is not null;
    delete from portal_aviso a using loja_pedido p where p.id in (${ids}) and a.chave like 'loja:pedido:' || p.id || ':%';
    delete from loja_movimento where pedido_id in (${ids});
    with apagados as (delete from loja_pedido where id in (${ids}) returning 1) select count(*) from apagados;
    with apagados as (delete from loja_movimento where id in (${movimentos}) and tipo = 'AJUSTE' returning 1) select count(*) from apagados;
    commit;`);
  const [nPedidos, nAjustes] = saida.split(/\r?\n/).filter(Boolean);
  unlinkSync(ESTADO);
  console.log(`Apagados: ${nPedidos} pedidos e ${nAjustes} ajustes de exemplo.`);
}

const acao = process.argv[2];
if (acao === 'criar') criar();
else if (acao === 'apagar') apagar();
else console.log('Use: node scripts/dados-de-teste/store-local.mjs criar | apagar [--producao]');
