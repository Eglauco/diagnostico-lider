// Conversas de exemplo nas Mensagens entre líderes, só no banco LOCAL, para ver a tela cheia no site e no app.
//
//   node scripts/dados-de-teste/mensagens-local.mjs criar  -> liga as mensagens dos líderes fictícios (e de dois mentores
//        fictícios) e cria as conversas da Juliana Rocha: pedidos, combinados, aulas, dois olhares, reações e não lidas.
//        A Camila Duarte fica com um pedido esperando e sem ter ativado as mensagens (para ver a primeira vez).
//   node scripts/dados-de-teste/mensagens-local.mjs criar --para e-mail  -> as mesmas conversas para outra conta local.
//   node scripts/dados-de-teste/mensagens-local.mjs apagar -> desfaz tudo o que foi criado aqui (também o que foi escrito
//        depois nessas conversas).
//
// Precisa dos líderes do comunidade-local.mjs (criar e mais; os mentores, do mentores). O texto vai cifrado como o servidor
// cifra (AES-256-GCM), com a MENSAGENS_CHAVE do backend/.env, que nunca aparece na tela. O que foi criado fica anotado em
// mensagens-local.json, nesta pasta e fora do git. As datas são contadas a partir de agora: rode de novo (apagar e criar)
// para as conversas voltarem a ser "de hoje". Se a Juliana já tem conversa com alguém, ela não é tocada.
import { spawnSync } from 'node:child_process';
import { createCipheriv, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = dirname(fileURLToPath(import.meta.url));
const ESTADO = join(PASTA, 'mensagens-local.json');
const ENV = join(PASTA, '..', '..', 'backend', '.env');
const PSQL = process.env.PSQL ?? 'C:/Program Files/PostgreSQL/18/bin/psql.exe';
const FUSO = 'America/Sao_Paulo';

const JULIANA = 'juliana.rocha@exemplo.com';
const CAMILA = 'camila.duarte@exemplo.com';
/** Fica com as mensagens desligadas, para ver como o perfil dele aparece. */
const DESLIGADO = 'Sérgio Mendes';
const MENTORES = ['Diego Tavares', 'Juliana Ferraz'];

// ------------------------------------------------------------------ o banco e a cifra

function sql(texto) {
  const r = spawnSync(
    PSQL,
    ['-h', 'localhost', '-U', 'postgres', '-d', 'diagnostico_lider', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'],
    { input: `set client_encoding = 'UTF8';\n${texto}`, env: { ...process.env, PGPASSWORD: 'root' }, encoding: 'utf8' },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}

const linhas = (texto) => {
  const r = sql(`select coalesce(json_agg(x), '[]') from (${texto}) x`);
  return JSON.parse(r);
};
const t = (texto) => (texto == null ? 'null' : `'${String(texto).replaceAll("'", "''")}'`);
const em = (data) => `'${data.toISOString()}'::timestamptz`;

function chaveDasMensagens() {
  const linha = readFileSync(ENV, 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith('MENSAGENS_CHAVE='));
  const chave = Buffer.from((linha ?? '').slice('MENSAGENS_CHAVE='.length).trim(), 'base64');
  if (chave.length !== 32) throw new Error('Falta a MENSAGENS_CHAVE (32 bytes em base64) no backend/.env.');
  return chave;
}

/** O mesmo formato de CifraDasMensagens.java: versão (1), vetor (12), texto cifrado e marca (16). */
function cifrar(chave, texto, contexto) {
  if (texto == null) return 'null';
  const vetor = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', chave, vetor, { authTagLength: 16 });
  cifra.setAAD(Buffer.from(contexto, 'utf8'));
  const fechado = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final(), cifra.getAuthTag()]);
  return `'\\x${Buffer.concat([Buffer.from([1]), vetor, fechado]).toString('hex')}'::bytea`;
}

// ------------------------------------------------------------------ as datas

const agora = new Date();
const diaLocal = (mais = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: FUSO }).format(new Date(agora.getTime() + mais * 86_400_000));
/** Há tantos dias, na hora dada (de São Paulo). */
const ha = (dias, hora) => new Date(`${diaLocal(-dias)}T${hora}:00-03:00`);
/** Hoje nesta hora; se ela ainda não chegou, ontem na outra. */
const hoje = (hora, senaoOntem) => (ha(0, hora) < agora ? ha(0, hora) : ha(1, senaoOntem));

// ------------------------------------------------------------------ as conversas

