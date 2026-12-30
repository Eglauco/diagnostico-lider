// Encontros ao vivo com datas, vagas e pedidos de exemplo no banco LOCAL, para ver a Loja e a agenda do painel cheias.
//
//   node scripts/dados-de-teste/encontros-local.mjs criar  -> abre datas de mentira em 7 dos 9 temas (uma quase cheia, uma cheia,
//        uma amanhã com a sala aberta, uma que já aconteceu e uma cancelada pela equipe) e reserva vagas para os líderes
//        fictícios. A Camila Duarte tem vaga no encontro de amanhã. A Juliana Rocha não tem nenhuma: ela fica livre para pedir.
//   node scripts/dados-de-teste/encontros-local.mjs apagar -> tira essas datas com tudo o que foi pedido nelas, também o que você
//        pediu depois pela tela (os créditos voltam), e os "Avise-me" de exemplo.
//
// Vai direto no banco: nada de e-mail nem de sino, e os pedidos já nascem lembrados, para a véspera não mandar um e-mail por líder
// fictício. O servidor precisa ter subido uma vez com a V66. A chave geral dos pedidos não muda: ela fica no painel, em Loja, Configurações. Precisa dos líderes do comunidade-local.mjs. O que foi criado fica anotado em
// encontros-local.json, nesta pasta e fora do git.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = dirname(fileURLToPath(import.meta.url));
const PSQL = process.env.PSQL ?? 'C:/Program Files/PostgreSQL/18/bin/psql.exe';
const BANCO = process.env.BANCO ?? 'diagnostico_lider';
const ESTADO = join(PASTA, BANCO === 'diagnostico_lider' ? 'encontros-local.json' : `encontros-local-${BANCO}.json`);
/** Um endereço que não leva a sala nenhuma. */
const SALA = 'https://example.com/sala-de-exemplo';
const HORA = 3_600_000;
const DIA = 24 * HORA;
const AGORA = new Date();

/** As datas: o tema, daqui a quantos dias, a hora de Brasília, as vagas e quantas já têm dono. */
const DATAS = [
  { tema: 'adulto-da-sala', dias: 1, hora: 19, vagas: 20, tomadas: 9, sala: true, com: ['camila.duarte'] },
  { tema: 'exigir-com-respeito', dias: 9, hora: 19, vagas: 15, tomadas: 12 },
  { tema: 'exigir-com-respeito', dias: 23, hora: 19, vagas: 20, tomadas: 4 },
  { tema: 'combinado-e-combinado', dias: 11, hora: 19, vagas: 10, tomadas: 10 },
  { tema: 'conversa-sem-sanduiche', dias: 16, hora: 12, vagas: 20, tomadas: 6 },
  { tema: 'conversa-sem-sanduiche', dias: 30, hora: 19, vagas: 20, tomadas: 0 },
  { tema: 'pergunte-ao-ale', dias: 18, hora: 19, vagas: 30, tomadas: 8 },
  { tema: 'chega-de-deixa-que-eu-faco', dias: 25, hora: 8, vagas: 20, tomadas: 2 },
  { tema: 'oficina-conversa-dificil', dias: 37, hora: 9, vagas: 8, tomadas: 3 },
  { tema: 'adulto-da-sala', dias: -13, hora: 19, vagas: 20, tomadas: 8, fim: 'concluido', sala: true },
  { tema: 'problema-na-mesa', dias: 20, hora: 19, vagas: 20, tomadas: 3, fim: 'cancelado', motivo: 'O horário não funcionou para quem conduz.' },
];

/** Quem espera uma data: o tema e quantas pessoas. */
const ESPERAS = { 'problema-na-mesa': 6, 'lider-de-quem-era-colega': 4, 'combinado-e-combinado': 3 };

/** O que algumas pessoas querem levar ao encontro. */
const LEVAR = [
  'Preciso cobrar uma entrega de quem já foi meu colega.',
  'A pessoa mais experiente do time não aceita a mudança do processo.',
  'Quando dou um retorno, a conversa vira justificativa.',
  'Acabo refazendo o trabalho do time para não atrasar.',
  'Duas áreas dependem do meu time e ninguém combina o prazo.',
  'Tenho uma conversa difícil marcada para a semana que vem.',
  'Como cobrar sem parecer que eu desconfio?',
];

function psql(texto) {
  const r = spawnSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', BANCO, '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], {
    input: `set client_encoding = 'UTF8';\n${texto}`,
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD ?? 'root' },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}
const linhas = (texto) => JSON.parse(psql(`select coalesce(json_agg(x), '[]') from (${texto}) x`));
const t = (v) => (v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const em = (d) => (d == null ? 'null' : `'${d.toISOString()}'::timestamptz`);

// ------------------------------------------------------------------ as datas, no horário de Brasília (UTC-3)

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const emBrasilia = (d) => new Date(d.getTime() - 3 * HORA);

/** Daqui a tantos dias, às tantas; no fim de semana, passa para a segunda (ou volta para a sexta, no que já foi). */
function quando(dias, hora) {
  const hoje = emBrasilia(AGORA);
  const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate() + dias, hora));
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + (dias < 0 ? -1 : 1));
  return new Date(d.getTime() + 3 * HORA);
}

