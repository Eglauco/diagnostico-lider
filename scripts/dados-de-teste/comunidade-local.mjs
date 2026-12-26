// Dados de teste da Comunidade, só no banco e no backend LOCAIS (localhost), para testar de ponta a ponta no navegador.
//
//   node scripts/dados-de-teste/comunidade-local.mjs criar    -> contas dos líderes fictícios (Construtora Horizonte e
//        Comunidade aberta), combinados aceitos, perfis, conversas, respostas em 2 níveis, Ajudou, conteúdos seguidos,
//        perguntas ao mentor esperando resposta e denúncias para decidir. As datas ficam espalhadas pelos últimos dias.
//   (reinicie o backend: ele publica a Pergunta de segunda nas comunidades que já têm líderes)
//   node scripts/dados-de-teste/comunidade-local.mjs ritual   -> respostas e Apoio na Pergunta de segunda.
//   node scripts/dados-de-teste/comunidade-local.mjs mais     -> a comunidade cheia para apresentar: mais 14 líderes,
//        três semanas de conversas, Perguntas de segunda anteriores e respostas dos mentores fictícios (veja mais()).
//   node scripts/dados-de-teste/comunidade-local.mjs mentores -> os mentores fictícios com acesso, publicando e
//        respondendo na comunidade, e assinando as respostas das aulas (veja mentores()). Precisa do "mais".
//   node scripts/dados-de-teste/comunidade-local.mjs assinar-respostas -> só a parte das aulas, onde o "mentores" já rodou.
//   node scripts/dados-de-teste/comunidade-local.mjs apagar-mentores -> desfaz só o "mentores".
//   node scripts/dados-de-teste/comunidade-local.mjs apagar-mais -> desfaz só o "mais".
//   node scripts/dados-de-teste/comunidade-local.mjs apagar   -> apaga as contas (e tudo que pende delas), as Perguntas
//        de segunda e as respostas do mentor criadas depois do criar, e o arquivo de acesso (e o "mais", se rodou).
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

// ---------------------------------------------------------------------------------------------------------------------
// "mais": a comunidade cheia para apresentar. Mais líderes fictícios (cada um com a cópia de um diagnóstico concluído de
// um líder do "criar", na Construtora Horizonte ou sem empresa), três semanas de conversas, as Perguntas de segunda das
// duas semanas anteriores e perguntas aos mentores, algumas já respondidas. As respostas são só dos mentores fictícios
// (nunca do Alê Prates, que é real) e entram direto no banco, sem e-mail. Os líderes do "criar" e o próprio e-mail ficam
// de fora das reações automáticas da Juliana e da Camila, para você marcar na apresentação.
const MAIS = join(PASTA, 'comunidade-local-mais.json');

// modelo: de quem copiar o diagnóstico concluído. cargo/tempo: na Construtora Horizonte (cargos da empresa 5).
const NOVOS = {
  claudia: { email: 'claudia.freitas@exemplo.com', nome: 'Cláudia Freitas', modelo: 'patricia', cargo: 7, tempo: 'DE_3_A_5', dias: 24 },
  thiago: { email: 'thiago.ramos@exemplo.com', nome: 'Thiago Ramos', modelo: 'lucas', cargo: 6, tempo: 'MENOS_DE_1', dias: 24 },
  aline: { email: 'aline.barbosa@exemplo.com', nome: 'Aline Barbosa', modelo: 'patricia', cargo: 7, tempo: 'DE_3_A_5', dias: 23 },
  eduardo: { email: 'eduardo.pires@exemplo.com', nome: 'Eduardo Pires', modelo: 'marcos', cargo: 8, tempo: 'MAIS_DE_5', dias: 23 },
  renata: { email: 'renata.alves@exemplo.com', nome: 'Renata Alves', modelo: 'juliana', cargo: 7, tempo: 'DE_1_A_2', dias: 22 },
  gustavo: { email: 'gustavo.silva@exemplo.com', nome: 'Gustavo Silva', modelo: 'roberto', cargo: 6, tempo: 'MENOS_DE_1', dias: 22 },
  simone: { email: 'simone.araujo@exemplo.com', nome: 'Simone Araújo', modelo: 'patricia', cargo: 8, tempo: 'MAIS_DE_5', dias: 21 },
  vinicius: { email: 'vinicius.teixeira@exemplo.com', nome: 'Vinícius Teixeira', modelo: 'marcos', cargo: 6, tempo: 'DE_3_A_5', dias: 21 },
  bruna: { email: 'bruna.carvalho@exemplo.com', nome: 'Bruna Carvalho', modelo: 'juliana', cargo: 7, tempo: 'DE_1_A_2', dias: 21 },
  sergio: { email: 'sergio.mendes@exemplo.com', nome: 'Sérgio Mendes', modelo: 'roberto', cargo: 6, tempo: 'MAIS_DE_5', dias: 22 },
  // Comunidade aberta (sem empresa): a cópia vem de um líder sem empresa.
  leonardo: { email: 'leonardo.prado@exemplo.com', nome: 'Leonardo Prado', modelo: 'rafael', papel: 'Gerente comercial', dias: 24 },
  tatiane: { email: 'tatiane.souza@exemplo.com', nome: 'Tatiane Souza', modelo: 'fernanda', papel: 'Coordenadora de enfermagem', dias: 23 },
  henrique: { email: 'henrique.lopes@exemplo.com', nome: 'Henrique Lopes', modelo: 'mariana', papel: 'Líder técnico', dias: 22 },
  vanessa: { email: 'vanessa.pinto@exemplo.com', nome: 'Vanessa Pinto', modelo: 'camila', papel: 'Supervisora de loja', dias: 21 },
};
const DA_EMPRESA = ['juliana', 'marcos', 'lucas', 'patricia', 'roberto', 'claudia', 'thiago', 'aline', 'eduardo', 'renata', 'gustavo', 'simone', 'vinicius', 'bruna', 'sergio'];
const DA_ABERTA = ['camila', 'fernanda', 'mariana', 'rafael', 'leonardo', 'tatiane', 'henrique', 'vanessa'];
const VOCE = ['juliana', 'camila'];

const PERFIS_NOVOS = {
  claudia: { linha: 'Coordenadora de obra · 3 obras residenciais', sobre: 'Coordeno três obras residenciais e gosto de formar encarregados que pensam como donos da obra.', temas: ['Formar sucessores', 'Planejamento de obra'], trajetoria: [{ cargo: 'Coordenadora de obra', inicio: 2022, fim: null, detalhe: 'Construtora Horizonte' }, { cargo: 'Engenheira de campo', inicio: 2018, fim: 2022, detalhe: null }], momento: 'lideres' },
  thiago: { linha: 'Supervisor de obra · lidera 22 pessoas no canteiro de Jundiaí', sobre: 'Fui encarregado por cinco anos e virei supervisor há pouco. Aprendendo a liderar quem era meu colega.', temas: ['Primeira liderança', 'Equipe de campo'], momento: 'primeira' },
  aline: { linha: 'Coordenadora de planejamento de obras', sobre: 'Cronograma bom é o que a equipe entende e atualiza. Gosto de quadro na parede e de reunião curta.', temas: ['Planejamento de obra', 'Reuniões'], trajetoria: [{ cargo: 'Coordenadora de planejamento', inicio: 2021, fim: null, detalhe: 'Construtora Horizonte' }], momento: 'lideres' },
  eduardo: { linha: 'Gerente de obra · 2 torres em Sorocaba', sobre: 'Gerente de obra há 8 anos. Acredito em decisão explicada e em prazo combinado com o time.', temas: ['Decisões', 'Conversas difíceis', 'Reuniões'], trajetoria: [{ cargo: 'Gerente de obra', inicio: 2018, fim: null, detalhe: 'Construtora Horizonte' }, { cargo: 'Engenheiro de produção', inicio: 2012, fim: 2018, detalhe: null }], momento: 'gerencia' },
  renata: { linha: 'Coordenadora de qualidade', sobre: 'Qualidade não é fiscalizar: é o time parar a frente quando algo não está certo.', temas: ['Feedback', 'Qualidade'], momento: 'lideres' },
  gustavo: { linha: 'Supervisor de acabamento', sobre: 'Era o melhor no acabamento fino. Agora o desafio é ensinar e soltar.', temas: ['Primeira liderança', 'Delegação'], momento: 'primeira' },
  simone: { linha: 'Gerente administrativa das obras', temas: ['Agenda', 'Equipe administrativa'], momento: 'gerencia' },
  vinicius: { linha: 'Supervisor de instalações elétricas e hidráulicas', sobre: 'Cuido das instalações de duas obras ao mesmo tempo. Liderar quem eu não vejo todo dia é o meu tema.', temas: ['Liderança a distância', 'Decisões'], momento: 'lideres' },
  bruna: { linha: 'Coordenadora de pessoas das obras', sobre: 'RH no canteiro: integração, clima e desenvolvimento dos encarregados.', temas: ['Clima da equipe', 'Reconhecimento'], momento: 'lideres' },
  sergio: { linha: 'Mestre de obras há 20 anos', sobre: 'Vinte anos de obra. Agora quero ajudar os mais novos a chegar onde eu cheguei, mais rápido.', temas: ['Equipe de campo', 'Formar sucessores'], momento: 'transicao' },
  leonardo: { linha: 'Gerente comercial numa distribuidora de alimentos', temas: ['Metas', 'Decisões'], momento: 'gerencia' },
  tatiane: { linha: 'Coordenadora de enfermagem · hospital de 120 leitos', sobre: 'Coordeno 40 profissionais em três turnos. O plantão da noite é o meu maior desafio.', temas: ['Conversas difíceis', 'Equipes por turno'], momento: 'lideres' },
  henrique: { linha: 'Líder técnico numa empresa de software', sobre: 'Primeira vez liderando. Time de 6 pessoas, metade júnior.', temas: ['Primeira liderança', 'Liderança e IA'], momento: 'primeira' },
  vanessa: { linha: 'Supervisora de loja no varejo', temas: ['Primeira liderança', 'Confiança'], momento: 'primeira' },
};