/**
 * As conversas de uma pessoa ("eu") com os líderes fictícios. Em cada fala: de quem é, quando, o texto e, se for um cartão,
 * o combinado, o "Como foi?" ou os dois olhares. naoLidas: quantas do fim "eu" ainda não abriu.
 */
function conversas(eu) {
  const n = eu.nome.split(' ')[0];
  return [
    {
      com: 'Marcos Oliveira', iniciou: 'ela', post: 'toda sexta, às 16h', naoLidas: 2,
      falas: [
        { de: 'ela', em: ha(4, '10:12'), texto: `Oi, ${n}! Vi no mural que você faz uma conversa de sexta com a equipe e quero fazer igual no canteiro de Campinas. Quem abre: você ou alguém da equipe?` },
        { de: 'eu', em: ha(4, '12:40'), texto: 'Oi, Marcos! Nas duas primeiras semanas eu abri. Na terceira pedi para uma pessoa da equipe abrir, e aí mudou tudo.' },
        { de: 'eu', em: ha(4, '12:41'), texto: 'Só cuidado para não virar lista de culpado. Eu sempre começo contando um erro meu.', reacoes: { ela: '👏' } },
        { de: 'ela', em: ha(4, '12:52'), texto: 'Começar com um erro meu… gostei. Vou fazer isso.' },
        { de: 'eu', em: ha(3, '19:05'), aula: ['feedback-que-move', 2, 372], texto: 'Essa parte me ajudou a falar do erro sem falar da pessoa.' },
        { de: 'ela', em: ha(3, '20:31'), texto: 'Assisti agora. Ficar em silêncio depois de contar o impacto é a parte mais difícil.', reacoes: { eu: '💡' } },
        { de: 'ela', em: ha(3, '20:33'), combinado: { dia: diaLocal(-1), junto: ha(3, '20:50'), situacao: 'FEITO', respondido: ha(1, '17:48') }, texto: 'Abrir a primeira conversa com os encarregados de Campinas contando um erro meu' },
        { de: 'ela', em: ha(1, '17:48'), comoFoi: { de: 6, como: 'feito', aconteceu: 'Contei que esqueci de avisar a troca do horário do concreto. Dois encarregados falaram de erros deles na mesma hora.', diferente: 'Marcaria mais cedo: no fim do dia metade já está guardando ferramenta.' } },
        { de: 'eu', em: ha(1, '19:02'), responde: 7, texto: 'Dois na primeira vez! Na minha, ninguém falou nada na primeira semana.', reacoes: { ela: '😄' } },
        { de: 'ela', em: hoje('08:14', '20:36'), texto: 'Agora quero fazer isso com as metas também.' },
        { de: 'ela', em: hoje('08:15', '20:37'), texto: 'Como você acompanha as suas hoje? Planilha ninguém abre por aqui.' },
      ],
    },
    {
      com: 'Tatiane Souza', iniciou: 'eu', tema: 'Conversas difíceis', naoLidas: 1,
      falas: [
        { de: 'eu', em: ha(2, '21:10'), texto: 'Oi, Tatiane! Vi no seu perfil que você ajuda com conversas difíceis. Tenho uma para fazer com alguém que era do meu time antes de eu virar líder. Posso te contar?' },
        { de: 'ela', em: ha(1, '07:20'), texto: `Oi, ${n}! Pode, sim. Passei por isso quando assumi a coordenação.` },
        { de: 'eu', em: ha(1, '12:31'), texto: 'A pessoa chega atrasada quase todo dia, e a equipe já percebeu que eu não falo nada.' },
        { de: 'ela', em: ha(1, '12:45'), texto: 'Eu também adiei. A equipe achou que eu estava protegendo a pessoa.' },
        { de: 'ela', em: ha(1, '12:46'), texto: 'Escreve os fatos antes: dia, hora e o que o atraso causou. Só isso, sem adjetivo.', reacoes: { eu: '💡' } },
        { de: 'ela', em: ha(1, '12:47'), aula: ['conversas-dificeis', 2, 220], texto: 'Uso o roteiro desta aula até hoje.' },
        { de: 'eu', em: ha(1, '19:20'), aula: ['conversas-dificeis', 2], combinado: { dia: diaLocal(0), junto: ha(1, '21:14') }, texto: 'Conversar sobre os atrasos com os fatos escritos na mão' },
        { de: 'ela', em: ha(1, '21:15'), texto: 'Depois me conta, mesmo se for difícil.' },
        { de: 'ela', em: ha(1, '21:16'), combinado: { dia: diaLocal(4) }, texto: 'Pedir um feedback para a equipe da noite e só ouvir' },
        { de: 'ela', em: hoje('07:05', '21:40'), texto: 'Vai dar certo. Começa pelos fatos e deixa a pessoa falar.' },
      ],
    },
    {
      com: 'Renata Alves', iniciou: 'ela', post: 'situação, comportamento e impacto', naoLidas: 1,
      falas: [
        { de: 'ela', em: ha(6, '18:22'), texto: `Oi, ${n}! Também estou treinando o roteiro do feedback com a minha equipe. Topa comparar o que a gente vê nas aulas?` },
        { de: 'eu', em: ha(6, '20:05'), texto: 'Topo! Sempre fico com a sensação de que vi só metade.' },
        {
          de: 'ela', em: ha(5, '21:00'), aula: ['equipes-que-confiam', 1], texto: 'O que faz a sua equipe confiar em você?',
          olhares: {
            ela: 'Quando eu digo que não sei. Já inventei uma resposta para não ficar mal e paguei por isso na semana seguinte.',
            eu: ['Cumprir as promessas pequenas. Se eu falo que a escala sai na sexta, ela sai na sexta. Quando falho nisso, ninguém acredita nas grandes.', ha(5, '21:34')],
          },
        },
        { de: 'eu', em: ha(5, '21:36'), texto: 'Que diferente! Eu fui para a promessa e você foi para a dúvida.', reacoes: { ela: '❤️' } },
        { de: 'ela', em: ha(5, '21:41'), texto: 'Juntando as duas: prometer pouco e admitir logo quando não sei.', reacoes: { eu: '👏' } },
        {
          de: 'ela', em: ha(1, '20:40'), aula: ['feedback-que-move', 4], texto: 'Que pergunta você faria para alguém que diz “está tudo bem” quando não está?',
          olhares: { ela: '“O que você me contaria se eu não fosse líder da equipe?” Funcionou duas vezes e assustou uma.' },
        },
      ],
    },
    {
      com: 'Bruna Carvalho', iniciou: 'eu', tema: 'Reconhecimento', aceitouAgora: hoje('06:50', '22:05'),
      falas: [
        { de: 'eu', em: ha(1, '09:40'), texto: 'Oi, Bruna! Quero reconhecer mais a equipe sem parecer forçado. Como você faz por aí?' },
      ],
    },
    {
      com: 'Diego Tavares', iniciou: 'eu', post: 'acompanhar as metas',
      falas: [
        { de: 'eu', em: ha(8, '11:05'), texto: 'Oi, Diego! Montei a página com os três números que você sugeriu numa resposta do mural. Posso te perguntar uma coisa sobre ela?' },
        { de: 'ela', em: ha(7, '09:30'), texto: `Oi, ${n}. Pode. Quais foram os três?` },
        { de: 'eu', em: ha(7, '12:10'), texto: 'Prazo da semana, retrabalho e faltas.' },
        { de: 'ela', em: ha(7, '17:42'), texto: 'Boa escolha: um de resultado, um de qualidade e um de gente. Se o retrabalho subir duas semanas seguidas, comece a conversa por ele.', reacoes: { eu: '🙏' } },
        { de: 'eu', em: ha(7, '18:02'), texto: 'Vou testar por um mês.' },
        { de: 'ela', em: ha(3, '10:15'), aula: ['agenda-de-lider', 4, 125], texto: 'Reserve meia hora fixa para olhar os três números. Sem isso, a página vira enfeite.' },
        { de: 'eu', em: ha(3, '12:20'), texto: 'Reservei toda sexta, 15h30.', reacoes: { ela: '👏' } },
      ],
    },
    {
      com: 'Henrique Lopes', iniciou: 'ela',
      falas: [
        { de: 'ela', em: ha(12, '14:00'), texto: `Oi, ${n}! Virei líder técnico há pouco tempo e travo na hora de delegar: acabo fazendo eu mesmo. Você passou por isso?` },
        { de: 'eu', em: ha(12, '19:40'), texto: 'Passei, e ainda escorrego. O que me ajudou foi combinar uma coisa só por semana.' },
        { de: 'ela', em: ha(12, '19:52'), texto: 'Uma por semana eu consigo.' },
        { de: 'ela', em: ha(11, '08:30'), combinado: { dia: diaLocal(3), junto: ha(11, '12:00'), remarcado: 1 }, texto: 'Passar a revisão de código do projeto novo para outra pessoa do time' },
        { de: 'ela', em: ha(6, '17:50'), comoFoi: { de: 3, como: 'remarcado', aconteceu: 'A pessoa entrou de férias no meio da semana.', dia: diaLocal(3) } },
        { de: 'eu', em: ha(6, '18:30'), texto: 'Acontece. Pergunto de novo no dia.', reacoes: { ela: '🤝' } },
      ],
    },
    {
      com: 'Leonardo Prado', iniciou: 'eu', tema: 'Metas', silenciada: true,
      falas: [
        { de: 'eu', em: ha(36, '09:10'), texto: 'Oi, Leonardo! Como você fala de meta com a equipe sem virar cobrança toda semana?' },
        { de: 'ela', em: ha(35, '10:02'), texto: `Oi, ${n}! Mostro o número e pergunto o que está no caminho. Nessa ordem.` },
        { de: 'eu', em: ha(35, '10:20'), texto: 'Simples assim?' },
        { de: 'ela', em: ha(35, '10:24'), texto: 'Simples de dizer. Levei um ano para parar de dar a resposta antes da equipe.' },
      ],
    },
    {
      com: 'Vanessa Pinto', iniciou: 'ela', post: 'Meus primeiros 90 dias', pedido: true,
      falas: [
        { de: 'ela', em: hoje('07:48', '18:12'), texto: `Oi, ${n}! Sou supervisora numa loja e estou nos meus primeiros 90 dias. Como foi a sua primeira conversa com a equipe que você herdou?` },
      ],
    },
    {
      com: 'Gustavo Silva', iniciou: 'ela', pedido: true,
      falas: [
        { de: 'ela', em: ha(2, '16:33'), texto: `Oi, ${n}. Vou assumir uma equipe maior em janeiro e queria ouvir quem já passou por isso. Você topa conversar?` },
      ],
    },
    {
      com: 'Eduardo Pires', iniciou: 'eu', tema: 'Decisões', pedido: true,
      falas: [
        { de: 'eu', em: ha(1, '13:15'), texto: 'Oi, Eduardo! Vi que você toca duas torres ao mesmo tempo. Como você escolhe o que decide por conta própria e o que leva para a equipe?' },
      ],
    },
  ];
}