/** Como FormatosDaLoja.diaComHora: "quarta, 30 de dezembro, às 19h". */
function diaComHora(d) {
  const b = emBrasilia(d);
  return `${SEMANA[b.getUTCDay()]}, ${b.getUTCDate() === 1 ? '1º' : b.getUTCDate()} de ${MESES[b.getUTCMonth()]}, às ${b.getUTCHours()}h`;
}

// ------------------------------------------------------------------ criar

function criar() {
  if (existsSync(ESTADO)) throw new Error('Já foi criado. Rode "apagar" antes de criar de novo.');
  const itens = new Map(
    linhas("select id, slug, nome, preco, etapas, duracao_min from loja_item where escolha = 'TURMA'").map((i) => [i.slug, i]),
  );
  for (const tema of new Set([...DATAS.map((d) => d.tema), ...Object.keys(ESPERAS)])) {
    if (!itens.has(tema)) throw new Error(`O tema ${tema} não está no banco. Suba o servidor uma vez antes deste script.`);
  }
  const pessoas = linhas(`select id, split_part(email, '@', 1) as quem from portal_conta
    where email like '%@exemplo.com' and ativa and not teste and not cadastro_de_mentor and email not like 'juliana.rocha@%' order by id`);
  if (pessoas.length < 15) throw new Error(`Poucos líderes fictícios no banco (${pessoas.length}).`);

  const antes = {
    opcao: Number(psql('select coalesce(max(id), 0) from loja_opcao')),
    movimento: Number(psql('select coalesce(max(id), 0) from loja_movimento')),
  };
  const comVaga = new Map(); // tema -> quem já tem (ou já teve) vaga nele
  const gastos = new Map(); // conta -> créditos usados
  const partes = [];
  let vez = 0;
  let fala = 0;
  DATAS.forEach((d, ordem) => {
    const item = itens.get(d.tema);
    const inicio = quando(d.dias, d.hora);
    const cancelada = d.fim === 'cancelado' ? new Date(AGORA.getTime() - 2 * DIA) : null;
    partes.push(`insert into loja_opcao (item_id, ordem, inicio, vagas, link_da_sala, ativa, cancelada_em, motivo)
      values (${item.id}, ${ordem}, ${em(inicio)}, ${d.vagas}, ${t(d.sala ? SALA : null)}, ${!cancelada}, ${em(cancelada)}, ${t(d.motivo)})
      returning id into opcao;`);
    const nele = comVaga.get(d.tema) ?? new Set();
    comVaga.set(d.tema, nele);
    for (let n = 0; n < d.tomadas; n++) {
      const marcada = d.com?.[n] && pessoas.find((p) => p.quem === d.com[n]);
      let quem = marcada;
      for (let i = 0; !quem && i < pessoas.length; i++) {
        const p = pessoas[(vez + i) % pessoas.length];
        if (!nele.has(p.id)) {
          quem = p;
          vez += i + 1;
        }
      }
      if (!quem) throw new Error(`Faltam líderes para o tema ${d.tema}.`);
      nele.add(quem.id);
      const feito = new Date(Math.min(AGORA.getTime(), inicio.getTime()) - (3 + (n % 5)) * DIA - n * 37 * 60_000);
      const levar = n % 3 === 0 ? LEVAR[fala++ % LEVAR.length] : null;
      const concluido = d.fim === 'concluido' ? new Date(inicio.getTime() + ((item.duracao_min ?? 120) + 120) * 60_000) : null;
      partes.push(`insert into loja_pedido (conta_id, item_id, item_nome, preco, etapas, etapa, situacao, aguarda_aprovacao, opcao_id, opcao_texto,
          escolha_texto, previsto_em, feito_em, concluido_em, cancelado_em, motivo, lembrete_em, lembrete_da_hora_em)
        values (${quem.id}, ${item.id}, ${t(item.nome)}, ${item.preco}, ${t(item.etapas)}, ${concluido ? 1 : 0},
          ${t(concluido ? 'CONCLUIDO' : cancelada ? 'CANCELADO' : 'ABERTO')}, false, opcao, ${t(`Turma de ${diaComHora(inicio)}`)},
          ${t(levar)}, ${em(inicio)}, ${em(feito)}, ${em(concluido)}, ${em(cancelada)}, ${t(cancelada && d.motivo)}, ${em(feito)}, ${em(feito)})
        returning id into pedido;
        insert into loja_evento (pedido_id, tipo, etapa, texto, em) values (pedido, 'CRIADO', 0, 'Pedido feito', ${em(feito)});
        insert into loja_movimento (conta_id, tipo, valor, titulo, detalhe, pedido_id, em)
          values (${quem.id}, 'TROCA', ${-item.preco}, ${t(item.nome)}, 'Pedido ' || pedido, pedido, ${em(feito)});`);
      if (concluido)
        partes.push(`insert into loja_evento (pedido_id, tipo, etapa, texto, em) values (pedido, 'ETAPA', 1, 'Encontro realizado', ${em(concluido)});`);
      if (cancelada)
        partes.push(`insert into loja_evento (pedido_id, tipo, etapa, texto, em, usuario_nome)
            values (pedido, 'CANCELADO', null, ${t(`Encontro cancelado pela equipe: ${d.motivo}`)}, ${em(cancelada)}, 'Equipe da Loja');
          insert into loja_movimento (conta_id, tipo, valor, titulo, detalhe, pedido_id, em)
            values (${quem.id}, 'DEVOLUCAO', ${item.preco}, ${t(item.nome)}, 'Pedido ' || pedido || ' cancelado', pedido, ${em(cancelada)});`);
      else gastos.set(quem.id, (gastos.get(quem.id) ?? 0) + item.preco);
    }
  });
  for (const [conta, valor] of gastos)
    partes.push(`insert into loja_movimento (conta_id, tipo, valor, titulo, detalhe, em, usuario_nome)
      values (${conta}, 'AJUSTE', ${valor}, 'Ajuste da equipe', 'Créditos de exemplo para os encontros', ${em(new Date(AGORA.getTime() - 30 * DIA))}, 'Equipe da Loja');`);

  const esperas = Object.entries(ESPERAS).flatMap(([tema, quantas]) =>
    pessoas
      .filter((p) => !comVaga.get(tema)?.has(p.id))
      .slice(0, quantas)
      .map((p, i) => ({ conta: p.id, item: itens.get(tema).id, em: new Date(AGORA.getTime() - (i + 1) * 9 * HORA) })),
  );
  const jaTinha = new Set(linhas('select conta_id, item_id from loja_aviso').map((a) => `${a.conta_id}:${a.item_id}`));
  const novas = esperas.filter((e) => !jaTinha.has(`${e.conta}:${e.item}`));
  for (const e of novas) partes.push(`insert into loja_aviso (conta_id, item_id, criado_em) values (${e.conta}, ${e.item}, ${em(e.em)});`);

  psql(`do $criar$ declare opcao bigint; pedido bigint; begin\n${partes.join('\n')}\nend $criar$;`);
  writeFileSync(
    ESTADO,
    JSON.stringify({
      opcoes: linhas(`select id from loja_opcao where id > ${antes.opcao} order by id`).map((o) => o.id),
      ajustes: linhas(
        `select id from loja_movimento where id > ${antes.movimento} and tipo = 'AJUSTE' and detalhe = 'Créditos de exemplo para os encontros'`,
      ).map((m) => m.id),
      avisos: novas.map((e) => [e.conta, e.item]),
    }),
  );
  console.log(`${DATAS.length} datas, ${DATAS.reduce((n, d) => n + d.tomadas, 0)} pedidos e ${novas.length} "Avise-me".`);
  if (psql('select trocas_ligadas from loja_configuracao') !== 't')
    console.log('Os pedidos da Loja estão fechados. Para testar, abra no painel, em Loja, Configurações.');
}