// Conversas novas: h = há quantas horas; c = conteúdo citado (só de mentores fictícios).
const POSTS_NOVOS = [
  { k: 'n1', de: 'eduardo', h: 470, c: 'reunioes-que-resolvem', t: 'Cortei pela metade a reunião de obra de segunda. Agora cada frente fala só três coisas: o que fechou, o que vai fechar e o que está travado. Em duas semanas, ninguém pediu a reunião antiga de volta.' },
  { k: 'n2', de: 'thiago', h: 452, c: 'do-tecnico-ao-gestor', t: 'Faz um mês que virei supervisor e ainda pego a ferramenta quando vejo alguém fazendo devagar. Sei que não devia. Como vocês seguraram essa vontade?' },
  { k: 'n3', de: 'aline', h: 430, t: 'Montei um painel simples do cronograma na parede do contêiner, com post-it por frente de serviço. Os encarregados começaram a atualizar sozinhos. Querem que eu compartilhe o modelo?' },
  { k: 'n4', de: 'bruna', h: 410, c: 'equipes-que-confiam', t: 'Rodamos uma pesquisa rápida de clima nas três obras. O que mais apareceu não foi salário: foi "ninguém me explica por que a prioridade mudou". Alguém já atacou isso de um jeito que funcionou?' },
  { k: 'n5', de: 'sergio', h: 390, t: 'Vinte anos de obra e é a primeira vez que alguém me pergunta como eu quero crescer. Fiquei sem resposta na hora. Alguém mais aqui demorou para pensar na própria carreira?' },
  { k: 'n6', de: 'renata', h: 360, c: 'feedback-que-move', t: 'Mudei o jeito de apontar falha de qualidade: em vez de mandar foto no grupo, vou até a frente e pergunto o que aconteceu antes de falar do problema. As correções ficaram mais rápidas e menos gente se esconde de mim.' },
  { k: 'n22', de: 'juliana', h: 345, c: 'equipes-que-confiam', t: 'Combinei com a equipe que toda sexta, às 16h, a gente fala do que deu errado na semana sem procurar culpado. Na primeira, silêncio. Na terceira, foi a melhor conversa que já tivemos.' },
  { k: 'n7', de: 'vinicius', h: 330, c: 'decisoes-sob-pressao', t: 'Faltou material elétrico no dia da vistoria. Tive 20 minutos para decidir entre adiar ou fazer por partes. Escolhi por partes e expliquei para o cliente por quê. Deu certo, mas fiquei pensando: vocês decidem sozinhos nessas horas ou ligam para alguém?' },
  { k: 'n8', de: 'simone', h: 300, c: 'agenda-de-lider', t: 'Testei a regra de nenhuma reunião antes das 10h por duas semanas. Ganhei a manhã para resolver as pendências das obras e as reuniões ficaram mais objetivas. A equipe do escritório quer manter.' },
  { k: 'n9', de: 'gustavo', h: 270, t: 'Hoje um pedreiro da minha equipe resolveu um problema de prumo que eu teria resolvido do meu jeito. Ficou melhor. Fiquei feliz e um pouco assustado.' },
  { k: 'n10', de: 'claudia', h: 240, c: 'lider-que-forma-lideres', t: 'Comecei a levar uma encarregada comigo nas reuniões com o cliente. Ela só ouvia nas primeiras. Ontem ela conduziu a parte dela sozinha. Formar sucessor dá trabalho, mas é muito bom de ver.' },
  { k: 'n11', de: 'eduardo', h: 215, c: 'conversas-dificeis', t: 'Preciso avisar a equipe que a obra vai atrasar e que as folgas de fim de ano vão ser menores. Como vocês dão uma notícia ruim para o time sem perder a confiança?' },
  { k: 'n12', de: 'thiago', h: 190, t: 'Primeira conversa individual com cada um da equipe feita. Foram 22 conversas em uma semana. Descobri que dois deles querem fazer curso técnico e eu nem sabia.' },
  { k: 'n23', de: 'patricia', h: 180, t: 'Fechamos o contrato de concreto do ano que vem 8% abaixo do orçamento. A negociação foi conduzida pela analista que eu venho preparando. Eu só assisti.' },
  { k: 'n13', de: 'aline', h: 165, c: 'primeiros-90-dias', t: 'Para quem está chegando agora na liderança: o que mais me ajudou nos primeiros meses foi combinar com o meu gestor, por escrito, o que ele esperava de mim em 90 dias. Evitou muita frustração dos dois lados.' },
  { k: 'n14', de: 'bruna', h: 140, t: 'Alguém aqui já fez reconhecimento público na obra sem parecer favoritismo? Quero começar e tenho medo de dar errado.' },
  { k: 'n15', de: 'vinicius', h: 118, c: 'liderar-a-distancia', t: 'Tenho equipe em duas obras ao mesmo tempo e só consigo estar em uma por dia. Como vocês acompanham quem está longe sem ficar ligando de hora em hora?' },
  { k: 'n16', de: 'renata', h: 96, t: 'Pequena vitória: o retrabalho da torre B caiu pela metade no mês. Mérito do time, que passou a parar a frente quando algo não está certo em vez de esperar a inspeção.' },
  { k: 'n17', de: 'sergio', h: 72, c: 'gestao-para-cima', t: 'Fui conversar com o diretor sobre a escala de domingo levando os números de horas extras dos últimos três meses. Pela primeira vez saí da sala com uma decisão em vez de um "vamos ver".' },
  { k: 'n18', de: 'simone', h: 50, t: 'Quais livros ou podcasts de liderança vocês ouvem no trajeto até a obra? Quero montar uma lista para o time administrativo.' },
  { k: 'n24', de: 'lucas', h: 40, t: 'Zero acidentes com afastamento no ano. Agradeci a equipe no café da manhã e prometi que a meta do ano que vem é a mesma. Obrigado a quem respondeu as minhas dúvidas aqui no começo.' },
  { k: 'n19', de: 'claudia', h: 30, c: 'cultura-de-alta-performance', t: 'Estamos fechando o ano com duas entregas antes do prazo. Quero comemorar com o time sem parecer que o próximo ano vai ser "mais do mesmo, só que mais rápido". Ideias?' },
  { k: 'n25', de: 'marcos', h: 20, c: 'agenda-de-lider', t: 'Bloqueei a sexta à tarde para conversar com os encarregados sobre o desenvolvimento deles, como a Patrícia sugeriu aqui. Funciona: três semanas seguidas sem cancelar.' },
  { k: 'n20', de: 'gustavo', h: 14, t: 'A primeira avaliação de desempenho que eu conduzo é na semana que vem. Alguma dica para quem nunca fez?' },
  { k: 'n21', de: 'thiago', h: 5, c: 'feedback-que-move', t: 'Usei o roteiro de situação, comportamento e impacto para elogiar, não só para corrigir. O encarregado ficou sem saber o que dizer e depois me agradeceu na frente de todo mundo.' },
  // Comunidade aberta.
  { k: 'b1', de: 'leonardo', h: 440, c: 'decisoes-sob-pressao', t: 'Tive que escolher entre bater a meta do mês e segurar um cliente grande que pedia prazo. Fiquei com o cliente. A meta veio no mês seguinte. Alguém já passou por isso?' },
  { k: 'b2', de: 'tatiane', h: 380, t: 'Liderar plantão noturno é outro mundo: a equipe trabalha quando ninguém da diretoria vê. Como vocês fazem o time da noite se sentir parte da equipe?' },
  { k: 'b3', de: 'henrique', h: 300, c: 'lideranca-na-era-da-ia', t: 'Meu time começou a usar IA para revisar código. A produtividade subiu, mas os juniores estão aprendendo menos. Estou pensando em criar uma regra. Vocês já mexeram nisso?' },
  { k: 'b4', de: 'vanessa', h: 220, c: 'primeiros-90-dias', t: 'Assumi uma loja que tinha passado por três gerentes em um ano. A equipe não confia em promessa. Estou começando pelas coisas pequenas: escala publicada com antecedência e pausa respeitada.' },
  { k: 'b5', de: 'camila', h: 150, t: 'Atualizando: consegui separar 2 horas por semana para estudar, como vocês sugeriram. Terminei o primeiro conteúdo inteiro.' },
  { k: 'b6', de: 'tatiane', h: 100, c: 'conversas-dificeis', t: 'Tive a conversa difícil que estava adiando havia dois meses. Preparei em dez minutos, como na aula, e foi muito menos pior do que eu imaginava.' },
  { k: 'b7', de: 'leonardo', h: 60, t: 'Como vocês fazem para o time comercial não ver o vendedor que mais bate meta como o "protegido" do gerente?' },
  { k: 'b8', de: 'henrique', h: 26, t: 'Alguém tem um modelo de conversa de carreira para quem quer ser especialista e não gestor? Tenho dois assim no time.' },
  { k: 'b9', de: 'vanessa', h: 9, c: 'reunioes-que-resolvem', t: 'Troquei a reunião de abertura da loja por 5 minutos em pé com uma meta do dia. A equipe chega no horário agora.' },
];

// As conversas do "criar" que ganham respostas novas (achadas pelo começo do texto).
const POSTS_DO_CRIAR = {
  p4: 'Primeira semana como supervisor',
  p6: 'Alguém tem um jeito simples de acompanhar',
  p7: 'Semana pesada no canteiro',
  p11: 'Meus primeiros 90 dias',
};