/** A Camila ainda não ativou as mensagens: o convite dela mostra que alguém já quer conversar. */
const daCamila = [
  {
    com: 'Tatiane Souza', iniciou: 'ela', pedido: true,
    falas: [
      { de: 'ela', em: ha(1, '20:02'), texto: 'Oi, Camila! Também lidero uma equipe que atende gente o dia inteiro, só que em turnos. Topa trocar ideias sobre como segurar o ritmo sem cansar todo mundo?' },
    ],
  },
];

// ------------------------------------------------------------------ gravar

function pessoas() {
  const todas = linhas(`
    select c.id, c.nome, c.email, m.codigo, m.linha, m.aceitou_regras_em is not null as regras,
           exists (select 1 from mensagem_ajuste a where a.conta_id = c.id) as ajuste
      from portal_conta c join comunidade_membro m on m.conta_id = c.id where c.ativa`);
  return { todas, porNome: new Map(todas.filter((p) => p.email.endsWith('@exemplo.com')).map((p) => [p.nome, p])) };
}

/** A id da aula pela ordem dela no conteúdo (1 é a primeira), como o portal chama: "a37". */
const aulas = new Map();
function aula([slug, posicao, segundos]) {
  if (!aulas.has(slug)) {
    aulas.set(slug, linhas(`
      select 'a' || a.id as id from conteudo c join conteudo_modulo m on m.conteudo_id = c.id join conteudo_aula a on a.modulo_id = m.id
       where c.slug = ${t(slug)} and c.estado = 'PUBLICADO' order by m.ordem, a.ordem`));
  }
  const achada = aulas.get(slug)[posicao - 1];
  if (!achada) throw new Error(`O conteúdo ${slug} não tem a aula ${posicao} no banco local.`);
  return { conteudo: slug, aula: achada.id, segundos: segundos ?? null };
}

