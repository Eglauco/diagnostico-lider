// Dados de teste da Comunidade, só no banco e no backend LOCAIS (localhost), para testar de ponta a ponta no navegador.
//
//   node scripts/dados-de-teste/comunidade-local.mjs criar    -> contas dos líderes fictícios (Construtora Horizonte e
//        Comunidade aberta), combinados aceitos, perfis, conversas, respostas em 2 níveis, Ajudou, conteúdos seguidos,
//        perguntas ao mentor esperando resposta e denúncias para decidir. As datas ficam espalhadas pelos últimos dias.
//   (reinicie o backend: ele publica a Pergunta de segunda nas comunidades que já têm líderes)
//   node scripts/dados-de-teste/comunidade-local.mjs ritual   -> respostas e Apoio na Pergunta de segunda.
//   node scripts/dados-de-teste/comunidade-local.mjs apagar   -> apaga as contas (e tudo que pende delas), as Perguntas
//        de segunda e as respostas do mentor criadas depois do criar, e o arquivo de acesso.
//
// As senhas são aleatórias e nunca aparecem na tela: as das contas que você usa no navegador (Juliana Rocha, líder da
// Construtora Horizonte, e Camila Duarte, da Comunidade aberta) ficam em acesso-comunidade-local.txt, nesta pasta e
// fora do git. Os líderes usam os diagnósticos fictícios que já existem no banco local (e-mails @exemplo.com).
// O backend precisa estar no ar em localhost:8080.
import { spawnSync } from 'node:child_process';
import { pbkdf2Sync, randomBytes, randomInt } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = dirname(fileURLToPath(import.meta.url));
const ESTADO = join(PASTA, 'comunidade-local-antes.json');
const SENHAS = join(PASTA, 'comunidade-local-senhas.json');
const ACESSO = join(PASTA, 'acesso-comunidade-local.txt');
const PSQL = process.env.PSQL ?? 'C:/Program Files/PostgreSQL/18/bin/psql.exe';
const API = 'http://localhost:8080/api/portal';

const LIDERES = {
  juliana: { email: 'juliana.rocha@exemplo.com', nome: 'Juliana Rocha', voce: true },
  marcos: { email: 'marcos.oliveira@exemplo.com', nome: 'Marcos Oliveira' },
  lucas: { email: 'lucas.martins@exemplo.com', nome: 'Lucas Martins' },
  patricia: { email: 'patricia.gomes@exemplo.com', nome: 'Patrícia Gomes' },
  roberto: { email: 'roberto.nunes@exemplo.com', nome: 'Roberto Nunes' },
  camila: { email: 'camila.duarte@exemplo.com', nome: 'Camila Duarte', voce: true },
  fernanda: { email: 'fernanda.lima@exemplo.com', nome: 'Fernanda Lima' },
  mariana: { email: 'mariana.costa@exemplo.com', nome: 'Mariana Costa' },
  rafael: { email: 'rafael.oliveira@exemplo.com', nome: 'Rafael Oliveira' },
};

