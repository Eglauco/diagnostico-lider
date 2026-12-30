// O plano gratuito e o pago funcionando no banco LOCAL, para ver o portal com conteúdos fechados e o painel dos Planos cheio.
//
//   node scripts/dados-de-teste/planos-local.mjs criar  -> fecha 17 dos 23 conteúdos, põe o preço por mês, liga os exclusivos e as
//        vendas e cria assinaturas, cortesias e procuras dos líderes fictícios.
//        A Juliana Rocha continua no plano gratuito (vê os cadeados e pode assinar). A Camila Duarte já assina.
//   node scripts/dados-de-teste/planos-local.mjs apagar -> desfaz tudo, também o que foi assinado depois, e volta as chaves,
//        os preços e os conteúdos para como estavam.
//
// O servidor precisa ter subido uma vez com PAGAMENTOS_PROVEDOR=simulado (backend/.env): nenhum dinheiro passa por aqui. Precisa
// dos líderes do comunidade-local.mjs. O que havia antes fica anotado em planos-local.json, nesta pasta e fora do git.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = dirname(fileURLToPath(import.meta.url));
const PSQL = process.env.PSQL ?? 'C:/Program Files/PostgreSQL/18/bin/psql.exe';
const BANCO = process.env.BANCO ?? 'diagnostico_lider';
const ESTADO = join(PASTA, BANCO === 'diagnostico_lider' ? 'planos-local.json' : `planos-local-${BANCO}.json`);
const SITE = process.env.SITE ?? 'http://localhost:4200';

/** Os que continuam abertos a todos: 1 em cada 4, de categorias diferentes. */
const ABERTOS = [
  'feedback-que-move',
  'primeiros-90-dias',
  'do-tecnico-ao-gestor',
  'a-curva-da-carreira',
  'equipes-que-confiam',
  'pedir-ajuda-e-estrategia',
];
const CENTAVOS = 4990;
const NOME = 'Premium';

const visa = 'Visa final 4242';
const master = 'Mastercard final 5454';
const pix = 'Pix Automático';
/** Quem assinou pelo app: a loja do celular cobra, e na App Store só a pessoa cancela. */
const LOJAS = { apple: { nome: 'App Store', onde: 'na App Store' }, google: { nome: 'Google Play', onde: 'no Google Play' } };

/** Quem assina. meses: os períodos pagos. dia: há quantos dias começou o período de agora. loja: assinou pelo app. */
const ASSINATURAS = [
  { quem: 'camila.duarte', meses: 3, dia: 9, forma: visa, veio: 'fora-do-plato' },
  { quem: 'marcos.oliveira', meses: 5, dia: 14, forma: visa, veio: 'conversas-dificeis' },
  { quem: 'patricia.gomes', meses: 4, dia: 3, forma: pix, veio: 'fora-do-plato' },
  { quem: 'fernanda.lima', meses: 2, dia: 6, forma: master, veio: 'visibilidade-sem-vaidade' },
  { quem: 'claudia.freitas', meses: 2, dia: 11, forma: visa, veio: null },
  { quem: 'thiago.ramos', meses: 1, dia: 2, loja: 'apple', veio: 'conversas-dificeis' },
  { quem: 'aline.barbosa', meses: 1, dia: 8, forma: visa, veio: 'fora-do-plato' },
  { quem: 'renata.alves', meses: 1, dia: 16, forma: master, veio: 'lider-que-forma-lideres' },
  { quem: 'simone.araujo', meses: 1, dia: 1, forma: visa, veio: null },
  { quem: 'sergio.mendes', meses: 2, dia: 3, loja: 'apple', veio: 'decisoes-sob-pressao', estado: 'ATRASADA' },
  { quem: 'tatiane.souza', meses: 1, dia: 5, loja: 'google', veio: 'conversas-dificeis' },
  { quem: 'lucas.martins', meses: 3, dia: 2, forma: visa, veio: 'agenda-de-lider', estado: 'ATRASADA' },
  { quem: 'gustavo.silva', meses: 2, dia: 13, forma: master, veio: 'fora-do-plato', estado: 'SUSPENSA' },
  {
    quem: 'eduardo.pires',
    meses: 2,
    dia: 18,
    forma: visa,
    veio: 'conversas-dificeis',
    estado: 'CANCELADA',
    motivo: 'Não estou usando o suficiente',
  },
  { quem: 'bruna.carvalho', meses: 1, dia: 20, loja: 'apple', veio: null, estado: 'CANCELADA' },
  {
    quem: 'henrique.lopes',
    meses: 2,
    dia: 55,
    forma: visa,
    veio: 'fora-do-plato',
    estado: 'ENCERRADA',
    motivo: 'O valor pesou neste momento',
  },
  { quem: 'vinicius.teixeira', meses: 1, dia: 24, forma: visa, veio: null, estado: 'ENCERRADA', desistiu: true },
  { quem: 'roberto.nunes', meses: 0, dia: 1, forma: null, veio: 'fora-do-plato', estado: 'PENDENTE' },
  { quem: 'vanessa.pinto', meses: 0, dia: 3, forma: null, veio: 'visibilidade-sem-vaidade', estado: 'PENDENTE' },
];
const CORTESIAS = [
  { quem: 'mariana.costa', motivo: 'Participou da turma presencial de novembro', dias: 90 },
  { quem: 'leonardo.prado', motivo: 'Convidado da palestra na empresa', dias: null },
];
/** Quem tocou num conteúdo fechado, para "Os mais procurados". */
const PROCURAS = {
  'fora-do-plato': 11,
  'conversas-dificeis': 9,
  'visibilidade-sem-vaidade': 6,
  'lider-que-forma-lideres': 4,
  'decisoes-sob-pressao': 3,
  'agenda-de-lider': 2,
};