function gravar(chave, eu, lista, porNome) {
  const criadas = [];
  for (const c of lista) {
    const ela = porNome.get(c.com);
    if (!ela) {
      console.log(`  ${c.com} não existe no banco local: pulei a conversa.`);
      continue;
    }
    const [a, b] = [eu.id, ela.id].sort((x, y) => x - y);
    if (sql(`select 1 from conversa where conta_a = ${a} and conta_b = ${b}`)) {
      console.log(`  ${eu.nome} já tem conversa com ${c.com}: deixei como está.`);
      continue;
    }
    const conta = { eu: eu.id, ela: ela.id };
    const id = Number(sql(`select nextval(pg_get_serial_sequence('conversa', 'id'))`));
    const post = c.post ? sql(`select id from comunidade_post where autor_id = ${eu.id} and strpos(texto, ${t(c.post)}) > 0 order by id desc limit 1`) : '';
    const ultima = c.falas.at(-1);
    const total = c.falas.length;
    const respondida = c.pedido ? null : (c.aceitouAgora ?? c.falas.find((f) => f.de !== c.iniciou).em);
    const s = ['begin;'];
    s.push(`insert into conversa (id, conta_a, conta_b, iniciada_por, situacao, tema, post_id, ultima_seq, versao, criada_em, respondida_em, ultima_em)
      overriding system value values (${id}, ${a}, ${b}, ${conta[c.iniciou]}, '${c.pedido ? 'PEDIDO' : 'ACEITA'}', ${t(c.tema)}, ${post || 'null'},
      ${total}, ${total}, ${em(c.falas[0].em)}, ${respondida ? em(respondida) : 'null'}, ${em(ultima.em)});`);
    const lidaPorMim = c.pedido && c.iniciou === 'ela' ? 0 : total - (c.naoLidas ?? 0);
    const lidaPorEla = c.pedido && c.iniciou === 'eu' ? 0 : total;
    s.push(`insert into conversa_pessoa (conversa_id, conta_id, outro_codigo, lida_ate, novidade, nao_lida, silenciada) values
      (${id}, ${eu.id}, ${t(ela.codigo)}, ${lidaPorMim}, ${c.aceitouAgora ? "'ACEITOU'" : 'null'}, ${!!c.aceitouAgora}, ${!!c.silenciada}),
      (${id}, ${ela.id}, ${t(eu.codigo)}, ${lidaPorEla}, null, false, false);`);
    const combinados = new Map();
    c.falas.forEach((f, i) => {
      const seq = i + 1;
      const onde = f.aula ? aula(f.aula) : null;
      let tipo = 'TEXTO';
      let texto = f.texto ?? null;
      let ligada = 'null';
      if (f.combinado) {
        tipo = 'COMBINADO';
        combinados.set(i, Number(sql(`select nextval(pg_get_serial_sequence('combinado', 'id'))`)));
      } else if (f.comoFoi) {
        tipo = 'COMO_FOI';
        const { como, aconteceu = null, diferente = null, dia = null } = f.comoFoi;
        texto = JSON.stringify({ como, aconteceu, diferente, dia });
        ligada = combinados.get(f.comoFoi.de);
      } else if (f.olhares) tipo = 'OLHARES';
      else if (f.aula) tipo = 'TRECHO';
      s.push(`insert into mensagem (conversa_id, seq, chave, autor_id, tipo, texto, responde_seq, conteudo, aula, segundos, ligada_a, criada_em, versao)
        values (${id}, ${seq}, '${randomUUID()}', ${conta[f.de]}, '${tipo}', ${cifrar(chave, texto, `m:${id}:${seq}`)},
        ${f.responde == null ? 'null' : f.responde + 1}, ${t(onde?.conteudo)}, ${t(onde?.aula)}, ${onde?.segundos ?? 'null'}, ${ligada}, ${em(f.em)}, ${seq});`);
      for (const [de, reacao] of Object.entries(f.reacoes ?? {})) {
        s.push(`insert into mensagem_reacao (conversa_id, seq, conta_id, reacao, criada_em) values (${id}, ${seq}, ${conta[de]}, ${t(reacao)}, ${em(new Date(f.em.getTime() + 60_000))});`);
      }
      if (f.combinado) {
        const k = f.combinado;
        // Às 17h30 do dia combinado, como o servidor; se já passou, daqui a duas horas.
        const pergunta = k.situacao ? new Date(`${k.dia}T17:30:00-03:00`) : new Date(Math.max(new Date(`${k.dia}T17:30:00-03:00`), agora.getTime() + 7_200_000));
        s.push(`insert into combinado (id, conversa_id, seq, autor_id, dia, fuso, situacao, junto_em, remarcado, respondido_em, perguntar_em, perguntado_em, criado_em)
          overriding system value values (${combinados.get(i)}, ${id}, ${seq}, ${conta[f.de]}, '${k.dia}', '${FUSO}', '${k.situacao ?? 'ABERTO'}', ${k.junto ? em(k.junto) : 'null'},
          ${k.remarcado ?? 0}, ${k.respondido ? em(k.respondido) : 'null'}, ${em(pergunta)}, ${k.situacao ? em(pergunta) : 'null'}, ${em(f.em)});`);
      }
      if (f.olhares) {
        const o = Number(sql(`select nextval(pg_get_serial_sequence('dois_olhares', 'id'))`));
        const [minha, quandoEu] = f.olhares.eu ?? [];
        s.push(`insert into dois_olhares (id, conversa_id, seq, criado_por, criado_em, aberto_em) overriding system value
          values (${o}, ${id}, ${seq}, ${conta[f.de]}, ${em(f.em)}, ${quandoEu ? em(quandoEu) : 'null'});`);
        s.push(`insert into dois_olhares_resposta (olhares_id, conta_id, texto, criada_em) values (${o}, ${ela.id}, ${cifrar(chave, f.olhares.ela, `olhares:${o}:${ela.id}`)}, ${em(f.em)});`);
        if (minha) s.push(`insert into dois_olhares_resposta (olhares_id, conta_id, texto, criada_em) values (${o}, ${eu.id}, ${cifrar(chave, minha, `olhares:${o}:${eu.id}`)}, ${em(quandoEu)});`);
      }
    });
    s.push('commit;');
    sql(s.join('\n'));
    criadas.push(id);
  }
  return criadas;
}