const PERFIS = {
  juliana: { linha: 'Coordenadora de obras · lidera 14 pessoas', momento: 'primeira' },
  marcos: {
    linha: 'Engenheiro de produção · canteiro de Campinas',
    sobre: 'Engenheiro há 9 anos e líder de encarregados há 4. Gosto de obra organizada e de gente que pergunta.',
    temas: ['Planejamento de obra', 'Delegação', 'Segurança'],
    trajetoria: [
      { cargo: 'Engenheiro de produção', inicio: 2022, fim: null, detalhe: 'Construtora Horizonte' },
      { cargo: 'Engenheiro de campo', inicio: 2017, fim: 2022, detalhe: null },
    ],
    momento: 'lideres',
  },
  lucas: {
    linha: 'Supervisor de segurança do trabalho',
    sobre: 'Virei supervisor do time em que eu trabalhava. Ainda aprendendo a cobrar sem perder a parceria.',
    temas: ['Primeira liderança', 'Segurança do trabalho'],
    momento: 'primeira',
  },
  patricia: {
    linha: 'Gerente de suprimentos',
    sobre: 'Cuido de compras e contratos de 6 obras. Acredito em reunião curta e combinado por escrito.',
    temas: ['Negociação', 'Reuniões', 'Formar sucessores'],
    trajetoria: [{ cargo: 'Gerente de suprimentos', inicio: 2021, fim: null, detalhe: 'Construtora Horizonte' }],
    momento: 'gerencia',
  },
  roberto: {
    linha: 'Mestre de obras há 12 anos, líder de equipe há 3',
    temas: ['Conversas difíceis', 'Equipe de campo'],
    momento: 'transicao',
  },
  camila: { linha: 'Líder de atendimento numa empresa de 40 pessoas', momento: 'primeira' },
  fernanda: { linha: 'Coordenadora de um time remoto de produto', temas: ['Liderança remota'], momento: 'lideres' },
  mariana: { linha: 'Analista sênior liderando projetos sem cargo', temas: ['Influência'], momento: 'transicao' },
  rafael: { linha: 'Gerente de operações', momento: 'gerencia' },
};

// As conversas: quem escreveu, o texto, o conteúdo citado (ou o mural) e há quantas horas.
const POSTS = [
  { k: 'p1', de: 'marcos', h: 120, c: 'lider-que-forma-lideres', t: 'Como vocês dividem o tempo entre apagar incêndio na obra e pensar no time? Eu termino a semana sem ter conversado com ninguém da equipe sobre o desenvolvimento deles.' },
  { k: 'p2', de: 'juliana', h: 98, c: 'feedback-que-move', t: 'Fiz o roteiro de situação, comportamento e impacto pela primeira vez com um encarregado que vivia atrasando a concretagem. Ele não se defendeu e ainda trouxe uma solução. Alguém mais testou?' },
  { k: 'p3', de: 'patricia', h: 92, c: 'reunioes-que-resolvem', t: 'Dica que funcionou aqui em suprimentos: reunião de 15 minutos em pé, na segunda, com uma pergunta só: o que pode travar a obra nesta semana?' },
  { k: 'p4', de: 'lucas', h: 75, c: 'do-tecnico-ao-gestor', t: 'Primeira semana como supervisor. O time era meu colega até sexta passada. Como vocês fizeram a virada de colega para líder sem parecer que mudaram de lado?' },
  { k: 'p5', de: 'roberto', h: 70, c: 'conversas-dificeis', t: 'Hoje eu disse não para um pedido do diretor pela primeira vez, com os números na mão. Ele aceitou e ainda pediu para eu montar o plano. A aula de dizer não para o chefe me ajudou muito.' },
  { k: 'p6', de: 'juliana', h: 50, t: 'Alguém tem um jeito simples de acompanhar as metas da equipe sem virar planilha infinita?' },
  { k: 'p7', de: 'marcos', h: 46, t: 'Semana pesada no canteiro. O que vocês fazem para não descontar a pressão na equipe?' },
  { k: 'p8', de: 'patricia', h: 26, c: 'agenda-de-lider', t: 'Comecei a bloquear 1 hora na sexta só para pensar no time e na minha carreira. Parece pouco, mas é a primeira vez em meses que eu faço isso.' },
  { k: 'p9', de: 'lucas', h: 22, c: 'decisoes-sob-pressao', t: 'Decidi junto com o time a ordem das frentes de trabalho da semana que vem. Demorou mais, mas ninguém reclamou depois. Vale a pena sempre ou só nas decisões que dá para desfazer?' },
  { k: 'p10', de: 'roberto', h: 12, t: 'Vendo planilha pronta de controle de obra, bem completa. Chama no WhatsApp que faço preço especial para quem é da comunidade.' },
  { k: 'p11', de: 'juliana', h: 6, c: 'primeiros-90-dias', t: 'Meus primeiros 90 dias como coordenadora terminam este mês. O que vocês gostariam de ter feito diferente no começo?' },
  // Comunidade aberta (líderes sem empresa).
  { k: 'a1', de: 'camila', h: 80, c: 'agenda-de-lider', t: 'Sou líder numa empresa pequena e não tenho com quem trocar. Como vocês acham tempo para estudar liderança no meio da rotina?' },
  { k: 'a2', de: 'fernanda', h: 52, c: 'liderar-a-distancia', t: 'Fiz a minha primeira conversa individual por vídeo com o time remoto. Cinco perguntas e muito silêncio. Normal?' },
  { k: 'a3', de: 'rafael', h: 28, c: 'decisoes-sob-pressao', t: 'Qual foi a decisão mais difícil que vocês tomaram sem ter todas as informações?' },
  { k: 'a4', de: 'mariana', h: 8, c: 'influencia-sem-cargo', t: 'Influência sem cargo: alguém conseguiu levar uma ideia para outra área sem ser chamado para a reunião?' },
];