// ------------------------------------------------------------------ o banco

function sql(texto) {
  const r = spawnSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', BANCO, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], {
    input: `set client_encoding = 'UTF8';\n${texto}`,
    env: { ...process.env, PGPASSWORD: 'root' },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}
const linhas = (texto) => JSON.parse(sql(`select coalesce(json_agg(x), '[]') from (${texto}) x`));
const t = (v) => (v == null ? 'null' : `'${String(v).replaceAll("'", "''")}'`);
const em = (data) => (data == null ? 'null' : `'${data.toISOString()}'::timestamptz`);

const DIA = 86_400_000;
const agora = new Date(Math.floor(Date.now() / 1000) * 1000);
const antes = (dias, base = agora) => new Date(base.getTime() - dias * DIA);
function mais(data, meses) {
  const d = new Date(data);
  d.setMonth(d.getMonth() + meses);
  return d;
}

// ------------------------------------------------------------------ criar

function criar() {
  if (existsSync(ESTADO)) throw new Error('Já foi criado. Rode "apagar" antes de criar de novo.');
  if (sql("select to_regclass('pagamento_simulado') is not null") !== 't')
    throw new Error('Suba o servidor uma vez com PAGAMENTOS_PROVEDOR=simulado antes deste script.');
  const contas = new Map(
    linhas("select id, email from portal_conta where email like '%@exemplo.com'").map((c) => [c.email.split('@')[0], c]),
  );
  writeFileSync(
    ESTADO,
    JSON.stringify({
      conteudos: linhas('select id, exclusivo, exclusivo_desde from conteudo where exclusivo'),
      configuracao: linhas('select * from plano_configuracao')[0],
      precos: linhas('select id from plano_preco where saiu_em is null').map((p) => p.id),
      ultimoPreco: Number(sql('select coalesce(max(id), 0) from plano_preco')),
      ultimaAssinatura: Number(sql('select coalesce(max(id), 0) from assinatura')),
      ultimaCortesia: Number(sql('select coalesce(max(id), 0) from plano_cortesia')),
    }),
  );

  const partes = [];
  const abertos = ABERTOS.map(t).join(', ');
  partes.push(
    `update conteudo set exclusivo = slug not in (${abertos}), exclusivo_desde = case when slug in (${abertos}) then null else now() end;`,
    'update plano_preco set saiu_em = now() where saiu_em is null;',
    `insert into plano_preco (plano_id, periodo, centavos, criado_em, criado_por)
       select id, 'MENSAL', ${CENTAVOS}, now(), 'Dados de teste' from plano where abre_exclusivos;`,
    `update plano_configuracao set exclusivos_valem = true, exclusivos_desde = now(), vendas_abertas = true, alterada_em = now(), alterada_por = 'Dados de teste';`,
  );
  for (const a of ASSINATURAS) partes.push(assinatura(a, contas.get(a.quem)));
  for (const c of CORTESIAS) {
    const conta = contas.get(c.quem);
    const desde = antes(6);
    partes.push(`insert into plano_cortesia (conta_id, plano_id, motivo, desde, ate, dada_por)
      select ${conta.id}, id, ${t(c.motivo)}, ${em(desde)}, ${em(c.dias && antes(-c.dias))}, 'Dados de teste' from plano where abre_exclusivos;`);
  }
  const pessoas = [...contas.values()].filter((c) => !c.email.startsWith('juliana.rocha'));
  for (const [slug, quantas] of Object.entries(PROCURAS)) {
    partes.push(`insert into exclusivo_procurado (conta_id, conteudo, vezes, primeira_em, ultima_em) values ${pessoas
      .slice(0, quantas)
      .map((c, i) => `(${c.id}, ${t(slug)}, ${1 + (i % 3)}, ${em(antes(20 - i))}, ${em(antes(i % 5))})`)
      .join(', ')} on conflict do nothing;`);
  }
  try {
    sql(`begin;\n${partes.join('\n')}\ncommit;`);
  } catch (e) {
    unlinkSync(ESTADO);
    throw e;
  }
  const [n] = linhas(`select count(*) filter (where exclusivo) as exclusivos, count(*) filter (where not exclusivo) as abertos from conteudo`);
  console.log(`${n.exclusivos} conteúdos exclusivos e ${n.abertos} abertos a todos.`);
  console.log(`${ASSINATURAS.length} assinaturas e ${CORTESIAS.length} cortesias, com o pagamento de teste.`);
  console.log('A Juliana está no plano gratuito, e a Camila já assina (acesso-comunidade-local.txt).');
}