function criar(para) {
  const estado = existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, 'utf8')) : { conversas: [], ajustes: [] };
  const chave = chaveDasMensagens();
  const { todas, porNome } = pessoas();
  const donos = (para ? [para] : [JULIANA]).map((email) => {
    const p = todas.find((x) => x.email === email);
    if (!p) throw new Error(`A conta ${email} não existe na comunidade local.`);
    if (!p.regras) throw new Error(`A conta ${email} ainda não aceitou as regras da comunidade.`);
    return p;
  });
  const ligar = [...porNome.values()].filter((p) => p.regras && !p.ajuste && (p.linha || MENTORES.includes(p.nome)) && p.email !== CAMILA);
  for (const d of donos) if (!d.ajuste && !ligar.includes(d)) ligar.push(d);
  if (ligar.length) {
    // Quem conversa com você mostra quando leu; você começa no padrão (sem mostrar), e pode ligar nos ajustes.
    sql(`insert into mensagem_ajuste (conta_id, ligadas, escolheu_em, mostrar_leitura, atualizado_em) values
      ${ligar.map((p) => `(${p.id}, ${p.nome !== DESLIGADO}, now(), ${!donos.includes(p)}, now())`).join(', ')}`);
    estado.ajustes.push(...ligar.map((p) => p.id));
    writeFileSync(ESTADO, JSON.stringify(estado));
  }
  for (const d of donos) {
    const feitas = gravar(chave, d, conversas(d), porNome);
    estado.conversas.push(...feitas);
    writeFileSync(ESTADO, JSON.stringify(estado));
    console.log(`${d.nome}: ${feitas.length} conversas.`);
  }
  const camila = porNome.get('Camila Duarte');
  if (!para && camila && !camila.ajuste) {
    const feitas = gravar(chave, camila, daCamila, porNome);
    estado.conversas.push(...feitas);
    writeFileSync(ESTADO, JSON.stringify(estado));
    console.log(`Camila Duarte: ${feitas.length} pedido esperando, com as mensagens por ativar.`);
  }
  console.log(`${ligar.length} pessoas com as mensagens ligadas (${DESLIGADO} fica com elas desligadas).`);
}

function apagar() {
  if (!existsSync(ESTADO)) return console.log('Nada para apagar: o criar não rodou aqui.');
  const { conversas: ids, ajustes } = JSON.parse(readFileSync(ESTADO, 'utf8'));
  if (ids.length) {
    sql(`delete from portal_aviso where tipo = 'COMBINADO' and split_part(chave, ':', 2) in (select id::text from combinado where conversa_id in (${ids}));
      delete from conversa where id in (${ids});`);
  }
  if (ajustes.length) sql(`delete from mensagem_ajuste where conta_id in (${ajustes})`);
  unlinkSync(ESTADO);
  console.log(`Apagadas: ${ids.length} conversas e as escolhas de ${ajustes.length} pessoas.`);
}

const [modo, opcao, valor] = process.argv.slice(2);
if (modo === 'criar') criar(opcao === '--para' ? valor : null);
else if (modo === 'apagar') apagar();
else console.log('Use: criar, criar --para e-mail ou apagar.');