// As respostas: em qual conversa, quem, o texto e, nas de 2º nível, a resposta em que respondeu (na).
const RESPOSTAS = [
  { k: 'r1', em: 'p1', de: 'patricia', t: 'Eu reservo a sexta de manhã para olhar quem está pronto para assumir mais. Funciona quando ninguém marca reunião nesse horário.' },
  { k: 'r2', em: 'p1', de: 'juliana', na: 'r1', t: 'Boa ideia, Patrícia. Vou testar a sexta de manhã na próxima semana.' },
  { k: 'r3', em: 'p1', de: 'roberto', t: 'Aqui eu aproveito o café da manhã no canteiro. Dez minutos com cada encarregado por semana.' },
  { k: 'r4', em: 'p2', de: 'marcos', t: 'Testei com o almoxarife. O segredo foi falar do impacto na equipe, não nele.' },
  { k: 'r5', em: 'p2', de: 'lucas', t: 'Vou usar amanhã. Você anotou antes ou foi de cabeça?' },
  { k: 'r6', em: 'p2', de: 'juliana', na: 'r5', t: 'Anotei as três partes num papel. Ajudou a não virar sermão.' },
  { k: 'r7', em: 'p4', de: 'roberto', t: 'Chamei cada um para um café e disse o que mudava e o que não mudava. A amizade ficou, a cobrança também.' },
  { k: 'r8', em: 'p4', de: 'patricia', t: 'Combine as regras logo no início. Depois fica muito mais difícil.' },
  { k: 'r9', em: 'p4', de: 'marcos', t: 'Quem não aguenta a virada não deveria ter aceitado o cargo.' },
  { k: 'r10', em: 'p5', de: 'juliana', t: 'Que vitória, Roberto! Guardei essa para quando eu precisar.' },
  { k: 'r11', em: 'p5', de: 'marcos', t: 'Os números na mão mudam tudo.' },
  { k: 'r12', em: 'p6', de: 'patricia', t: 'Uso um quadro com três colunas: combinado, andando, travado. Só isso.' },
  { k: 'r13', em: 'p6', de: 'roberto', t: 'Quadro branco no contêiner da obra. Todo mundo vê, todo mundo atualiza.' },
  { k: 'r14', em: 'p7', de: 'lucas', t: 'Eu saio do canteiro por 5 minutos antes de responder qualquer coisa que me irritou.' },
  { k: 'r15', em: 'p9', de: 'patricia', t: 'Nas que não dá para desfazer, eu decido e explico. Nas outras, decido junto.' },
  { k: 'r16', em: 'p11', de: 'marcos', t: 'Teria ouvido mais antes de mudar a escala da equipe.' },
  { k: 'r17', em: 'p11', de: 'patricia', t: 'Faria os combinados com o meu gestor por escrito logo na primeira semana.' },
  { k: 'r18', em: 'a1', de: 'fernanda', t: 'Assisto uma aula no almoço, duas vezes por semana.' },
  { k: 'r19', em: 'a1', de: 'mariana', t: 'Ouço as aulas no trânsito. Só o áudio já ajuda.' },
  { k: 'r20', em: 'a2', de: 'rafael', t: 'Normal no começo. Na terceira conversa o silêncio vira conversa.' },
  { k: 'r21', em: 'a3', de: 'camila', t: 'Trocar um fornecedor no meio do mês. Deu certo, mas perdi o sono.' },
];