/** Uma assinatura com as cobranças e a história dela, aqui e no provedor de teste. */
function assinatura(a, conta) {
  const estado = a.estado ?? 'ATIVA';
  const loja = a.loja ? LOJAS[a.loja] : null;
  const provedor = a.loja ?? 'simulado';
  const forma = loja?.nome ?? a.forma;
  const codigo = randomUUID();
  const ref = `sim_${codigo.replaceAll('-', '')}`;
  const pendente = estado === 'PENDENTE';
  // O período de agora começou há "dia" dias; os anteriores, um mês antes cada. Em atraso, o período acabou e o novo não foi pago.
  const deAgora = antes(a.dia);
  const comecou = pendente ? null : mais(deAgora, (emAberto(estado) ? 0 : 1) - a.meses);
  const valeAte = pendente ? null : estado === 'ENCERRADA' && a.desistiu ? antes(a.dia - 4) : emAberto(estado) ? deAgora : mais(deAgora, 1);
  const cobrancas = Array.from({ length: a.meses }, (_, i) => {
    const quando = mais(comecou, i);
    const devolvida = a.desistiu ? antes(a.dia - 4) : null;
    return { ref: `cob_${randomUUID().slice(0, 13)}`, estado: devolvida ? 'DEVOLVIDA' : 'PAGA', quando, paga: quando, devolvida };
  });
  if (emAberto(estado)) cobrancas.push({ ref: `cob_${randomUUID().slice(0, 13)}`, estado: 'FALHOU', quando: deAgora, paga: null, devolvida: null });
  const cancelada = estado === 'CANCELADA' ? antes(4) : estado === 'ENCERRADA' ? (a.desistiu ? valeAte : antes(6, valeAte)) : null;
  const encerrada = estado === 'ENCERRADA' ? valeAte : null;
  const criada = pendente ? deAgora : new Date(comecou.getTime() - 90_000);
  const aceite = loja
    ? `R$\u00a049,90 por mês. Renova todo mês, até você cancelar ${loja.onde}.`
    : `Autorizo a cobrança automática de R$\u00a049,90 todo mês pelo plano ${NOME}, até eu cancelar.`;

  const eventos = [['PEDIU', 'LIDER', criada, null]];
  cobrancas.forEach((c, i) => {
    if (c.estado === 'FALHOU') eventos.push(['FALHOU', 'PROVEDOR', c.quando, null]);
    else eventos.push([i ? 'RENOVOU' : 'COMECOU', 'PROVEDOR', c.quando, null]);
  });
  if (estado === 'SUSPENSA') eventos.push(['SUSPENDEU', 'SISTEMA', antes(a.dia - 7), null]);
  if (a.desistiu) eventos.push(['DESISTIU', 'LIDER', cancelada, null], ['DEVOLVEU', 'PROVEDOR', cancelada, null]);
  else if (cancelada) eventos.push(['CANCELOU', 'LIDER', cancelada, a.motivo ?? null]);
  if (encerrada && !a.desistiu) eventos.push(['ENCERROU', 'PROVEDOR', encerrada, null]);

  const situacao = { ATIVA: 'EM_DIA', CANCELADA: 'EM_DIA', PENDENTE: 'AGUARDANDO', ENCERRADA: 'ENCERRADA' }[estado] ?? 'ATRASADA';
  const guardada = {
    ref,
    codigo,
    email: conta.email,
    plano: `Plano ${NOME}`,
    periodo: 'MENSAL',
    centavos: CENTAVOS,
    aoPagar: `${SITE}/portal-lider/meu-plano?assinatura=${codigo}`,
    aoDesistir: `${SITE}/portal-lider/planos${a.veio ? `?conteudo=${a.veio}` : ''}`,
    situacao,
    renova: !cancelada,
    comecouEm: comecou,
    valeAte,
    pagamento: forma,
    loja: a.loja ?? null,
    cobrancas: cobrancas.map((c) => ({
      referencia: c.ref,
      centavos: CENTAVOS,
      situacao: c.estado,
      pagamento: forma,
      venceEm: c.quando,
      pagaEm: c.paga,
      devolvidaEm: c.devolvida,
      recibo: null,
    })),
  };
  return `
    insert into pagamento_simulado (ref, dados) values (${t(ref)}, ${t(JSON.stringify(guardada))});
    insert into assinatura (codigo, conta_id, plano_id, preco_id, centavos, periodo, provedor, cliente_ref, assinatura_ref, checkout_ref, checkout_url,
        estado, pagamento, veio_de, termos, aceite, criada_em, comecou_em, vale_ate, atrasada_desde, cancelada_em, cancelada_por, motivo, encerrada_em,
        desfeita, conferida_em, lembrada_em)
      select ${t(codigo)}, ${conta.id}, p.id, x.id, ${CENTAVOS}, 'MENSAL', ${t(provedor)}, ${t(`cliente_${ref.slice(4, 16)}`)}, ${pendente ? 'null' : t(ref)}, ${loja ? 'null' : t(ref)},
        ${pendente ? t(`${SITE}/api/public/pagamento-simulado/${ref}`) : 'null'}, ${t(estado)}, ${t(forma)}, ${t(a.veio)}, '2026-12-27', ${t(aceite)},
        ${em(criada)}, ${em(comecou)}, ${em(valeAte)}, ${em(emAberto(estado) ? deAgora : null)}, ${em(cancelada)}, ${cancelada ? "'LIDER'" : 'null'},
        ${t(a.motivo)}, ${em(encerrada)}, ${!!a.desistiu}, now(), ${em(valeAte && antes(1, valeAte))}
        from plano p join plano_preco x on x.plano_id = p.id and x.periodo = 'MENSAL' and x.saiu_em is null where p.abre_exclusivos;
    ${cobrancas
      .map(
        (c) => `insert into assinatura_cobranca (assinatura_id, provedor, cobranca_ref, centavos, estado, pagamento, vence_em, paga_em, devolvida_em, criada_em)
      select id, ${t(provedor)}, ${t(c.ref)}, ${CENTAVOS}, ${t(c.estado)}, ${t(forma)}, ${em(c.quando)}, ${em(c.paga)}, ${em(c.devolvida)}, ${em(c.quando)}
        from assinatura where codigo = ${t(codigo)};`,
      )
      .join('\n')}
    ${eventos
      .map(
        ([tipo, quem, quando, texto]) => `insert into assinatura_evento (assinatura_id, tipo, quem, texto, em)
      select id, ${t(tipo)}, ${t(quem)}, ${t(texto)}, ${em(quando)} from assinatura where codigo = ${t(codigo)};`,
      )
      .join('\n')}`;
}
function emAberto(estado) {
  return estado === 'ATRASADA' || estado === 'SUSPENSA';
}