const RESPOSTAS_NOVAS = [
  ['n1', 'thiago', 'Vou copiar. A nossa de segunda passa de uma hora.', 'm1'],
  ['n1', 'patricia', 'Três perguntas fixas é ótimo. Em suprimentos a gente faz parecido.'],
  ['n1', 'eduardo', 'Manda ver, Thiago. O segredo é cortar quem começa a falar da frente dos outros.', null, 'm1'],
  ['n2', 'roberto', 'Eu demorei um ano. O que ajudou foi um combinado comigo mesmo: só pego a ferramenta para ensinar, nunca para fazer no lugar.', 'm2'],
  ['n2', 'sergio', 'Normal. Eu ainda pego às vezes, depois de 20 anos.'],
  ['n2', 'thiago', 'Só para ensinar. Vou anotar essa.', null, 'm2'],
  ['n2', 'lucas', 'Estou nessa também. Vamos nos cobrando por aqui.'],
  ['n3', 'eduardo', 'Compartilha sim. Aqui é planilha e ninguém abre.', 'm3'],
  ['n3', 'aline', 'Coloquei a foto e o passo a passo na pasta de planejamento. Te mando o caminho.', null, 'm3'],
  ['n3', 'claudia', 'Post-it por frente é genial porque dá para ver de longe.'],
  ['n4', 'simone', 'Aqui apareceu a mesma coisa. Começamos a explicar o porquê no mural da obra, junto com a mudança.', 'm4'],
  ['n4', 'renata', 'Mudança de prioridade sem explicação parece descaso, mesmo quando não é.'],
  ['n4', 'bruna', 'Mural com o porquê: vou levar para as três obras.', null, 'm4'],
  ['n5', 'patricia', 'Demorei também. Escrever o que eu gosto de fazer e o que me cansa ajudou a começar.'],
  ['n5', 'marcos', 'Sérgio, a sua experiência vale muito para quem está chegando. Já pensou em formar mestres de obras?', 'm5'],
  ['n5', 'sergio', 'Nunca tinha pensado nisso como carreira. Vou pensar com carinho.', null, 'm5'],
  ['n6', 'lucas', 'Ir até a frente muda tudo. No grupo vira exposição.'],
  ['n6', 'vinicius', 'Vou testar com as instalações.'],
  ['n6', 'gustavo', 'Perguntar antes de apontar: anotado.'],
  ['n22', 'lucas', 'A terceira semana é quando a confiança aparece. Bom saber.'],
  ['n22', 'marcos', 'Vou levar para o canteiro de Campinas.'],
  ['n22', 'bruna', 'Posso usar como exemplo na integração dos encarregados novos?'],
  ['n7', 'eduardo', 'Decidiu bem. Por partes dá para desfazer; adiar a vistoria, não.'],
  ['n7', 'aline', 'Eu ligo quando a decisão mexe no prazo do cliente. Quando não mexe, decido e aviso.', 'm7'],
  ['n7', 'vinicius', 'Bom critério. Mexeu no cliente, liga.', null, 'm7'],
  ['n8', 'patricia', 'Quero tentar isso em suprimentos.'],
  ['n8', 'bruna', 'No RH das obras não dá todo dia, mas duas manhãs por semana já ajudariam.'],
  ['n9', 'roberto', 'Esse é o melhor susto que um líder pode ter.'],
  ['n9', 'claudia', 'Sinal de que você está formando gente, Gustavo.'],
  ['n9', 'thiago', 'Me identifiquei demais.'],
  ['n10', 'marcos', 'É exatamente o que eu queria conseguir com os meus encarregados.', 'm10'],
  ['n10', 'claudia', 'Começa por uma reunião só. Leva junto e pede para ela anotar.', null, 'm10'],
  ['n10', 'sergio', 'Que bonito de ler, Cláudia.'],
  ['n11', 'patricia', 'Fala cedo e com os números. A equipe aguenta notícia ruim; não aguenta surpresa.'],
  ['n11', 'roberto', 'E diz o que você fez para tentar evitar. Eles precisam saber que você brigou por eles.'],
  ['n11', 'simone', 'Se der, ofereça alguma escolha: quem folga em qual dia, por exemplo.', 'm11'],
  ['n11', 'eduardo', 'Boa. Vou montar a escala com eles.', null, 'm11'],
  ['n12', 'bruna', 'Os do curso técnico: temos programa de ajuda de custo. Me chama que eu explico.', 'm12'],
  ['n12', 'thiago', 'Vou te chamar amanhã!', null, 'm12'],
  ['n12', 'aline', '22 conversas em uma semana é muita coisa. Parabéns.'],
  ['n23', 'simone', '8% no concreto é muito!'],
  ['n23', 'sergio', 'Formar alguém e ver a pessoa brilhar. Parabéns, Patrícia.'],
  ['n13', 'thiago', 'Ainda dá tempo de fazer isso no meu segundo mês?', 'm13'],
  ['n13', 'aline', 'Dá sim. Antes tarde do que nunca.', null, 'm13'],
  ['n13', 'lucas', 'Fiz depois de ler isso. Meu gestor gostou.'],
  ['n14', 'renata', 'Fale do comportamento e do resultado, não da pessoa. Assim ninguém acha que é preferência.'],
  ['n14', 'sergio', 'Elogio no café da manhã, na frente de todo mundo, com o motivo. Funciona há anos.'],
  ['n14', 'claudia', 'E reconheça também quem não costuma aparecer.'],
  ['n15', 'eduardo', 'Um horário fixo de ligação por dia, sempre o mesmo. O resto é por mensagem.', 'm15'],
  ['n15', 'vinicius', 'Horário fixo evita aquela sensação de que eu estou vigiando.', null, 'm15'],
  ['n15', 'simone', 'Foto do serviço no fim do dia no grupo da frente ajuda muito.'],
  ['n16', 'eduardo', 'Vou contar isso na reunião de segunda.'],
  ['n16', 'marcos', 'Grande resultado.'],
  ['n17', 'patricia', 'Números na mão, sempre.'],
  ['n17', 'roberto', 'Aprendi isso aqui também. Muda a conversa.'],
  ['n18', 'aline', 'Leio pouco, mas ouço os conteúdos daqui no carro.'],
  ['n18', 'claudia', 'Gosto de ouvir entrevistas com líderes de outras áreas. Ajuda a ver a obra de fora.'],
  ['n18', 'marcos', 'Faz a lista e compartilha aqui depois.'],
  ['n24', 'roberto', 'Parabéns, Lucas. Esse é o resultado que importa.'],
  ['n24', 'thiago', 'Referência para quem está começando.'],
  ['n24', 'patricia', 'Merecido.'],
  ['n19', 'bruna', 'Pergunte ao time o que eles querem mudar no ano que vem. Comemora e ouve no mesmo dia.', 'm19'],
  ['n19', 'simone', 'O almoço na obra com as famílias foi o que mais marcou aqui no ano passado.'],
  ['n19', 'claudia', 'Comemorar e ouvir no mesmo dia. Gostei.', null, 'm19'],
  ['n25', 'patricia', 'Que bom que funcionou, Marcos!'],
  ['n25', 'claudia', 'Três semanas seguidas é o mais difícil. Agora vira hábito.'],
  ['n20', 'patricia', 'Peça para a pessoa se avaliar antes. A conversa começa muito melhor.'],
  ['n20', 'lucas', 'Leve exemplos concretos, com data. Fica justo.'],
  ['n20', 'renata', 'E termine com um combinado para os próximos meses.'],
  ['n21', 'gustavo', 'Vou fazer isso amanhã.'],
  ['n21', 'sergio', 'Elogio com motivo vale o dobro.'],
  // Nas conversas do "criar".
  ['p4', 'thiago', 'Estou vivendo isso agora. Ler as respostas aqui ajudou muito.'],
  ['p6', 'aline', 'O painel de post-it que eu comentei serve para isso também.'],
  ['p7', 'renata', 'Caminhada de 10 minutos depois do almoço. Parece bobo, mas muda o meu humor.'],
  ['p11', 'claudia', 'Teria pedido mais ajuda. Achei que precisava saber tudo.'],
  ['p11', 'sergio', 'Teria conhecido cada um da equipe pelo nome antes de mudar qualquer coisa.'],
  // Comunidade aberta.
  ['b1', 'rafael', 'Já. Cliente grande perdido custa mais do que um mês de meta.'],
  ['b1', 'mariana', 'Eu teria feito o mesmo. E deixaria escrito o porquê.'],
  ['b2', 'fernanda', 'Com time remoto eu faço a reunião semanal em horários alternados. Talvez dê para fazer algo parecido com o plantão.', 'm22'],
  ['b2', 'tatiane', 'Horário alternado é uma boa ideia. Vou testar uma vez por mês.', null, 'm22'],
  ['b2', 'vanessa', 'Um recado gravado para a equipe da noite, toda semana?'],
  ['b3', 'mariana', 'Uma regra boa: o júnior explica o que a IA fez antes de aprovar.', 'm23'],
  ['b3', 'henrique', 'Gostei. Vira aprendizado e revisão ao mesmo tempo.', null, 'm23'],
  ['b3', 'rafael', 'Meça o que eles aprendem, não só o que entregam.'],
  ['b4', 'leonardo', 'Escala com antecedência é respeito. Começou bem.'],
  ['b4', 'tatiane', 'Coisas pequenas cumpridas valem mais do que promessa grande.'],
  ['b5', 'fernanda', 'Parabéns, Camila!'],
  ['b5', 'mariana', 'Que bom! Qual foi?'],
  ['b6', 'rafael', 'Parabéns por não adiar mais.'],
  ['b6', 'henrique', 'Preciso fazer o mesmo.'],
  ['b7', 'rafael', 'Critério claro e público para distribuir os clientes.'],
  ['b7', 'vanessa', 'Reconheça o esforço de quem está crescendo, não só de quem já bate meta.'],
  ['b8', 'fernanda', 'Aqui a gente desenhou uma trilha de especialista com o mesmo peso da de gestão.', 'm24'],
  ['b8', 'henrique', 'Tem algum material disso? Seria ótimo.', null, 'm24'],
  ['b9', 'leonardo', 'Meta do dia em 5 minutos é ótimo para o comercial também.'],
  ['b9', 'tatiane', 'Vou usar na passagem de plantão.'],
];

// Perguntas de segunda: as duas semanas anteriores (novas) e a desta semana (que já existe).
const RITUAIS_NOVOS = [
  {
    semana: '2026-11-30',
    empresa: [['patricia', 'A reunião de segunda começar no horário. Vou começar sem esperar ninguém.'], ['roberto', 'Limpeza da frente no fim do dia. Vou retomar com o checklist.'], ['eduardo', 'Avisar com antecedência quando vai faltar material.'], ['sergio', 'O café da manhã com os encarregados. Voltou esta semana.']],
    aberta: [['fernanda', 'Câmera ligada nas reuniões curtas.'], ['leonardo', 'Responder o cliente no mesmo dia.']],
    apoio: ['marcos', 'aline', 'thiago', 'mariana'],
  },
  {
    semana: '2026-12-07',
    empresa: [['thiago', 'As conversas individuais. Já marquei todas na agenda.'], ['aline', 'A revisão do cronograma com os encarregados na quarta.'], ['simone', 'As manhãs sem reunião.'], ['vinicius', 'A vistoria da torre A.'], ['marcos', 'A sexta à tarde com os encarregados.']],
    aberta: [['tatiane', 'A passagem de plantão completa, mesmo com a UTI cheia.'], ['henrique', 'O tempo de mentoria com os juniores.'], ['vanessa', 'A escala da próxima semana publicada até quinta.']],
    apoio: ['patricia', 'claudia', 'bruna', 'gustavo', 'rafael', 'leonardo'],
  },
];
const RITUAL_DESTA_SEMANA = {
  empresa: [['claudia', 'A encarregada que vai comigo nas reuniões com o cliente.'], ['aline', 'Um técnico de planejamento que já monta o cronograma da semana sozinho.'], ['sergio', 'Dois encarregados. Um deles vai ser mestre de obras antes de mim, se depender de mim.'], ['bruna', 'Uma analista que já conduz a integração dos funcionários novos.'], ['eduardo', 'O engenheiro de campo da torre 2.']],
  aberta: [['leonardo', 'O vendedor mais antigo. Ele já treina os novos.'], ['tatiane', 'Uma enfermeira do plantão noturno.']],
  apoio: ['thiago', 'gustavo', 'simone', 'vinicius', 'renata', 'henrique', 'vanessa'],
};