// Ajudou: em quê (post ou resposta) e quem marcou.
const AJUDOU = [
  ['p2', 'marcos', 'lucas', 'patricia', 'roberto'],
  ['p5', 'juliana', 'marcos', 'patricia'],
  ['p3', 'juliana', 'lucas'],
  ['p1', 'juliana', 'roberto'],
  ['p8', 'roberto'],
  ['r1', 'juliana', 'marcos'],
  ['r7', 'lucas', 'juliana'],
  ['r12', 'juliana'],
  ['a1', 'fernanda', 'rafael'],
  ['a2', 'camila'],
];

const SEGUE = [
  ['juliana', 'feedback-que-move'],
  ['juliana', 'lider-que-forma-lideres'],
  ['marcos', 'lider-que-forma-lideres'],
  ['camila', 'agenda-de-lider'],
];

// Perguntas ao mentor (esperando resposta na fila do painel) e quem marcou "Eu também".
const PERGUNTAS = [
  { de: 'juliana', c: 'feedback-que-move', aula: 'a38', v: 95, h: 30, t: 'Como dar feedback de correção para alguém mais velho e mais experiente do que eu?', tambem: ['lucas', 'roberto'] },
  { de: 'lucas', c: 'do-tecnico-ao-gestor', aula: 'a76', v: 140, h: 20, t: 'Liderando ex-colegas: devo mudar de mesa ou continuar no mesmo lugar?', tambem: ['juliana'] },
  { de: 'patricia', c: 'agenda-de-lider', aula: 'a44', v: null, h: 10, t: 'Qual reunião eu corto primeiro quando todas parecem importantes?', tambem: ['marcos'] },
  { de: 'marcos', c: 'lider-que-forma-lideres', aula: 'a33', v: 60, h: 4, t: 'Como delegar algo importante sem perder o controle do prazo da obra?', tambem: [] },
  { de: 'camila', c: 'conversas-dificeis', aula: 'a27', v: 30, h: 15, t: 'Como abrir a conversa sobre desempenho sem a pessoa achar que vai ser demitida?', tambem: ['fernanda', 'mariana'] },
];

// Denúncias comuns (prazo de 24 h, o texto continua visível para os outros até a decisão).
const DENUNCIAS = [
  { alvo: 'post', em: 'p10', de: 'marcos', motivo: 'venda', nota: null },
  { alvo: 'post', em: 'p10', de: 'patricia', motivo: 'venda', nota: 'Está vendendo coisa na comunidade.' },
  { alvo: 'resposta', em: 'r9', de: 'lucas', motivo: 'assedio', nota: 'Achei agressivo com quem está começando.' },
];

const RITUAL = [
  { de: 'marcos', t: 'O encarregado da frente B. Já passei para ele a reunião de segunda.' },
  { de: 'patricia', t: 'Uma analista que entrou há um ano. Ela já negocia sozinha com dois fornecedores.' },
  { de: 'camila', t: 'Ainda ninguém. Esta pergunta me fez perceber isso.' },
];
const APOIO_NO_RITUAL = ['roberto', 'lucas', 'juliana', 'fernanda'];

function sql(texto) {
  const r = spawnSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'diagnostico_lider', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], {
    input: "set client_encoding = 'UTF8';\n" + texto,
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD ?? 'root' },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}

function senhaAleatoria() {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 16 }, () => letras[randomInt(letras.length)]).join('') + '#7';
}