// ------------------------------------------------------------------ apagar

function apagar() {
  if (!existsSync(ESTADO)) throw new Error('Nada para apagar: rode "criar" antes.');
  const e = JSON.parse(readFileSync(ESTADO, 'utf8'));
  const c = e.configuracao;
  const quando = (v) => (v == null ? 'null' : `${t(v)}::timestamptz`);
  sql(`begin;
    delete from pagamento_simulado where ref in (select unnest(array[checkout_ref, assinatura_ref]) from assinatura where id > ${e.ultimaAssinatura});
    delete from assinatura where id > ${e.ultimaAssinatura};
    delete from plano_cortesia where id > ${e.ultimaCortesia};
    delete from exclusivo_procurado;
    delete from plano_preco p where p.id > ${e.ultimoPreco} and not exists (select 1 from assinatura a where a.preco_id = p.id);
    ${e.precos.length ? `update plano_preco set saiu_em = null where id in (${e.precos.join(', ')});` : ''}
    update conteudo set exclusivo = false, exclusivo_desde = null;
    ${e.conteudos.map((x) => `update conteudo set exclusivo = true, exclusivo_desde = ${quando(x.exclusivo_desde)} where id = ${x.id};`).join('\n    ')}
    update plano_configuracao set exclusivos_valem = ${c.exclusivos_valem}, exclusivos_desde = ${quando(c.exclusivos_desde)},
      vendas_abertas = ${c.vendas_abertas}, dias_de_tolerancia = ${c.dias_de_tolerancia}, alterada_em = ${quando(c.alterada_em)}, alterada_por = ${t(c.alterada_por)};
    commit;`);
  unlinkSync(ESTADO);
  console.log('Desfeito: as chaves, os preços e os conteúdos voltaram para como estavam.');
}

const comando = process.argv[2];
if (comando === 'criar') criar();
else if (comando === 'apagar') apagar();
else console.log('Use: node scripts/dados-de-teste/planos-local.mjs criar | apagar');
