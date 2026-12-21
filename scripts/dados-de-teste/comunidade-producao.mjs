#!/usr/bin/env node
// Leva a Comunidade de teste do banco LOCAL para o de PRODUÇÃO (pelo railway ssh no serviço Postgres), para o cliente
// ver o mural cheio: os membros com perfil, as conversas (com as Perguntas de segunda), as respostas em dois níveis, o
// Ajudou e o Apoio, quem segue o quê, as perguntas ao mentor (com as respostas), o "Eu também" e as denúncias abertas.
//
// Os 23 líderes fictícios do local (@exemplo.com, do comunidade-local.mjs) viram líderes da "Vale Norte Logística
// (teste)" do popular.mjs, do mesmo gênero e entre os que mais estudam (com uso, certificados e pontos de verdade): o
// nome no perfil, no código do perfil, na busca e o primeiro nome citado nos textos acompanham a troca. A Clara e a
// Priscila ficam de fora (o cliente entra com elas e passa pela entrada na comunidade), e com elas os testes feitos à
// mão no local. Nada de e-mail nem de sino: vai direto no banco.
//
//   node scripts/dados-de-teste/comunidade-producao.mjs        leva (rode antes o popular.mjs --producao)
//   node scripts/dados-de-teste/comunidade-producao.mjs --sql  mostra o SQL, sem rodar
//
// Só leva para uma comunidade de produção sem membros, conversas, perguntas e denúncias. Para tirar: rodar o
// popular.mjs --producao de novo apaga as contas @valenorte.example e, com elas, tudo o que é delas na comunidade (as
// Perguntas de segunda e as respostas do mentor ficam).

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PSQL = process.env.PSQL ?? 'C:/Program Files/PostgreSQL/18/bin/psql.exe';
const RAILWAY = { projeto: '81753154-adda-4a24-9a6a-085b73a993cd', ambiente: 'production', servico: 'Postgres' };
const SO_SQL = process.argv.includes('--sql');

/** Quem do local vira quem em produção (mesmo gênero; os quatro primeiros nomes iguais ficam iguais). */
const MAPA = {
  'juliana.rocha@exemplo.com': 'mariana.esteves@valenorte.example',
  'patricia.gomes@exemplo.com': 'raquel.siqueira@valenorte.example',
  'camila.duarte@exemplo.com': 'natalia.guimaraes@valenorte.example',
  'fernanda.lima@exemplo.com': 'fernanda.viana@valenorte.example',
  'mariana.costa@exemplo.com': 'helena.bittencourt@valenorte.example',
  'claudia.freitas@exemplo.com': 'cintia.matos@valenorte.example',
  'aline.barbosa@exemplo.com': 'aline.medeiros@valenorte.example',
  'renata.alves@exemplo.com': 'eduarda.lins@valenorte.example',
  'simone.araujo@exemplo.com': 'simone.cardoso@valenorte.example',
  'bruna.carvalho@exemplo.com': 'karina.bastos@valenorte.example',
  'tatiane.souza@exemplo.com': 'tatiana.dutra@valenorte.example',
  'vanessa.pinto@exemplo.com': 'vanessa.paiva@valenorte.example',
  'marcos.oliveira@exemplo.com': 'marcelo.brandao@valenorte.example',
  'lucas.martins@exemplo.com': 'fabio.teixeira@valenorte.example',
  'roberto.nunes@exemplo.com': 'gustavo.rezende@valenorte.example',
  'rafael.oliveira@exemplo.com': 'daniel.fontes@valenorte.example',
  'thiago.ramos@exemplo.com': 'thiago.albuquerque@valenorte.example',
  'eduardo.pires@exemplo.com': 'wagner.leal@valenorte.example',
  'gustavo.silva@exemplo.com': 'mauricio.sales@valenorte.example',
  'vinicius.teixeira@exemplo.com': 'nicolas.barreto@valenorte.example',
  'sergio.mendes@exemplo.com': 'hugo.damasceno@valenorte.example',
  'leonardo.prado@exemplo.com': 'caio.lacerda@valenorte.example',
  'henrique.lopes@exemplo.com': 'henrique.saldanha@valenorte.example',
};

// ------------------------------------------------------------------ bancos