// ------------------------------------------------------------------ apagar

function apagar() {
  if (!existsSync(ESTADO)) return console.log('Não há encontros de exemplo para apagar.');
  const { opcoes, ajustes, avisos } = JSON.parse(readFileSync(ESTADO, 'utf8'));
  const lista = (ids) => (ids.length ? ids.join(',') : '0');
  psql(`begin;
    delete from portal_aviso a using loja_pedido p where p.opcao_id in (${lista(opcoes)}) and a.chave like 'loja:pedido:' || p.id || ':%';
    delete from loja_movimento where pedido_id in (select id from loja_pedido where opcao_id in (${lista(opcoes)}));
    delete from loja_pedido where opcao_id in (${lista(opcoes)});
    delete from loja_opcao where id in (${lista(opcoes)});
    delete from loja_movimento where id in (${lista(ajustes)}) and tipo = 'AJUSTE';
    ${avisos.map(([conta, item]) => `delete from loja_aviso where conta_id = ${conta} and item_id = ${item};`).join('\n    ')}
    commit;`);
  unlinkSync(ESTADO);
  console.log('Encontros de exemplo apagados.');
}

const acao = process.argv[2];
if (acao === 'criar') criar();
else if (acao === 'apagar') apagar();
else console.log('Use: node scripts/dados-de-teste/encontros-local.mjs criar | apagar');