/** Uma sessão do portal com o XSRF-TOKEN que o Spring pede nas chamadas que alteram dados. */
async function entrar(lider) {
  const pote = new Map();
  const guardar = (r) =>
    r.headers.getSetCookie().forEach((c) => {
      const [par] = c.split(';');
      const i = par.indexOf('=');
      pote.set(par.slice(0, i), par.slice(i + 1));
    });
  const cabecalhos = (metodo, json) => ({
    Cookie: [...pote].map(([k, v]) => k + '=' + v).join('; '),
    ...(metodo !== 'GET' && pote.has('XSRF-TOKEN') ? { 'X-XSRF-TOKEN': decodeURIComponent(pote.get('XSRF-TOKEN')) } : {}),
    ...(json ? { 'Content-Type': 'application/json' } : {}),
  });
  guardar(await fetch(API + '/sessao'));
  const senhas = JSON.parse(readFileSync(SENHAS, 'utf8'));
  const r = await fetch(API + '/entrar', {
    method: 'POST',
    headers: cabecalhos('POST', true),
    body: JSON.stringify({ email: lider.email, senha: senhas[lider.email] }),
  });
  if (!r.ok) throw new Error(`${lider.nome} não entrou: ${r.status}`);
  guardar(r);
  guardar(await fetch(API + '/sessao', { headers: cabecalhos('GET') }));
  return {
    async chamar(metodo, caminho, corpo) {
      const resp = await fetch(API + caminho, {
        method: metodo,
        headers: cabecalhos(metodo, corpo !== undefined),
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      guardar(resp);
      const texto = await resp.text();
      if (!resp.ok) throw new Error(`${lider.nome}: ${metodo} ${caminho} -> ${resp.status} ${texto.slice(0, 300)}`);
      return texto ? JSON.parse(texto) : null;
    },
    async sair() {
      await fetch(API + '/sair', { method: 'POST', headers: cabecalhos('POST') });
    },
  };
}

async function sessoes() {
  const s = {};
  for (const [k, l] of Object.entries(LIDERES)) s[k] = await entrar(l);
  return s;
}

async function sairDeTodas(s) {
  for (const x of Object.values(s)) await x.sair();
}

async function criar() {
  if (existsSync(ESTADO)) throw new Error('Os dados já foram criados. Rode "apagar" antes de criar de novo.');
  const emails = Object.values(LIDERES).map((l) => `'${l.email}'`).join(', ');
  if (sql(`select count(*) from portal_conta where lower(email) in (${emails})`) !== '0') {
    throw new Error('Alguma conta destes líderes já existe no banco local. Apague-a antes (ou rode "apagar").');
  }
  const antes = {
    ultimaConta: Number(sql('select coalesce(max(id), 0) from portal_conta')),
    ultimoPost: Number(sql('select coalesce(max(id), 0) from comunidade_post')),
    ultimaRespostaDoMentor: Number(sql('select coalesce(max(id), 0) from comunidade_resposta_do_mentor')),
  };
  writeFileSync(ESTADO, JSON.stringify(antes));

  const senhas = {};
  for (const l of Object.values(LIDERES)) {
    const senha = senhaAleatoria();
    const sal = randomBytes(8);
    const hash = `{pbkdf2}${Buffer.concat([sal, pbkdf2Sync(senha, sal, 185_000, 32, 'sha1')]).toString('hex')}`;
    sql(`insert into portal_conta (email, nome, senha_hash, criada_em, credenciais_em, ultimo_acesso, ativa)
      values ('${l.email}', '${l.nome.replace(/'/g, "''")}', '${hash}', now() - interval '7 days', now() - interval '7 days', now(), true)`);
    senhas[l.email] = senha;
  }
  writeFileSync(SENHAS, JSON.stringify(senhas));
  console.log(`${Object.keys(LIDERES).length} contas criadas`);

  const s = await sessoes();
  try {
    for (const [k, p] of Object.entries(PERFIS)) {
      await s[k].chamar('POST', '/comunidade/regras');
      await s[k].chamar('PUT', '/comunidade/perfil', {
        linha: p.linha ?? '',
        sobre: p.sobre ?? '',
        temas: p.temas ?? [],
        trajetoria: p.trajetoria ?? [],
        momento: p.momento ?? null,
        mostrarCertificados: false,
      });
    }
    console.log('combinados aceitos e perfis salvos');

    const ids = {};
    for (const p of POSTS) ids[p.k] = (await s[p.de].chamar('POST', '/comunidade/posts', { texto: p.t, conteudo: p.c ?? null })).id;
    for (const r of RESPOSTAS) {
      ids[r.k] = (await s[r.de].chamar('POST', `/comunidade/posts/${ids[r.em]}/respostas`, { texto: r.t, naResposta: r.na ? ids[r.na] : null })).id;
    }
    console.log(`${POSTS.length} conversas e ${RESPOSTAS.length} respostas`);

    for (const [em, ...quem] of AJUDOU) {
      for (const q of quem) await s[q].chamar('PUT', '/comunidade/reacoes', { alvo: em.startsWith('r') ? 'resposta' : 'post', id: ids[em], ligado: true });
    }
    for (const [q, slug] of SEGUE) await s[q].chamar('PUT', `/comunidade/conteudos/${slug}/seguir`, { seguindo: true });

    const perguntas = [];
    for (const p of PERGUNTAS) {
      const feita = await s[p.de].chamar('POST', '/comunidade/perguntas', { conteudo: p.c, aula: p.aula, texto: p.t, noVideo: p.v });
      for (const q of p.tambem) await s[q].chamar('PUT', `/comunidade/perguntas/${feita.id}/eu-tambem`, { marcado: true });
      perguntas.push({ id: feita.id, h: p.h });
    }
    console.log(`${PERGUNTAS.length} perguntas ao mentor esperando resposta`);

    for (const d of DENUNCIAS) {
      await s[d.de].chamar('POST', '/comunidade/denuncias', { alvo: d.alvo, id: String(ids[d.em]), motivo: d.motivo, nota: d.nota });
    }
    console.log(`${DENUNCIAS.length} denúncias (2 itens para decidir)`);

    // As datas: cada conversa no seu dia, as respostas logo depois dela, as reações e as perguntas no mesmo ritmo.
    const linhas = [];
    for (const p of POSTS) {
      linhas.push(`update comunidade_post set criado_em = now() - interval '${p.h} hours', ultima_atividade_em = now() - interval '${p.h} hours' where id = ${ids[p.k]};`);
    }
    RESPOSTAS.forEach((r, i) => {
      const post = POSTS.find((p) => p.k === r.em);
      const depois = Math.max(post.h - 1 - (i % 4) * 2, 1);
      linhas.push(`update comunidade_resposta set criado_em = now() - interval '${depois} hours' where id = ${ids[r.k]};`);
    });
    linhas.push(`update comunidade_post p set ultima_atividade_em = greatest(p.criado_em, (select max(r.criado_em) from comunidade_resposta r where r.post_id = p.id))
      where p.id in (${POSTS.map((p) => ids[p.k]).join(', ')});`);
    linhas.push(`update comunidade_reacao x set criado_em = coalesce(
        (select p.criado_em + interval '2 hours' from comunidade_post p where x.alvo = 'POST' and p.id = x.alvo_id),
        (select r.criado_em + interval '1 hour' from comunidade_resposta r where x.alvo = 'RESPOSTA' and r.id = x.alvo_id), x.criado_em)
      where x.conta_id > ${antes.ultimaConta};`);
    linhas.push(`update comunidade_reacao set criado_em = least(criado_em, now()) where conta_id > ${antes.ultimaConta};`);
    for (const p of perguntas) linhas.push(`update comunidade_pergunta set criado_em = now() - interval '${p.h} hours' where id = ${Number(p.id)};`);
    linhas.push(`update comunidade_membro set aceitou_regras_em = now() - interval '6 days' where conta_id > ${antes.ultimaConta};`);
    sql(linhas.join('\n'));
    console.log('datas espalhadas pelos últimos 5 dias');
  } finally {
    await sairDeTodas(s);
  }

  writeFileSync(
    ACESSO,
    [
      'Contas de teste da Comunidade no ambiente LOCAL (http://localhost:4200/portal-lider). Não use em produção.',
      '',
      `Líder da Construtora Horizonte & Filhos: ${LIDERES.juliana.email}  senha: ${senhas[LIDERES.juliana.email]}`,
      `Líder da Comunidade aberta (sem empresa): ${LIDERES.camila.email}  senha: ${senhas[LIDERES.camila.email]}`,
      '',
      'A sua conta é da equipe do painel: na Comunidade ela só lê (e escolhe a comunidade), responde a fila do mentor e',
      'decide as denúncias em /administrador/comunidade. Como gestor da Construtora Horizonte, vê os números no Portal do Gestor.',
      'Para apagar tudo: node scripts/dados-de-teste/comunidade-local.mjs apagar',
      '',
    ].join('\n'),
  );
  console.log('acesso das contas de teste guardado em scripts/dados-de-teste/acesso-comunidade-local.txt');
}

async function ritual() {
  const rituais = sql(`select comunidade || '=' || id from comunidade_post where tipo = 'RITUAL' and fixado and apagado_em is null`)
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('='));
  const idDe = Object.fromEntries(rituais);
  if (!idDe['empresa-5']) throw new Error('A Construtora Horizonte ainda não tem a Pergunta de segunda: reinicie o backend e rode de novo.');
  const s = await sessoes();
  try {
    for (const r of RITUAL) {
      const onde = LIDERES[r.de].email === LIDERES.camila.email ? idDe['aberta'] : idDe['empresa-5'];
      if (onde) await s[r.de].chamar('POST', `/comunidade/posts/${onde}/respostas`, { texto: r.t, naResposta: null });
    }
    for (const q of APOIO_NO_RITUAL) {
      const onde = ['camila', 'fernanda', 'mariana', 'rafael'].includes(q) ? idDe['aberta'] : idDe['empresa-5'];
      if (onde) await s[q].chamar('PUT', '/comunidade/reacoes', { alvo: 'post', id: onde, ligado: true });
    }
    console.log('respostas e Apoio na Pergunta de segunda');
  } finally {
    await sairDeTodas(s);
  }
}

function apagar() {
  if (!existsSync(ESTADO)) throw new Error('Nada a apagar: o "criar" não rodou (ou já foi apagado).');
  const antes = JSON.parse(readFileSync(ESTADO, 'utf8'));
  const emails = Object.values(LIDERES).map((l) => `'${l.email}'`).join(', ');
  const contas = sql(`with a as (delete from portal_conta where lower(email) in (${emails}) and id > ${antes.ultimaConta} returning 1) select count(*) from a`);
  const rituais = sql(`with a as (delete from comunidade_post where autor_id is null and id > ${antes.ultimoPost} returning 1) select count(*) from a`);
  const mentor = sql(`with a as (delete from comunidade_resposta_do_mentor where id > ${antes.ultimaRespostaDoMentor} returning 1) select count(*) from a`);
  for (const f of [ACESSO, SENHAS, ESTADO]) if (existsSync(f)) unlinkSync(f);
  console.log(`contas apagadas: ${contas}; Perguntas de segunda: ${rituais}; respostas do mentor: ${mentor}; arquivos de acesso apagados`);
}

const modo = process.argv[2];
if (modo === 'criar') await criar();
else if (modo === 'ritual') await ritual();
else if (modo === 'apagar') apagar();
else console.log('Use: criar | ritual | apagar');