function rodar(comando, argumentos, entrada) {
  const r = spawnSync(comando, argumentos, {
    input: entrada,
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD ?? 'root' },
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (r.error) throw new Error(`Não deu para rodar ${comando}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`O psql parou com erro:\n${r.stderr}`);
  return r.stdout;
}

/** O railway do npm global (o .exe ao lado do node) ou o do PATH, como no popular.mjs. */
function acharRailway() {
  if (process.env.RAILWAY) return process.env.RAILWAY;
  const global = join(dirname(process.execPath), 'node_modules', '@railway', 'cli', 'bin', 'railway.exe');
  return existsSync(global) ? global : 'railway';
}

const opcoes = ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-f', '-'];
const local = (sql) => rodar(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'diagnostico_lider', ...opcoes], `set client_encoding = 'UTF8';\n${sql}`);
const producao = (sql) =>
  rodar(
    acharRailway(),
    ['ssh', '-p', RAILWAY.projeto, '-e', RAILWAY.ambiente, '-s', RAILWAY.servico, '--', 'psql', '-h', 'localhost', '-U', 'postgres', '-d', 'railway', ...opcoes],
    `set client_encoding = 'UTF8';\n${sql}`,
  );
const json = (sql) => JSON.parse(local(`select coalesce(json_agg(x), '[]') from (${sql}) x;`).trim());

// ------------------------------------------------------------------ o que sai do local

const contas = json(`select id, email, nome from portal_conta where email in (${Object.keys(MAPA).map((e) => `'${e}'`).join(', ')})`);
const faltam = Object.keys(MAPA).filter((e) => !contas.some((c) => c.email === e));
if (faltam.length) throw new Error(`Faltam no banco local: ${faltam.join(', ')}`);

// Os nomes de produção (os do popular.mjs) vêm de lá.
const destinos = Object.values(MAPA);
const nomesDeProducao = new Map(
  producao(`select coalesce(json_agg(json_build_object('email', email, 'nome', nome)), '[]') from portal_conta where email in (${destinos.map((e) => `'${e}'`).join(', ')});`)
    .trim()
    .split('\n')
    .flatMap((l) => (l.trim().startsWith('[') ? JSON.parse(l) : []))
    .map((c) => [c.email, c.nome]),
);
const semConta = destinos.filter((e) => !nomesDeProducao.has(e));
if (semConta.length) throw new Error(`Faltam em produção (rode o popular.mjs --producao antes): ${semConta.join(', ')}`);

const pessoa = new Map(contas.map((c) => [c.id, { emailLocal: c.email, nomeLocal: c.nome, email: MAPA[c.email], nome: nomesDeProducao.get(MAPA[c.email]) }]));
const ids = [...pessoa.keys()].join(', ');

const membros = json(`select * from comunidade_membro where conta_id in (${ids}) order by criado_em`);
const posts = json(`select * from comunidade_post where autor_id in (${ids}) or (autor_id is null and tipo = 'RITUAL') order by id`);
const idsPosts = new Set(posts.map((p) => p.id));
const respostas = json(`select * from comunidade_resposta where autor_id in (${ids}) order by id`).filter((r) => idsPosts.has(r.post_id));
// Uma resposta a outra que ficou de fora também fica de fora (a ordem por id põe o pai antes).
const idsRespostas = new Set();
const respostasQueVao = respostas.filter((r) => {
  if (r.pai_id !== null && !idsRespostas.has(r.pai_id)) return false;
  idsRespostas.add(r.id);
  return true;
});
const mentor = json(`select * from comunidade_resposta_do_mentor order by id`);
const perguntas = json(`select * from comunidade_pergunta where conta_id in (${ids}) order by id`);
const idsPerguntas = new Set(perguntas.map((p) => p.id));
const euTambem = json(`select * from comunidade_pergunta_eu_tambem where conta_id in (${ids})`).filter((e) => idsPerguntas.has(e.pergunta_id));
const alvoExiste = (alvo, id) => (alvo === 'POST' ? idsPosts.has(id) : alvo === 'RESPOSTA' ? idsRespostas.has(id) : false);
const reacoes = json(`select * from comunidade_reacao where conta_id in (${ids})`).filter((r) => alvoExiste(r.alvo, r.alvo_id));
const seguindo = json(`select * from comunidade_seguindo where conta_id in (${ids})`).filter((s) => idsPosts.has(s.post_id));
const seguidos = json(`select * from comunidade_conteudo_seguido where conta_id in (${ids})`);
const denuncias = json(`select * from comunidade_denuncia where autor_id in (${ids}) order by id`).filter((d) => alvoExiste(d.alvo, d.alvo_id));
const idsDenuncias = new Set(denuncias.map((d) => d.id));
const denunciantes = json(`select * from comunidade_denuncia_pessoa where conta_id in (${ids})`).filter((d) => idsDenuncias.has(d.denuncia_id));
const ocultos = json(`select * from comunidade_oculto_para where conta_id in (${ids})`).filter((o) => alvoExiste(o.alvo, o.alvo_id));
const semanas = json(`select s.semana, s.texto, s.escolhida_em, p.texto as pergunta from comunidade_semana_do_ritual s join comunidade_pergunta_de_segunda p on p.id = s.pergunta_id order by s.semana`);

// ------------------------------------------------------------------ os nomes trocados

const MARCAS = /\p{M}+/gu;
const semAcento = (t) => (t ?? '').normalize('NFD').replace(MARCAS, '').toLowerCase();
const normalizar = (...partes) => semAcento(partes.join(' ')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const primeiro = (nome) => nome.split(' ')[0];

const trocas = new Map(); // primeiro nome antigo -> novo (só os que mudam)
const trocasSemAcento = new Map();
for (const p of pessoa.values()) {
  if (primeiro(p.nomeLocal) !== primeiro(p.nome)) {
    trocas.set(primeiro(p.nomeLocal), primeiro(p.nome));
    trocasSemAcento.set(semAcento(primeiro(p.nomeLocal)), semAcento(primeiro(p.nome)));
  }
}
const regexDe = (chaves) => new RegExp(`(?<![\\p{L}\\p{N}])(${[...chaves].sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
const RE = regexDe(trocas.keys());
const RE_BUSCA = regexDe(trocasSemAcento.keys());
const trocar = (t) => (t === null || t === undefined ? t : t.replace(RE, (n) => trocas.get(n)));

/** A busca de quem escreveu: o nome dele na frente e o texto depois (como o servidor guarda). */
function busca(antiga, autor) {
  const nomeAntigo = normalizar(autor.nomeLocal);
  const resto = antiga.startsWith(`${nomeAntigo} `) || antiga === nomeAntigo ? antiga.slice(nomeAntigo.length).trim() : antiga;
  const trocado = resto.replace(RE_BUSCA, (n) => trocasSemAcento.get(n));
  return normalizar(autor.nome, trocado);
}

const codigoDe = (codigoAntigo, nome) => `${normalizar(nome).replace(/ /g, '-')}-${codigoAntigo.split('-').pop()}`;

// ------------------------------------------------------------------ o SQL de produção

const v = (x) => {
  if (x === null || x === undefined) return 'null';
  if (typeof x === 'number') return String(x);
  if (typeof x === 'boolean') return String(x);
  return `'${String(x).replace(/'/g, "''")}'`;
};
const conta = (idLocal) => `(select id from conta_de where email = ${v(pessoa.get(idLocal).email)})`;
function inserir(tabela, colunas, linhas, { identidade = false, depois = '' } = {}) {
  if (!linhas.length) return '';
  return `insert into ${tabela} (${colunas.join(', ')})${identidade ? ' overriding system value' : ''} values\n${linhas
    .map((l) => `  (${l.join(', ')})`)
    .join(',\n')}${depois ? `\n${depois}` : ''};`;
}

const sql = [
  'begin;',
  `do $$ begin
  if exists (select 1 from comunidade_membro) or exists (select 1 from comunidade_post where tipo = 'CONVERSA')
     or exists (select 1 from comunidade_pergunta) or exists (select 1 from comunidade_resposta_do_mentor)
     or exists (select 1 from comunidade_denuncia) then
    raise exception 'A comunidade de produção já tem dados: nada foi levado.';
  end if;
end $$;`,
  `create temp table conta_de (email text primary key, id bigint not null);
insert into conta_de select email, id from portal_conta where email in (${destinos.map(v).join(', ')});
do $$ begin
  if (select count(*) from conta_de) <> ${destinos.length} then raise exception 'Faltam contas da Vale Norte em produção.'; end if;
end $$;`,
  // As semanas da Pergunta de segunda (as que produção ainda não tem), pelo texto da pergunta.
  ...semanas.map(
    (s) => `insert into comunidade_semana_do_ritual (semana, pergunta_id, texto, escolhida_em)
  select ${v(s.semana)}::date, p.id, ${v(s.texto)}, ${v(s.escolhida_em)}::timestamptz from comunidade_pergunta_de_segunda p where p.texto = ${v(s.pergunta)}
  on conflict do nothing;`,
  ),
  inserir(
    'comunidade_membro',
    ['conta_id', 'codigo', 'comunidade', 'aceitou_regras_em', 'linha', 'sobre', 'temas', 'trajetoria', 'momento', 'mostrar_certificados', 'busca', 'criado_em', 'atualizado_em', 'oculto_em', 'oculto_por'],
    membros.map((m) => {
      const p = pessoa.get(m.conta_id);
      return [conta(m.conta_id), v(codigoDe(m.codigo, p.nome)), "'aberta'", v(m.aceitou_regras_em), v(trocar(m.linha)), v(trocar(m.sobre)), v(m.temas), v(trocar(m.trajetoria)),
        v(m.momento), v(m.mostrar_certificados), v(busca(m.busca, p)), v(m.criado_em), v(m.atualizado_em), v(m.oculto_em), v(m.oculto_por)];
    }),
  ),
  inserir(
    'comunidade_resposta_do_mentor',
    ['id', 'conteudo', 'aula', 'texto', 'respondida_em', 'respondida_por_id', 'respondida_por', 'editada_em', 'editada_por'],
    mentor.map((r) => [v(r.id), v(r.conteudo), v(r.aula), v(trocar(r.texto)), v(r.respondida_em), 'null', v(r.respondida_por), v(r.editada_em), v(r.editada_por)]),
    { identidade: true },
  ),
  inserir(
    'comunidade_post',
    ['id', 'comunidade', 'autor_id', 'tipo', 'texto', 'conteudo', 'fixado', 'criado_em', 'editado_em', 'ultima_atividade_em', 'respostas', 'ajudou', 'apoio', 'oculto_em', 'oculto_por', 'apagado_em', 'busca', 'semana'],
    posts.map((p) => {
      const autor = p.autor_id === null ? null : pessoa.get(p.autor_id);
      return [v(p.id), "'aberta'", autor ? conta(p.autor_id) : 'null', v(p.tipo), v(trocar(p.texto)), v(p.conteudo), v(p.fixado), v(p.criado_em), v(p.editado_em), v(p.ultima_atividade_em),
        '0', '0', '0', v(p.oculto_em), v(p.oculto_por), v(p.apagado_em), v(autor ? busca(p.busca, autor) : p.busca), p.semana ? `${v(p.semana)}::date` : 'null'];
    }),
    { identidade: true },
  ),
  inserir(
    'comunidade_resposta',
    ['id', 'post_id', 'pai_id', 'autor_id', 'texto', 'criado_em', 'ajudou', 'oculto_em', 'oculto_por', 'apagado_em', 'busca'],
    respostasQueVao.map((r) => [v(r.id), v(r.post_id), v(r.pai_id), conta(r.autor_id), v(trocar(r.texto)), v(r.criado_em), '0', v(r.oculto_em), v(r.oculto_por), v(r.apagado_em),
      v(busca(r.busca, pessoa.get(r.autor_id)))]),
    { identidade: true },
  ),
  inserir(
    'comunidade_pergunta',
    ['id', 'conta_id', 'comunidade', 'conteudo', 'aula', 'texto', 'no_video', 'criado_em', 'eu_tambem', 'resposta_id', 'apagada_em', 'busca'],
    perguntas.map((q) => [v(q.id), conta(q.conta_id), "'aberta'", v(q.conteudo), v(q.aula), v(trocar(q.texto)), v(q.no_video), v(q.criado_em), '0', v(q.resposta_id), v(q.apagada_em),
      v(busca(q.busca, pessoa.get(q.conta_id)))]),
    { identidade: true },
  ),
  inserir('comunidade_pergunta_eu_tambem', ['conta_id', 'pergunta_id', 'criado_em'], euTambem.map((e) => [conta(e.conta_id), v(e.pergunta_id), v(e.criado_em)])),
  inserir('comunidade_reacao', ['conta_id', 'alvo', 'alvo_id', 'tipo', 'criado_em'], reacoes.map((r) => [conta(r.conta_id), v(r.alvo), v(r.alvo_id), v(r.tipo), v(r.criado_em)])),
  inserir('comunidade_seguindo', ['conta_id', 'post_id', 'desde'], seguindo.map((s) => [conta(s.conta_id), v(s.post_id), v(s.desde)])),
  inserir('comunidade_conteudo_seguido', ['conta_id', 'conteudo', 'desde'], seguidos.map((s) => [conta(s.conta_id), v(s.conteudo), v(s.desde)])),
  inserir(
    'comunidade_denuncia',
    ['id', 'alvo', 'alvo_id', 'comunidade', 'autor_id', 'motivo', 'prazo_em', 'criada_em', 'pessoas', 'situacao', 'decidida_em', 'decidida_por_id', 'decidida_por', 'nota_da_decisao', 'trecho', 'contestavel_ate'],
    denuncias.map((d) => [v(d.id), v(d.alvo), v(d.alvo_id), "'aberta'", conta(d.autor_id), v(d.motivo), v(d.prazo_em), v(d.criada_em), '0', v(d.situacao), v(d.decidida_em), 'null', v(d.decidida_por),
      v(d.nota_da_decisao), v(trocar(d.trecho)), v(d.contestavel_ate)]),
    { identidade: true },
  ),
  inserir('comunidade_denuncia_pessoa', ['denuncia_id', 'conta_id', 'motivo', 'nota', 'criada_em'], denunciantes.map((d) => [v(d.denuncia_id), conta(d.conta_id), v(d.motivo), v(trocar(d.nota)), v(d.criada_em)])),
  inserir('comunidade_oculto_para', ['conta_id', 'alvo', 'alvo_id', 'criado_em'], ocultos.map((o) => [conta(o.conta_id), v(o.alvo), v(o.alvo_id), v(o.criado_em)])),
  // Os contadores, recontados como o servidor reconta (o que ficou de fora não conta).
  `update comunidade_post p set
  respostas = (select count(*) from comunidade_resposta r where r.post_id = p.id and r.apagado_em is null and r.oculto_em is null),
  ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'AJUDOU'),
  apoio = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'APOIO'),
  ultima_atividade_em = greatest(p.criado_em, coalesce((select max(r.criado_em) from comunidade_resposta r where r.post_id = p.id), p.criado_em));
update comunidade_resposta r set ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'RESPOSTA' and x.alvo_id = r.id and x.tipo = 'AJUDOU');
update comunidade_pergunta q set eu_tambem = (select count(*) from comunidade_pergunta_eu_tambem e where e.pergunta_id = q.id);
update comunidade_denuncia d set pessoas = greatest(1, (select count(*) from comunidade_denuncia_pessoa x where x.denuncia_id = d.id));`,
  ...['comunidade_post', 'comunidade_resposta', 'comunidade_pergunta', 'comunidade_resposta_do_mentor', 'comunidade_denuncia'].map(
    (t) => `select setval(pg_get_serial_sequence('${t}', 'id'), greatest((select coalesce(max(id), 0) from ${t}), 1));`,
  ),
  `select json_build_object('membros', (select count(*) from comunidade_membro), 'conversas', (select count(*) from comunidade_post where tipo = 'CONVERSA'),
  'perguntas_de_segunda', (select count(*) from comunidade_post where tipo = 'RITUAL'), 'respostas', (select count(*) from comunidade_resposta),
  'reacoes', (select count(*) from comunidade_reacao), 'perguntas_ao_mentor', (select count(*) from comunidade_pergunta),
  'respondidas', (select count(*) from comunidade_pergunta where resposta_id is not null), 'denuncias', (select count(*) from comunidade_denuncia));`,
  'commit;',
]
  .filter(Boolean)
  .join('\n\n');

if (SO_SQL) {
  process.stdout.write(`${sql}\n`);
  process.exit(0);
}

const saida = producao(sql).trim().split('\n').filter((l) => l.trim().startsWith('{')).pop();
const r = JSON.parse(saida);
console.log('Pronto (produção): a comunidade com');
console.log(`  ${r.membros} membros, ${r.conversas} conversas e ${r.perguntas_de_segunda} Perguntas de segunda, ${r.respostas} respostas e ${r.reacoes} Ajudou/Apoio;`);
console.log(`  ${r.perguntas_ao_mentor} perguntas ao mentor (${r.respondidas} respondidas) e ${r.denuncias} denúncias para decidir.`);
console.log(`  Trocas de nome nos textos: ${[...trocas].map(([a, b]) => `${a} → ${b}`).join(', ')}.`);