// Perguntas novas aos mentores. resposta: o texto do mentor do conteúdo (só mentores fictícios); sem resposta, fica na
// fila do painel. As do "criar" respondidas aqui: a da Juliana, a do Lucas e a da Patrícia (as outras ficam na fila).
const PERGUNTAS_NOVAS = [
  { k: 't1', de: 'thiago', c: 'conversas-dificeis', aula: 'a28', v: 300, h: 200, rh: 180, tambem: ['gustavo', 'roberto'], t: 'Dois encarregados não se falam desde uma discussão na concretagem. Chamo os dois juntos ou um de cada vez primeiro?', resposta: 'Um de cada vez primeiro. Na conversa individual, ouça a versão de cada um sem julgar e pergunte o que ele precisa do outro para trabalhar bem. Só depois junte os dois, com uma regra clara: falar do trabalho, não da pessoa. Você conduz, mas quem combina como vai ser daqui para a frente são eles.' },
  { k: 't2', de: 'aline', c: 'reunioes-que-resolvem', aula: 'a88', v: 410, h: 150, rh: 120, tambem: ['simone', 'eduardo'], t: 'Como escrever a pauta numa frase quando a reunião tem cinco assuntos?', resposta: 'Se tem cinco assuntos, talvez sejam duas reuniões, ou três assuntos que cabem numa mensagem. Escreva a pauta como a decisão que vocês precisam tomar: "Decidir a ordem das frentes de janeiro". O que não vira decisão vai para o fim, com tempo marcado, ou sai da pauta.' },
  { k: 't3', de: 'eduardo', c: 'decisoes-sob-pressao', aula: 'a67', v: 820, h: 90, rh: 70, tambem: ['claudia'], t: 'Como explicar para o time que uma decisão não tem volta sem parecer autoritário?', resposta: 'Diga que é uma decisão sem volta e que por isso você ouviu antes de decidir. Conte quem você ouviu, o que pesou e o que ficou de fora. Autoritário é decidir sem explicar; firme é decidir, explicar e assumir o risco. E diga também o que continua aberto para o time decidir junto.' },
  { k: 't4', de: 'gustavo', c: 'do-tecnico-ao-gestor', aula: 'a74', v: 515, h: 30, tambem: ['sergio', 'vinicius', 'thiago'], t: 'Ainda faço o acabamento fino porque ninguém faz igual. Como largar sem cair a qualidade?' },
  { k: 't5', de: 'tatiane', c: 'cultura-de-alta-performance', aula: 'a98', v: 640, h: 260, rh: 230, tambem: ['vanessa'], t: 'Como corrigir um erro de procedimento sem que a equipe passe a esconder os próximos?', resposta: 'Separe o erro da pessoa e trate o erro como um problema do processo até provar o contrário. Agradeça quem avisou, mesmo quando o erro foi dele. Corrija em particular e combine o que muda no procedimento. Quando a equipe vê que avisar cedo não vira punição, os próximos erros aparecem antes de virar problema.' },
  { k: 't6', de: 'henrique', c: 'lideranca-na-era-da-ia', aula: 'a81', v: 380, h: 12, tambem: ['leonardo', 'mariana'], t: 'Como avaliar o trabalho do time quando parte dele foi feita com IA?' },
];
const RESPOSTAS_DO_CRIAR = [
  { inicio: 'Como dar feedback de correção para alguém mais velho', rh: 50, resposta: 'Comece pelo que vocês dois querem: a obra bem entregue. A experiência dele entra como aliada: "Você conhece isso melhor do que eu, então quero entender o que aconteceu aqui." Depois, o fato, sem rótulo: o que você viu, quando e qual foi o impacto. Idade e tempo de casa não mudam o roteiro; mudam o tom. Pergunte mais e afirme menos, mas não deixe de dizer o que precisa mudar.' },
  { inicio: 'Liderando ex-colegas: devo mudar de mesa', rh: 75, resposta: 'A mesa importa menos do que o que você faz nela. Se dá para ficar perto do time, fique: ajuda a ouvir e a perceber o clima. O que muda é a conversa: combine com cada um o que muda agora (cobrança, prioridades, avaliação) e o que continua igual. Mudar de mesa sem essa conversa parece fuga; ficar sem ela parece que nada mudou.' },
  { inicio: 'Qual reunião eu corto primeiro', rh: 28, resposta: 'Corte primeiro a reunião que só existe para informar: ela vira uma mensagem escrita. Depois, aquela em que você não decide nem desbloqueia nada: mande alguém do time e peça o resumo. Para cada reunião que sobrar, uma pergunta: se ela não acontecesse esta semana, o que travaria? Se a resposta for "nada", ela sai.' },
];

const SEGUE_NOVOS = [
  ['thiago', 'do-tecnico-ao-gestor'], ['thiago', 'feedback-que-move'], ['aline', 'reunioes-que-resolvem'], ['eduardo', 'decisoes-sob-pressao'],
  ['renata', 'feedback-que-move'], ['gustavo', 'do-tecnico-ao-gestor'], ['simone', 'agenda-de-lider'], ['vinicius', 'liderar-a-distancia'],
  ['bruna', 'equipes-que-confiam'], ['sergio', 'gestao-para-cima'], ['claudia', 'lider-que-forma-lideres'], ['tatiane', 'conversas-dificeis'],
  ['henrique', 'lideranca-na-era-da-ia'], ['vanessa', 'primeiros-90-dias'], ['leonardo', 'decisoes-sob-pressao'],
];

const esc = (s) => String(s).replace(/'/g, "''");
const busca = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const trecho = (s) => {
  const t = s.trim().replace(/\s+/g, ' ');
  if (t.length <= 90) return t;
  let corte = t.lastIndexOf(' ', 89);
  if (corte < 45) corte = 89;
  return t.slice(0, corte).trim() + '…';
};
/** Quem marca o "Ajudou" de cada conversa: uma parte da comunidade (sem o autor e sem as contas que você usa). */
function quemAjuda(autor, i, comunidade) {
  const outros = comunidade.filter((q) => q !== autor && !VOCE.includes(q));
  const quantos = [3, 5, 2, 4, 6, 3, 4, 1][i % 8];
  return Array.from({ length: Math.min(quantos, outros.length) }, (_, j) => outros[(i * 3 + j) % outros.length]).filter((q, j, a) => a.indexOf(q) === j);
}

async function mais() {
  if (!existsSync(ESTADO)) throw new Error('Rode "criar" antes do "mais".');
  if (existsSync(MAIS)) throw new Error('O "mais" já rodou. Rode "apagar-mais" antes de rodar de novo.');
  const emails = Object.values(NOVOS).filter((n) => !n.existente).map((n) => `'${n.email}'`).join(', ');
  if (sql(`select count(*) from portal_conta where lower(email) in (${emails})`) !== '0'
      || sql(`select count(*) from diagnostico where lower(email) in (${emails})`) !== '0') {
    throw new Error('Algum líder do "mais" já existe no banco local.');
  }
  const feito = {
    inicio: sql('select now()'),
    ultimaConta: Number(sql('select coalesce(max(id), 0) from portal_conta')),
    ultimoAviso: Number(sql('select coalesce(max(id), 0) from portal_aviso')),
    diagnosticos: [], convites: [], rituais: [], semanas: [], respostasDoMentor: [], perguntasDoCriar: [],
  };
  // Grava já no começo: se algo falhar no meio, o "apagar-mais" desfaz o que entrou.
  const guardar = () => writeFileSync(MAIS, JSON.stringify(feito));
  guardar();

  // Os diagnósticos: a cópia do concluído do modelo (respostas e dimensões), com o convite na Construtora Horizonte.
  for (const n of Object.values(NOVOS)) {
    if (n.existente) continue;
    const modelo = sql(`select id from diagnostico where lower(email) = '${LIDERES[n.modelo].email}' and status = 'CONCLUIDO' order by concluido_em desc limit 1`);
    if (!modelo) throw new Error(`Sem diagnóstico concluído de ${LIDERES[n.modelo].nome} para copiar.`);
    const whats = '550099' + String(1000000 + randomInt(8999999));
    const quando = `now() - interval '${n.dias} days'`;
    const id = sql(`insert into diagnostico (id, revisao, campanha_id, versao_id, empresa_id, nome, email, whatsapp, empresa_informada, status,
        pontuacao, faixa_id, status_email, email_enviado_em, consentimento_em, iniciado_em, concluido_em, cargo_id, cargo_outro,
        cargo_outro_nome, tempo_cargo)
      select gen_random_uuid(), 0, d.campanha_id, d.versao_id, d.empresa_id, '${esc(n.nome)}', '${n.email}',
        case when d.empresa_id is null then '${whats}' end, d.empresa_informada,
        'CONCLUIDO', d.pontuacao, d.faixa_id, d.status_email, case when d.email_enviado_em is null then null else ${quando} + interval '1 minute' end,
        ${quando} - interval '14 minutes', ${quando} - interval '12 minutes', ${quando},
        ${n.cargo ? n.cargo : 'd.cargo_id'}, ${n.cargo ? 'false' : 'd.cargo_outro'},
        ${n.cargo ? 'null' : `case when d.cargo_outro then '${esc(n.papel)}' else d.cargo_outro_nome end`}, ${n.tempo ? `'${n.tempo}'` : 'd.tempo_cargo'}
      from diagnostico d where d.id = '${modelo}' returning id`);
    feito.diagnosticos.push(id);
    sql(`insert into resposta (diagnostico_id, pergunta_id, opcao_id, respondida_em)
        select '${id}', pergunta_id, opcao_id, ${quando} - interval '3 minutes' from resposta where diagnostico_id = '${modelo}';
      insert into diagnostico_dimensao (diagnostico_id, dimensao_id, pontuacao)
        select '${id}', dimensao_id, pontuacao from diagnostico_dimensao where diagnostico_id = '${modelo}';`);
    if (n.cargo) {
      const token = Array.from({ length: 12 }, () => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'[randomInt(54)]).join('');
      feito.convites.push(sql(`insert into convite (campanha_id, token, nome, email, cargo_id, cargo_outro, criado_em, enviado_em, envios,
          primeiro_acesso_em, ultimo_acesso_em, acessos, diagnostico_id, origem)
        select d.campanha_id, '${token}', '${esc(n.nome)}', '${n.email}', ${n.cargo}, false, ${quando} - interval '3 days',
          ${quando} - interval '3 days', 1, ${quando} - interval '14 minutes', ${quando}, 1, d.id, 'PLANILHA'
        from diagnostico d where d.id = '${id}' returning id`));
    }
    guardar();
  }
  console.log(`${feito.diagnosticos.length} diagnósticos copiados (${feito.convites.length} na Construtora Horizonte)`);

  // As contas do portal, com senhas aleatórias que só o script usa (no mesmo arquivo das outras, fora do git).
  const senhas = JSON.parse(readFileSync(SENHAS, 'utf8'));
  for (const n of Object.values(NOVOS)) {
    const senha = senhaAleatoria();
    const sal = randomBytes(8);
    const hash = `{pbkdf2}${Buffer.concat([sal, pbkdf2Sync(senha, sal, 185_000, 32, 'sha1')]).toString('hex')}`;
    sql(`insert into portal_conta (email, nome, senha_hash, criada_em, credenciais_em, ultimo_acesso, ativa)
      values ('${n.email}', '${esc(n.nome)}', '${hash}', now() - interval '${(n.dias ?? 24) - 1} days', now() - interval '${(n.dias ?? 24) - 1} days', now() - interval '${randomInt(30, 600)} minutes', true)`);
    senhas[n.email] = senha;
  }
  writeFileSync(SENHAS, JSON.stringify(senhas));
  console.log(`${Object.keys(NOVOS).length} contas novas`);

  const todos = { ...LIDERES, ...NOVOS };
  const s = {};
  for (const [k, l] of Object.entries(todos)) s[k] = await entrar(l);
  try {
    for (const [k, p] of Object.entries(PERFIS_NOVOS)) {
      await s[k].chamar('POST', '/comunidade/regras');
      await s[k].chamar('PUT', '/comunidade/perfil', { linha: p.linha ?? '', sobre: p.sobre ?? '', temas: p.temas ?? [], trajetoria: p.trajetoria ?? [], momento: p.momento ?? null, mostrarCertificados: false });
    }
    console.log('perfis dos líderes novos');

    const ids = {};
    for (const [k, inicio] of Object.entries(POSTS_DO_CRIAR)) {
      ids[k] = sql(`select id from comunidade_post where texto like '${esc(inicio)}%' and apagado_em is null order by id limit 1`);
      if (!ids[k]) throw new Error(`Não achei a conversa do "criar": ${inicio}`);
    }
    for (const p of POSTS_NOVOS) ids[p.k] = (await s[p.de].chamar('POST', '/comunidade/posts', { texto: p.t, conteudo: p.c ?? null })).id;
    const respostas = [];
    for (const [em, de, t, chave, na] of RESPOSTAS_NOVAS) {
      const id = (await s[de].chamar('POST', `/comunidade/posts/${ids[em]}/respostas`, { texto: t, naResposta: na ? ids[na] : null })).id;
      if (chave) ids[chave] = id;
      respostas.push({ id, em });
    }
    console.log(`${POSTS_NOVOS.length} conversas novas e ${RESPOSTAS_NOVAS.length} respostas`);

    POSTS_NOVOS.forEach((p, i) => (p.ajudam = quemAjuda(p.de, i, DA_ABERTA.includes(p.de) ? DA_ABERTA : DA_EMPRESA)));
    for (const p of POSTS_NOVOS) for (const q of p.ajudam) await s[q].chamar('PUT', '/comunidade/reacoes', { alvo: 'post', id: ids[p.k], ligado: true });
    for (const [i, r] of respostas.entries()) {
      if (i % 3 !== 0) continue;
      const de = RESPOSTAS_NOVAS[i][1];
      const comunidade = DA_ABERTA.includes(de) ? DA_ABERTA : DA_EMPRESA;
      for (const q of quemAjuda(de, i + 1, comunidade).slice(0, 1 + (i % 2))) {
        await s[q].chamar('PUT', '/comunidade/reacoes', { alvo: 'resposta', id: r.id, ligado: true });
      }
    }
    for (const [q, slug] of SEGUE_NOVOS) await s[q].chamar('PUT', `/comunidade/conteudos/${slug}/seguir`, { seguindo: true });
    console.log('Ajudou e conteúdos seguidos');

    // As Perguntas de segunda das semanas anteriores: a pergunta de cada semana (pelo rodízio) e o post sem fixar.
    const perguntas = sql(`select id || '|' || texto from comunidade_pergunta_de_segunda where ativa order by ordem, id`).split('\n').map((l) => {
      const i = l.indexOf('|');
      return { id: l.slice(0, i), texto: l.slice(i + 1) };
    });
    const atual = sql(`select pergunta_id from comunidade_semana_do_ritual order by semana desc limit 1`);
    const posicao = perguntas.findIndex((p) => p.id === atual);
    const ritualDe = {};
    for (const [n, r] of RITUAIS_NOVOS.entries()) {
      const voltar = RITUAIS_NOVOS.length - n;
      const pergunta = perguntas[(posicao - voltar + perguntas.length * 4) % perguntas.length];
      const saida = `(date '${r.semana}' + time '08:00') at time zone 'America/Sao_Paulo'`;
      if (sql(`select count(*) from comunidade_semana_do_ritual where semana = '${r.semana}'`) === '0') {
        sql(`insert into comunidade_semana_do_ritual (semana, pergunta_id, texto, escolhida_em) values ('${r.semana}', ${pergunta.id}, '${esc(pergunta.texto)}', ${saida})`);
        feito.semanas.push(r.semana);
      }
      for (const comunidade of ['empresa-5', 'aberta']) {
        const id = sql(`insert into comunidade_post (comunidade, tipo, texto, fixado, criado_em, ultima_atividade_em, busca, semana)
          values ('${comunidade}', 'RITUAL', '${esc(pergunta.texto)}', false, ${saida}, ${saida}, '${busca(pergunta.texto)}', '${r.semana}')
          on conflict do nothing returning id`);
        if (id) feito.rituais.push(id);
        ritualDe[`${r.semana}|${comunidade}`] = id || sql(`select id from comunidade_post where comunidade = '${comunidade}' and tipo = 'RITUAL' and semana = '${r.semana}'`);
      }
      guardar();
    }
    const desta = { empresa: sql(`select id from comunidade_post where comunidade = 'empresa-5' and tipo = 'RITUAL' and fixado and apagado_em is null`), aberta: sql(`select id from comunidade_post where comunidade = 'aberta' and tipo = 'RITUAL' and fixado and apagado_em is null`) };
    const noRitual = [];
    const responderRitual = async (r, onde) => {
      for (const [lado, lista] of [['empresa-5', r.empresa], ['aberta', r.aberta]]) {
        for (const [de, t] of lista) noRitual.push({ id: (await s[de].chamar('POST', `/comunidade/posts/${onde(lado)}/respostas`, { texto: t, naResposta: null })).id, post: onde(lado) });
      }
      for (const q of r.apoio) await s[q].chamar('PUT', '/comunidade/reacoes', { alvo: 'post', id: onde(DA_ABERTA.includes(q) ? 'aberta' : 'empresa-5'), ligado: true });
    };
    for (const r of RITUAIS_NOVOS) await responderRitual(r, (lado) => ritualDe[`${r.semana}|${lado}`]);
    if (desta.empresa && desta.aberta) await responderRitual(RITUAL_DESTA_SEMANA, (lado) => (lado === 'aberta' ? desta.aberta : desta.empresa));
    console.log(`Perguntas de segunda: ${feito.rituais.length} anteriores e ${noRitual.length} respostas`);

    // Perguntas novas aos mentores (pela API, com o "Eu também").
    for (const p of PERGUNTAS_NOVAS) {
      p.id = (await s[p.de].chamar('POST', '/comunidade/perguntas', { conteudo: p.c, aula: p.aula, texto: p.t, noVideo: p.v })).id;
      for (const q of p.tambem) await s[q].chamar('PUT', `/comunidade/perguntas/${p.id}/eu-tambem`, { marcado: true });
    }
    console.log(`${PERGUNTAS_NOVAS.length} perguntas novas aos mentores`);

    // As datas. Conversas no seu dia; respostas depois da conversa, na ordem; reações logo depois do que marcaram.
    const linhas = [];
    for (const p of POSTS_NOVOS) linhas.push(`update comunidade_post set criado_em = now() - interval '${p.h} hours', ultima_atividade_em = now() - interval '${p.h} hours' where id = ${ids[p.k]};`);
    sql(linhas.join('\n'));
    const porPost = {};
    const datas = respostas.map((r) => {
      const j = (porPost[r.em] = (porPost[r.em] ?? 0) + 1);
      return `update comunidade_resposta x set criado_em = least(p.criado_em + interval '${25 + j * 70 + randomInt(0, 30)} minutes', now() - interval '${45 - Math.min(j, 4) * 10} minutes')
        from comunidade_post p where p.id = x.post_id and x.id = ${r.id};`;
    });
    const porRitual = {};
    noRitual.forEach((r) => {
      const j = (porRitual[r.post] = (porRitual[r.post] ?? 0) + 1);
      datas.push(`update comunidade_resposta x set criado_em = least(p.criado_em + interval '${j * 5 + randomInt(0, 3)} hours', now() - interval '${60 - j * 5} minutes')
        from comunidade_post p where p.id = x.post_id and x.id = ${r.id};`);
    });
    const tocados = [...new Set([...POSTS_NOVOS.map((p) => ids[p.k]), ...respostas.map((r) => ids[r.em]), ...noRitual.map((r) => r.post)])];
    datas.push(`update comunidade_post p set ultima_atividade_em = greatest(p.criado_em, (select max(r.criado_em) from comunidade_resposta r where r.post_id = p.id and r.apagado_em is null))
      where p.id in (${tocados.join(', ')});`);
    datas.push(`update comunidade_reacao x set criado_em = least(coalesce(
        (select p.criado_em + interval '2 hours' from comunidade_post p where x.alvo = 'POST' and p.id = x.alvo_id),
        (select r.criado_em + interval '1 hour' from comunidade_resposta r where x.alvo = 'RESPOSTA' and r.id = x.alvo_id), x.criado_em), now())
      where x.criado_em >= '${feito.inicio}';`);
    datas.push(`update comunidade_membro set aceitou_regras_em = now() - interval '22 days' where conta_id in (select id from portal_conta where lower(email) in (${Object.values(todos).map((l) => `'${l.email}'`).join(', ')}));`);
    for (const p of PERGUNTAS_NOVAS) datas.push(`update comunidade_pergunta set criado_em = now() - interval '${p.h} hours' where id = ${Number(p.id)};`);
    sql(datas.join('\n'));
    console.log('datas espalhadas pelas últimas 3 semanas');

    // As respostas dos mentores, direto no banco (sem e-mail), e o aviso no sino de quem perguntou e de quem marcou "Eu também".
    const responder = (perguntaId, texto, rh) => {
      const r = sql(`insert into comunidade_resposta_do_mentor (conteudo, aula, texto, respondida_em, respondida_por_id, respondida_por)
          select conteudo, aula, '${esc(texto)}', greatest(criado_em + interval '2 hours', now() - interval '${rh} hours'), null, 'Dados de teste'
          from comunidade_pergunta where id = ${perguntaId} returning id`);
      feito.respostasDoMentor.push(r);
      sql(`update comunidade_pergunta set resposta_id = ${r} where id = ${perguntaId};
        insert into portal_aviso (conta_id, tipo, chave, titulo, texto, link, conteudo, quando, criado_em, expira_em)
          select quem.conta, 'COMUNIDADE', 'comunidade:mentor:${r}', quem.titulo, '“' || p.texto || '”',
            '/portal-lider/assistir/' || p.conteudo || '?aula=' || p.aula || '&perguntas=1', p.conteudo, m.respondida_em, m.respondida_em, m.respondida_em + interval '30 days'
          from (select id, conteudo, aula, conta_id, texto from comunidade_pergunta where id = ${perguntaId}) p
          join comunidade_resposta_do_mentor m on m.id = ${r}
          cross join lateral (
            select p.conta_id as conta, 'O mentor respondeu sua pergunta' as titulo
            union all
            select e.conta_id, 'O mentor respondeu uma pergunta que você também tinha' from comunidade_pergunta_eu_tambem e
              where e.pergunta_id = p.id and e.conta_id <> p.conta_id) quem;`);
      guardar();
    };
    for (const p of PERGUNTAS_NOVAS.filter((x) => x.resposta)) responder(Number(p.id), p.resposta, p.rh);
    for (const r of RESPOSTAS_DO_CRIAR) {
      const id = sql(`select id from comunidade_pergunta where texto like '${esc(r.inicio)}%' and resposta_id is null and apagada_em is null order by id limit 1`);
      if (!id) continue;
      feito.perguntasDoCriar.push(id);
      responder(Number(id), r.resposta, r.rh);
    }
    // O trecho do aviso como o servidor faz (até 90 caracteres).
    for (const t of sql(`select a.id || '|' || p.texto from portal_aviso a join comunidade_resposta_do_mentor m on a.chave = 'comunidade:mentor:' || m.id
        join comunidade_pergunta p on p.resposta_id = m.id where m.id in (${feito.respostasDoMentor.join(', ')}) and a.id > ${feito.ultimoAviso}`).split('\n').filter(Boolean)) {
      const i = t.indexOf('|');
      sql(`update portal_aviso set texto = '${esc('“' + trecho(t.slice(i + 1)) + '”')}' where id = ${t.slice(0, i)}`);
    }
    console.log(`${feito.respostasDoMentor.length} respostas dos mentores (as outras perguntas ficam na fila do painel)`);

    // Os avisos de resposta nova (de agora e do "criar"): na data da resposta; os de mais de 2 dias, já lidos. As respostas
    // dos mentores às perguntas da Juliana e da Camila ficam sem ler, para aparecer no sino na apresentação.
    sql(`update portal_aviso a set quando = x.ultima, criado_em = x.ultima, expira_em = x.ultima + interval '30 days',
          lido_em = case when x.ultima < now() - interval '2 days' then x.ultima + interval '3 hours' end
        from (select a2.id, (select max(r.criado_em) from comunidade_resposta r where r.post_id = split_part(a2.chave, ':', 3)::bigint) as ultima
              from portal_aviso a2 join portal_conta c on c.id = a2.conta_id
              where a2.chave like 'comunidade:post:%' and lower(c.email) in (${Object.values(todos).map((l) => `'${l.email}'`).join(', ')})) x
        where a.id = x.id and x.ultima is not null;
      update portal_aviso a set lido_em = case when c.email in (${VOCE.map((k) => `'${LIDERES[k].email}'`).join(', ')}) then null else a.quando + interval '5 hours' end
        from portal_conta c where c.id = a.conta_id and a.id > ${feito.ultimoAviso} and a.chave like 'comunidade:mentor:%' and a.quando < now() - interval '2 days';`);
    feito.ultimoAvisoDepois = Number(sql('select coalesce(max(id), 0) from portal_aviso'));
    guardar();
  } finally {
    for (const x of Object.values(s)) await x.sair();
  }
  console.log('pronto: entre como a Juliana (Construtora Horizonte) ou a Camila (Comunidade aberta)');
}

/** Desfaz o "mais": contas novas (e o que pende delas), cópias dos diagnósticos, rituais anteriores, respostas dos mentores. */
function apagarMais() {
  if (existsSync(DOS_MENTORES)) apagarMentores();
  if (!existsSync(MAIS)) throw new Error('Nada a apagar: o "mais" não rodou (ou já foi apagado).');
  const f = JSON.parse(readFileSync(MAIS, 'utf8'));
  const emails = Object.values(NOVOS).map((n) => `'${n.email}'`).join(', ');
  const lista = (xs) => (xs.length ? xs.join(', ') : 'null');
  const aspas = (xs) => (xs.length ? xs.map((x) => `'${x}'`).join(', ') : 'null');
  sql(`delete from portal_aviso where id > ${f.ultimoAviso} and id <= ${f.ultimoAvisoDepois ?? 2147483647} and tipo = 'COMUNIDADE';
    delete from comunidade_resposta_do_mentor where id in (${lista(f.respostasDoMentor)});
    delete from comunidade_reacao where alvo = 'POST' and alvo_id in (${lista(f.rituais)});
    delete from comunidade_post where id in (${lista(f.rituais)});
    delete from comunidade_semana_do_ritual where semana in (${aspas(f.semanas)});
    delete from portal_conta where lower(email) in (${emails}) and id > ${f.ultimaConta};
    delete from convite where id in (${lista(f.convites)});
    delete from resposta where diagnostico_id in (${aspas(f.diagnosticos)});
    delete from diagnostico_dimensao where diagnostico_id in (${aspas(f.diagnosticos)});
    delete from diagnostico where id in (${aspas(f.diagnosticos)});
    delete from comunidade_reacao x where x.alvo = 'POST' and not exists (select 1 from comunidade_post p where p.id = x.alvo_id);
    delete from comunidade_reacao x where x.alvo = 'RESPOSTA' and not exists (select 1 from comunidade_resposta r where r.id = x.alvo_id);
    update comunidade_post p set respostas = (select count(*) from comunidade_resposta r where r.post_id = p.id and r.apagado_em is null),
      ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'AJUDOU'),
      apoio = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'APOIO'),
      ultima_atividade_em = greatest(p.criado_em, (select max(r.criado_em) from comunidade_resposta r where r.post_id = p.id and r.apagado_em is null));
    update comunidade_resposta r set ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'RESPOSTA' and x.alvo_id = r.id);
    update comunidade_pergunta q set eu_tambem = (select count(*) from comunidade_pergunta_eu_tambem e where e.pergunta_id = q.id);`);
  const senhas = JSON.parse(readFileSync(SENHAS, 'utf8'));
  for (const n of Object.values(NOVOS)) delete senhas[n.email];
  writeFileSync(SENHAS, JSON.stringify(senhas));
  unlinkSync(MAIS);
  console.log('o "mais" foi desfeito: contas, cópias dos diagnósticos, rituais anteriores e respostas dos mentores');
}

// ------------------------------------------------------------------ os mentores na comunidade

// mentores: os mentores fictícios com acesso (V56) publicam, respondem os líderes e respondem a Pergunta de segunda, com o
// selo e a foto do cadastro. O Alê Prates fica de fora: é real, e ninguém escreve no nome dele. O e-mail das perguntas
// nasce desligado. Para entrar como um deles, defina uma senha no cadastro do mentor (Conteúdos, Mentores). Cada item leva
// [dias atrás, hora] no horário de Brasília. Sem a Juliana e a Camila: as respostas aos posts delas ficam no sino, sem ler.
const DOS_MENTORES = join(PASTA, 'comunidade-local-mentores.json');

const MENTORES = {
  ferraz: { mentor: 'Juliana Ferraz', email: 'juliana.ferraz@exemplo.com' },
  beatriz: { mentor: 'Beatriz Nogueira', email: 'beatriz.nogueira@exemplo.com' },
  moura: { mentor: 'Rafael Moura', email: 'rafael.moura@exemplo.com' },
  marina: { mentor: 'Marina Castro', email: 'marina.castro@exemplo.com' },
  diego: { mentor: 'Diego Tavares', email: 'diego.tavares@exemplo.com' },
  paulo: { mentor: 'Paulo Lima', email: 'paulo.lima@exemplo.com' },
};

const POSTS_DOS_MENTORES = [
  { k: 'm-90-dias', de: 'ferraz', em: [7, '10:40'], c: 'primeiros-90-dias', ajudam: ['vanessa', 'gustavo', 'thiago', 'aline', 'sergio'],
    t: 'Os primeiros 90 dias assustam porque parecem uma prova. Eu prefiro tratar como uma entrevista em que quem pergunta é você:\n\nO que funciona aqui e ninguém valoriza?\nO que todo mundo sabe que está errado e ninguém fala?\nQuem eu preciso conhecer logo?\n\nAnote as respostas e não prometa nada ainda.' },
  { k: 'm-ex-colegas', de: 'paulo', em: [5, '18:30'], c: 'do-tecnico-ao-gestor', ajudam: ['lucas', 'thiago', 'roberto', 'marcos', 'gustavo', 'eduardo'],
    t: 'Para quem virou gestor do time em que trabalhava: na primeira semana, três conversas bastam. Com o seu gestor, sobre o que ele espera de você. Com o time, sobre o que muda e o que não muda. E com quem também queria a vaga, em particular. A terceira é a que mais gente pula.' },
  { k: 'm-silencio', de: 'marina', em: [3, '12:20'], c: 'equipes-que-confiam', ajudam: ['renata', 'bruna', 'claudia', 'fernanda', 'patricia', 'simone', 'vinicius'],
    t: 'Muita gente contou aqui que o time ficou em silêncio na primeira conversa sobre erros. É assim mesmo. Quase nunca é falta de interesse: as pessoas estão conferindo se é seguro falar. Três coisas ajudam:\n\n1. Comece por um erro seu, de verdade.\n2. Agradeça a quem falou primeiro, mesmo que o assunto seja ruim.\n3. Resolva uma coisa pequena antes da próxima conversa.' },
  { k: 'm-fim-de-ano', de: 'beatriz', em: [2, '19:15'], c: 'visibilidade-sem-vaidade', ajudam: ['patricia', 'aline', 'leonardo', 'mariana'],
    t: 'Fim de ano é uma ótima hora para contar o que o seu time fez, e pouca gente conta. Escreva três linhas: o problema que existia, o que o time fez e o que mudou. Mande para o seu gestor com o nome de quem fez. Isso não é se exibir, é dar o crédito a quem merece.' },
  { k: 'm-uma-frase', de: 'moura', em: [1, '08:10'], c: 'conversas-dificeis', ajudam: ['sergio', 'tatiane', 'eduardo', 'roberto', 'henrique'],
    t: 'Antes de uma conversa difícil, eu escrevo uma frase: o que eu quero que continue bom entre nós depois dela? Com isso claro, fica mais fácil acertar o tom. Qual conversa você está adiando? Não precisa dizer com quem, só o assunto.' },
  { k: 'm-ia', de: 'diego', em: [0, '09:05'], c: 'lideranca-na-era-da-ia', ajudam: ['henrique', 'leonardo', 'simone'],
    t: 'Quero ouvir vocês: qual tarefa da sua semana você já passou para a IA, e qual você não passaria de jeito nenhum?' },
];

// [conversa, quem, texto, quando, chave da resposta, em qual resposta]. Conversa: uma daqui, ou o começo do texto de outra.
const RESPOSTAS_COM_MENTORES = [
  ['m-90-dias', 'vanessa', '“O que todo mundo sabe e ninguém fala” rendeu a melhor conversa que eu tive na loja.', [7, '13:25'], 'a1'],
  ['m-90-dias', 'ferraz', 'E você não prometeu resolver na hora, Vanessa? Essa é a parte mais difícil.', [7, '15:10'], null, 'a1'],
  ['m-90-dias', 'vanessa', 'Quase. Falei que ia voltar ao assunto em duas semanas, e voltei.', [7, '17:42'], null, 'a1'],
  ['m-90-dias', 'gustavo', 'Vou levar as três perguntas para o meu encarregado mais antigo.', [6, '07:35']],

  ['m-ex-colegas', 'lucas', 'A terceira eu pulei. Ainda dá tempo?', [5, '20:05'], 'b1'],
  ['m-ex-colegas', 'paulo', 'Dá, Lucas. Comece por aí mesmo: “eu devia ter falado com você antes”. Depois pergunte como essa pessoa quer crescer e escute até o fim.', [4, '08:20'], null, 'b1'],
  ['m-ex-colegas', 'lucas', 'Falei hoje no almoço. Ele agradeceu por eu ter tocado no assunto.', [4, '14:15'], null, 'b1'],
  ['m-ex-colegas', 'roberto', 'Eu levei meses para ter essa conversa. Quanto antes, melhor.', [4, '18:50']],

  ['m-silencio', 'renata', 'O terceiro ponto foi o que destravou aqui. Consertamos a iluminação da frente 2 e, na semana seguinte, todo mundo falou.', [3, '14:40'], 'c1'],
  ['m-silencio', 'marina', 'Que exemplo bom, Renata! O time viu que falar muda alguma coisa.', [3, '17:05'], null, 'c1'],
  ['m-silencio', 'bruna', 'Vou começar pelo meu erro na integração de novembro. Dá um frio na barriga.', [2, '09:30'], 'c2'],
  ['m-silencio', 'marina', 'Dá mesmo. Conte o que aconteceu e o que você faz diferente hoje. Dois minutos são suficientes.', [2, '12:15'], null, 'c2'],
  ['m-silencio', 'claudia', 'Salvei para a reunião de janeiro.', [1, '18:20']],

  ['m-fim-de-ano', 'patricia', 'Mandei sobre o contrato de concreto, com o nome da analista logo no começo. O diretor respondeu para ela, com cópia para mim.', [1, '10:50'], 'd1'],
  ['m-fim-de-ano', 'beatriz', 'É isso, Patrícia! O diretor agora sabe quem ela é e o que ela fez.', [1, '12:30'], null, 'd1'],
  ['m-fim-de-ano', 'aline', 'E quando o gestor não responde?', [0, '11:40'], 'd2'],
  ['m-fim-de-ano', 'beatriz', 'Acontece bastante. Leve as mesmas três linhas para a próxima conversa de vocês. O que importa é ele ficar sabendo.', [0, '13:55'], null, 'd2'],

  ['m-uma-frase', 'sergio', 'A do encarregado que trabalha bem, mas não ouve ninguém. Estou adiando desde outubro.', [1, '12:05'], 'e1'],
  ['m-uma-frase', 'moura', 'Sérgio, diga o que ele faz bem e depois o efeito do resto: “quando você decide sem ouvir o time, a frente precisa refazer o serviço”. Leve uma situação recente, uma só.', [1, '14:30'], null, 'e1'],
  ['m-uma-frase', 'sergio', 'Vou chamar ele amanhã cedo, antes do café.', [1, '19:10'], null, 'e1'],
  ['m-uma-frase', 'tatiane', 'A minha era sobre atraso na passagem de plantão. Fiz na semana passada e foi bem mais curta do que eu imaginava.', [1, '20:25']],
  ['m-uma-frase', 'eduardo', 'Salário. É a que eu mais enrolo.', [0, '07:50'], 'e2'],
  ['m-uma-frase', 'moura', 'Nessa, o pior é ficar em silêncio. Diga o que você já sabe, o que ainda não sabe e quando vai voltar ao assunto.', [0, '12:10'], null, 'e2'],

  ['m-ia', 'henrique', 'Passei o resumo das reuniões. Não passaria a avaliação do time.', [0, '10:15']],
  ['m-ia', 'leonardo', 'O primeiro rascunho das propostas já é dela. A conversa com o cliente continua minha.', [0, '12:35']],
  ['m-ia', 'simone', 'Passei a organização das planilhas. A escala de folgas, não: tem história ali que a IA não conhece.', [0, '15:20'], 'f1'],
  ['m-ia', 'diego', 'Reparem que os três “não passaria” envolvem pessoas. É um bom critério: a IA ajuda a preparar, e quem decide é você.', [0, '18:45']],

  // Nas conversas dos líderes.
  ['Meus primeiros 90 dias como coordenadora', 'ferraz', 'Juliana, eu teria procurado menos defeitos e conhecido mais gente: quem decide de verdade e quem todo mundo chama quando algo trava. Para fechar os 90 dias, leve duas perguntas ao seu gestor: o que eu devo continuar fazendo? O que eu ainda não vi?', [0, '10:20']],
  ['Alguém tem um jeito simples de acompanhar as metas', 'diego', 'Três números numa página só, sempre no mesmo dia e na mesma hora. Se uma meta não muda nenhuma decisão sua, ela pode sair da planilha.', [1, '16:10']],
  ['Fiz o roteiro de situação, comportamento e impacto pela primeira vez', 'moura', 'Repare no que você fez, Juliana: contou o impacto e parou de falar. Essa pausa deu espaço para ele trazer a solução. Vale repetir na próxima.', [1, '09:35']],
  ['A primeira avaliação de desempenho que eu conduzo', 'moura', 'Gustavo, as dicas daqui já seguram bem a conversa. Eu só acrescentaria um ensaio: fale em voz alta, uma vez, a frase mais difícil.', [3, '16:30'], 'g1'],
  ['A primeira avaliação de desempenho que eu conduzo', 'gustavo', 'Ensaiei no carro e mudei a frase três vezes. Valeu!', [1, '18:05'], null, 'g1'],
  ['Alguém tem um modelo de conversa de carreira', 'ferraz', 'Henrique, eu começo com uma pergunta: “daqui a dois anos, que tipo de problema você quer que todos tragam para você?”. Quem quer ser especialista costuma responder com um assunto. Quem quer ser gestor fala de pessoas.', [3, '10:15'], 'h1'],
  ['Alguém tem um modelo de conversa de carreira', 'henrique', 'Fiz a pergunta para os dois. Um respondeu na hora e o outro pediu o fim de semana para pensar.', [1, '11:25'], null, 'h1'],
  ['Alguém tem um modelo de conversa de carreira', 'ferraz', 'Ótimo sinal: ele levou a sério. Marque a volta dessa conversa agora, antes que a semana engula.', [1, '13:40'], null, 'h1'],
  ['Meu time começou a usar IA para revisar código', 'diego', 'A regra da Mariana já resolve muito. Eu somaria mais um combinado: uma tarefa por semana sem IA, escolhida pelo próprio júnior. Nela você enxerga o que ele já sabe fazer.', [4, '11:20']],
  ['Faz um mês que virei supervisor', 'paulo', 'Thiago, eu trocaria a ferramenta por uma pergunta: “o que está te atrasando?”. Você continua perto do serviço, e quem faz é ele.', [6, '08:15'], 'i1'],
  ['Faz um mês que virei supervisor', 'thiago', 'Fiz essa pergunta ontem. O problema era a bancada longe demais, não a pessoa.', [4, '07:45'], null, 'i1'],
  ['Estamos fechando o ano com duas entregas', 'marina', 'Cláudia, separe os dois momentos. Na comemoração, conte o que cada um fez, pelo nome. O plano do próximo ano fica para outro dia. Quando os dois vêm juntos, o time só lembra do segundo.', [4, '19:05'], 'j1'],
  ['Estamos fechando o ano com duas entregas', 'claudia', 'Vou fazer assim: café na sexta só para comemorar, e o plano em janeiro.', [3, '08:10'], null, 'j1'],
];

/** A Pergunta de segunda desta semana: líderes e mentores na mesma conversa. */
const NO_RITUAL = [
  ['aline', 'Pedimos material sem conferir a medida no local. Agora alguém mede antes, sempre. O que ainda não virou aprendizado é o retrabalho da pintura.', [1, '13:05']],
  ['vanessa', 'Deixei a escala do feriado para a última hora. Este ano ela saiu com um mês de antecedência.', [1, '14:20']],
  ['marina', 'O meu foi contratar com pressa. Virou aprendizado quando eu parei de chamar de azar e passei a fazer uma conversa a mais antes de decidir.', [1, '17:30'], 'r1'],
  ['bruna', 'Uma conversa a mais, Marina: com quem?', [1, '19:45'], null, 'r1'],
  ['marina', 'Com alguém do time que vai trabalhar todo dia com essa pessoa. Muda bastante o que a gente enxerga.', [0, '08:30'], null, 'r1'],
  ['eduardo', 'Prometi prazo sem falar com o fornecedor. Hoje eu ligo antes. O que ainda não virou: avisar o time cedo quando o prazo muda.', [0, '09:40'], 'r2'],
  ['paulo', 'Eduardo, uma ideia para o segundo: avise mesmo sem a data nova. “O prazo mudou, e até quinta eu digo para quando” já ajuda o time a se organizar.', [0, '12:50'], null, 'r2'],
];
const APOIO_NOS_MENTORES = ['aline', 'vanessa', 'bruna', 'eduardo', 'sergio', 'tatiane'];

/** O que os mentores marcam com "Ajudou" nas conversas dos líderes. */
const AJUDOU_DOS_MENTORES = [
  ['moura', 'Tive a conversa difícil que estava adiando'],
  ['diego', 'Bloqueei a sexta à tarde para conversar'],
  ['marina', 'Combinei com a equipe que toda sexta'],
  ['paulo', 'Faz um mês que virei supervisor'],
];

async function mentores() {
  if (!existsSync(SENHAS) || !existsSync(MAIS)) throw new Error('Rode "criar" e "mais" antes do "mentores".');
  if (existsSync(DOS_MENTORES)) throw new Error('O "mentores" já rodou. Rode "apagar-mentores" antes de rodar de novo.');
  const emails = Object.values(MENTORES).map((m) => `'${m.email}'`).join(', ');
  if (sql(`select count(*) from portal_conta where email in (${emails})`) !== '0') throw new Error('Algum e-mail dos mentores já tem conta.');
  for (const m of Object.values(MENTORES)) {
    m.id = sql(`select id from conteudo_mentor where nome = '${esc(m.mentor)}'`);
    if (!m.id) throw new Error(`${m.mentor} não está no cadastro de mentores.`);
    if (sql(`select count(*) from mentor_acesso where mentor_id = ${m.id}`) !== '0') throw new Error(`${m.mentor} já tem acesso.`);
  }
  const post = (inicio) => {
    const id = sql(`select id from comunidade_post where texto like '${esc(inicio)}%' and apagado_em is null and oculto_em is null order by id limit 1`);
    if (!id) throw new Error(`Não achei a conversa: ${inicio}`);
    return id;
  };
  const ids = {};
  for (const [onde] of RESPOSTAS_COM_MENTORES) if (!onde.startsWith('m-')) ids[onde] ??= post(onde);
  for (const [, inicio] of AJUDOU_DOS_MENTORES) ids[inicio] ??= post(inicio);
  const ritual = sql(`select id from comunidade_post where tipo = 'RITUAL' and comunidade = 'aberta' and fixado and apagado_em is null and oculto_em is null`);

  const feito = {
    inicio: sql('select now()'), ultimoAviso: Number(sql('select coalesce(max(id), 0) from portal_aviso')),
    respostas: [], reacoes: [], tocados: [],
  };
  const guardar = () => writeFileSync(DOS_MENTORES, JSON.stringify(feito));
  guardar();

  // A conta e o acesso, como o cadastro do mentor no painel faz.
  const senhas = JSON.parse(readFileSync(SENHAS, 'utf8'));
  for (const m of Object.values(MENTORES)) {
    const senha = senhaAleatoria();
    const sal = randomBytes(8);
    const hash = `{pbkdf2}${Buffer.concat([sal, pbkdf2Sync(senha, sal, 185_000, 32, 'sha1')]).toString('hex')}`;
    sql(`insert into portal_conta (email, nome, senha_hash, criada_em, credenciais_em, ativa, cadastro_de_mentor)
        values ('${m.email}', '${esc(m.mentor)}', '${hash}', now() - interval '8 days', now() - interval '8 days', true, true);
      insert into mentor_acesso (mentor_id, email, ativo, criado_em, aviso_por_email, email_ate)
        values (${m.id}, '${m.email}', true, now() - interval '8 days', 'DESLIGADO', now());`);
    senhas[m.email] = senha;
  }
  writeFileSync(SENHAS, JSON.stringify(senhas));
  console.log(`${Object.keys(MENTORES).length} mentores com acesso`);

  const quem = { ...LIDERES, ...NOVOS, ...Object.fromEntries(Object.entries(MENTORES).map(([k, m]) => [k, { ...m, nome: m.mentor }])) };
  const usados = new Set([
    ...Object.keys(MENTORES), ...APOIO_NOS_MENTORES, ...NO_RITUAL.map(([de]) => de),
    ...POSTS_DOS_MENTORES.flatMap((p) => p.ajudam), ...RESPOSTAS_COM_MENTORES.map(([, de]) => de),
  ]);
  const s = {};
  const em = ([dias, hora]) => `least((((now() at time zone 'America/Sao_Paulo')::date - ${dias} + time '${hora}') at time zone 'America/Sao_Paulo'), now() - interval '1 minute')`;
  try {
    for (const k of usados) s[k] = await entrar(quem[k]);
    for (const k of Object.keys(MENTORES)) await s[k].chamar('POST', '/comunidade/regras');

    const datas = [];
    for (const p of POSTS_DOS_MENTORES) {
      ids[p.k] = (await s[p.de].chamar('POST', '/comunidade/posts', { texto: p.t, conteudo: p.c })).id;
      datas.push(`update comunidade_post set criado_em = ${em(p.em)} where id = ${ids[p.k]};`);
    }
    const responder = async (onde, de, t, quando, chave, na) => {
      const id = (await s[de].chamar('POST', `/comunidade/posts/${onde}/respostas`, { texto: t, naResposta: na ? ids[na] : null })).id;
      if (chave) ids[chave] = id;
      feito.respostas.push(id);
      datas.push(`update comunidade_resposta set criado_em = ${em(quando)} where id = ${id};`);
      return id;
    };
    const doMentor = [];
    for (const [onde, de, t, quando, chave, na] of RESPOSTAS_COM_MENTORES) {
      const id = await responder(ids[onde], de, t, quando, chave, na);
      if (MENTORES[de]) doMentor.push(id);
    }
    if (ritual) for (const [de, t, quando, chave, na] of NO_RITUAL) await responder(ritual, de, t, quando, chave, na);
    guardar();
    console.log(`${POSTS_DOS_MENTORES.length} conversas dos mentores e ${feito.respostas.length} respostas`);

    const reagir = async (q, alvo, id) => {
      await s[q].chamar('PUT', '/comunidade/reacoes', { alvo, id, ligado: true });
      feito.reacoes.push([alvo.toUpperCase(), id, quem[q].email]);
    };
    for (const p of POSTS_DOS_MENTORES) for (const q of p.ajudam) await reagir(q, 'post', ids[p.k]);
    const plateia = ['renata', 'thiago', 'patricia', 'sergio', 'bruna', 'leonardo', 'lucas'];
    for (const [i, id] of doMentor.entries()) for (let j = 0; j < i % 4; j++) await reagir(plateia[(i + j) % plateia.length], 'resposta', id);
    if (ritual) for (const q of APOIO_NOS_MENTORES) await reagir(q, 'post', ritual);
    for (const [q, inicio] of AJUDOU_DOS_MENTORES) await reagir(q, 'post', ids[inicio]);

    // As datas: as conversas e as respostas na hora de cada uma; a última atividade, as reações e os avisos vão atrás.
    feito.tocados = [...new Set([...POSTS_DOS_MENTORES.map((p) => ids[p.k]), ...RESPOSTAS_COM_MENTORES.map(([onde]) => ids[onde]), ...(ritual ? [ritual] : [])])];
    guardar();
    sql(`${datas.join('\n')}
      update comunidade_post p set ultima_atividade_em = greatest(p.criado_em, (select max(r.criado_em) from comunidade_resposta r where r.post_id = p.id and r.apagado_em is null))
        where p.id in (${feito.tocados.join(', ')});
      update comunidade_reacao x set criado_em = least(coalesce(
          (select p.criado_em + interval '50 minutes' from comunidade_post p where x.alvo = 'POST' and p.id = x.alvo_id),
          (select r.criado_em + interval '20 minutes' from comunidade_resposta r where x.alvo = 'RESPOSTA' and r.id = x.alvo_id), x.criado_em), now())
        where x.criado_em >= '${feito.inicio}';
      update comunidade_membro set aceitou_regras_em = now() - interval '8 days', criado_em = now() - interval '8 days'
        where conta_id in (select id from portal_conta where email in (${emails}));
      update portal_aviso a set quando = p.ultima_atividade_em, criado_em = p.ultima_atividade_em, expira_em = p.ultima_atividade_em + interval '30 days',
          lido_em = case when p.ultima_atividade_em < now() - interval '2 days' then p.ultima_atividade_em + interval '3 hours' end
        from comunidade_post p where a.id > ${feito.ultimoAviso} and a.chave like 'comunidade:post:%' and p.id = split_part(a.chave, ':', 3)::bigint;`);
    feito.ultimoAvisoDepois = Number(sql('select coalesce(max(id), 0) from portal_aviso'));
    guardar();
  } finally {
    for (const x of Object.values(s)) await x.sair();
  }
  assinarRespostas(feito);
  guardar();
  console.log('pronto: abra a Comunidade como qualquer líder');
}

/**
 * As respostas das aulas do "mais", escritas para o mentor do conteúdo, passam a ser assinadas por ele (aparecem na aula e
 * nas "Dúvidas que {nome} respondeu" da página dele). Quem perguntou e quem marcou "Eu também" marcam "Resolveu minha
 * dúvida", menos numa a cada três. Só nas respostas criadas aqui, e só com os mentores fictícios.
 */
function assinarRespostas(feito) {
  const doMais = JSON.parse(readFileSync(MAIS, 'utf8')).respostasDoMentor ?? [];
  const nomes = Object.values(MENTORES).map((m) => `'${esc(m.mentor)}'`).join(', ');
  feito.respostasDasAulas = !doMais.length ? [] : sql(`update comunidade_resposta_do_mentor r set autor = 'MENTOR', mentor_id = m.id, mentor_nome = m.nome, respondida_por = m.nome
      from conteudo c join conteudo_do_mentor cm on cm.conteudo_id = c.id join conteudo_mentor m on m.id = cm.mentor_id
      where c.slug = r.conteudo and m.nome in (${nomes}) and r.id in (${doMais.join(', ')}) and r.autor = 'EQUIPE'
      returning r.id`).split('\n').map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
  if (!feito.respostasDasAulas.length) return;
  const ids = feito.respostasDasAulas.join(', ');
  sql(`insert into comunidade_resposta_resolveu (conta_id, resposta_id, criado_em)
      select distinct q.conta, q.resposta, now() from (
        select p.conta_id conta, p.resposta_id resposta from comunidade_pergunta p where p.resposta_id in (${ids})
        union all
        select e.conta_id, p.resposta_id from comunidade_pergunta_eu_tambem e join comunidade_pergunta p on p.id = e.pergunta_id where p.resposta_id in (${ids})) q
      where q.resposta % 3 <> 1 on conflict do nothing;
    update comunidade_resposta_do_mentor r set resolveu = (select count(*) from comunidade_resposta_resolveu x where x.resposta_id = r.id) where r.id in (${ids});`);
  console.log(`${feito.respostasDasAulas.length} respostas das aulas assinadas pelos mentores`);
}

/** O "assinar-respostas": para o banco em que o "mentores" rodou antes de as respostas das aulas serem assinadas. */
function assinarDepois() {
  if (!existsSync(DOS_MENTORES)) throw new Error('Rode "mentores" antes.');
  const feito = JSON.parse(readFileSync(DOS_MENTORES, 'utf8'));
  if (feito.respostasDasAulas?.length) throw new Error('As respostas das aulas já estão assinadas.');
  assinarRespostas(feito);
  writeFileSync(DOS_MENTORES, JSON.stringify(feito));
}

/** Desfaz o "mentores": as contas e os acessos (com tudo o que escreveram), as respostas dos líderes e as reações de lá. */
function apagarMentores() {
  if (!existsSync(DOS_MENTORES)) throw new Error('Nada a apagar: o "mentores" não rodou (ou já foi apagado).');
  const f = JSON.parse(readFileSync(DOS_MENTORES, 'utf8'));
  const emails = Object.values(MENTORES).map((m) => `'${m.email}'`).join(', ');
  const reacoes = f.reacoes.map(([alvo, id, email]) => `('${alvo}', ${id}, '${email}')`).join(', ');
  sql(`delete from portal_aviso where id > ${f.ultimoAviso} and id <= ${f.ultimoAvisoDepois ?? 2147483647} and tipo = 'COMUNIDADE';
    ${reacoes ? `delete from comunidade_reacao x using (values ${reacoes}) v(alvo, id, email), portal_conta c where c.email = v.email and x.conta_id = c.id and x.alvo = v.alvo and x.alvo_id = v.id;` : ''}
    delete from comunidade_resposta where id in (${f.respostas.length ? f.respostas.join(', ') : 'null'});
    delete from comunidade_resposta_resolveu where resposta_id in (${f.respostasDasAulas?.length ? f.respostasDasAulas.join(', ') : 'null'});
    update comunidade_resposta_do_mentor set autor = 'EQUIPE', mentor_id = null, mentor_nome = null, respondida_por = 'Dados de teste', resolveu = 0
      where id in (${f.respostasDasAulas?.length ? f.respostasDasAulas.join(', ') : 'null'});
    delete from mentor_acesso where email in (${emails});
    delete from portal_conta where email in (${emails}) and cadastro_de_mentor;
    delete from comunidade_reacao x where x.alvo = 'POST' and not exists (select 1 from comunidade_post p where p.id = x.alvo_id);
    delete from comunidade_reacao x where x.alvo = 'RESPOSTA' and not exists (select 1 from comunidade_resposta r where r.id = x.alvo_id);
    update comunidade_post p set respostas = (select count(*) from comunidade_resposta r where r.post_id = p.id and r.apagado_em is null),
      ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'AJUDOU'),
      apoio = (select count(*) from comunidade_reacao x where x.alvo = 'POST' and x.alvo_id = p.id and x.tipo = 'APOIO'),
      ultima_atividade_em = greatest(p.criado_em, (select max(r.criado_em) from comunidade_resposta r where r.post_id = p.id and r.apagado_em is null));
    update comunidade_resposta r set ajudou = (select count(*) from comunidade_reacao x where x.alvo = 'RESPOSTA' and x.alvo_id = r.id);`);
  const senhas = JSON.parse(readFileSync(SENHAS, 'utf8'));
  for (const m of Object.values(MENTORES)) delete senhas[m.email];
  writeFileSync(SENHAS, JSON.stringify(senhas));
  unlinkSync(DOS_MENTORES);
  console.log('o "mentores" foi desfeito: acessos, contas, conversas e respostas');
}

function apagar() {
  if (existsSync(DOS_MENTORES)) apagarMentores();
  if (existsSync(MAIS)) apagarMais();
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
else if (modo === 'mais') await mais();
else if (modo === 'apagar-mais') apagarMais();
else if (modo === 'mentores') await mentores();
else if (modo === 'assinar-respostas') assinarDepois();
else if (modo === 'apagar-mentores') apagarMentores();
else if (modo === 'apagar') apagar();
else console.log('Use: criar | ritual | mais | mentores | assinar-respostas | apagar-mentores | apagar-mais | apagar');
