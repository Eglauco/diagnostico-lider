// Atendimentos de exemplo do Suporte ao vivo, só no banco LOCAL, para ver a central do painel e o Suporte do líder cheios.
//
//   node scripts/dados-de-teste/suporte-local.mjs criar  -> cria duas pessoas fictícias da equipe (ninguém sabe a senha delas) e perto de
//        duzentos atendimentos já encerrados dos últimos quatro meses, com as conversas, as notas da equipe, as avaliações e o
//        registro para auditoria. A Juliana Rocha fica com dois em "Meus atendimentos".
//   node scripts/dados-de-teste/suporte-local.mjs fila   -> põe três líderes na fila agora e um conversando com a equipe, para ver a
//        mesa viva. Rode de novo quando quiser: os da vez anterior saem.
//   node scripts/dados-de-teste/suporte-local.mjs apagar -> desfaz tudo (também o que foi escrito depois nesses atendimentos).
//
// Precisa dos líderes do comunidade-local.mjs. O texto vai cifrado e cada passo entra na corrente do registro como no servidor
// (CifraDasMensagens.java e CorrenteDoRegistro.java): "Conferir" no painel confirma. O que foi criado fica anotado em
// suporte-local.json, nesta pasta e fora do git.
import { spawnSync } from 'node:child_process';
import { createCipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A mesma do servidor (EquipeDoSuporte.SAUDACAO). */
const SAUDACAO = 'Oi, {nome}! Sou {atendente}, do suporte. Já estou lendo a sua mensagem.';
const PASTA = dirname(fileURLToPath(import.meta.url));
const ESTADO = join(PASTA, 'suporte-local.json');
const ENV = join(PASTA, '..', '..', 'backend', '.env');
const PSQL = process.env.PSQL ?? 'C:/Program Files/PostgreSQL/18/bin/psql.exe';
const FUSO = 'America/Sao_Paulo';

const JULIANA = 'juliana.rocha@exemplo.com';
const EQUIPE = [
  { nome: 'Larissa Campos', email: 'larissa.campos@exemplo.com', visto: 'Larissa' },
  { nome: 'Otávio Reis', email: 'otavio.reis@exemplo.com', visto: 'Otávio' },
];
const DIAS = 120;
/** Os feriados em que o Suporte não abre. */
const FERIADOS = ['2026-09-07', '2026-10-12', '2026-11-02', '2026-11-20', '2026-12-25', '2027-01-01'];

// ------------------------------------------------------------------ o banco, a cifra e a sorte

function sql(texto) {
  const r = spawnSync(
    PSQL,
    ['-h', 'localhost', '-U', 'postgres', '-d', 'diagnostico_lider', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'],
    { input: `set client_encoding = 'UTF8';\n${texto}`, env: { ...process.env, PGPASSWORD: 'root' }, encoding: 'utf8', maxBuffer: 64e6 },
  );
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}
const linhas = (texto) => JSON.parse(sql(`select coalesce(json_agg(x), '[]') from (${texto}) x`));
const t = (v) => (v == null ? 'null' : `'${String(v).replaceAll("'", "''")}'`);
const b = (v) => (v == null ? 'null' : `'\\x${v.toString('hex')}'::bytea`);
const n = (v) => (v == null ? 'null' : String(v));
/** A data como o Java a escreve (sem os milésimos, que são sempre zero): a marca do registro usa este texto. */
const iso = (data) => data.toISOString().replace('.000Z', 'Z');
const em = (data) => (data == null ? 'null' : `'${iso(data)}'::timestamptz`);

function chaveDasMensagens() {
  const linha = readFileSync(ENV, 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith('MENSAGENS_CHAVE='));
  const chave = Buffer.from((linha ?? '').slice('MENSAGENS_CHAVE='.length).trim(), 'base64');
  if (chave.length !== 32) throw new Error('Falta a MENSAGENS_CHAVE (32 bytes em base64) no backend/.env.');
  return chave;
}
let chave;
function cifrar(texto, contexto) {
  const vetor = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', chave, vetor, { authTagLength: 16 });
  cifra.setAAD(Buffer.from(contexto, 'utf8'));
  return Buffer.concat([Buffer.from([1]), vetor, cifra.update(texto, 'utf8'), cifra.final(), cifra.getAuthTag()]);
}

/** Sempre a mesma sorte: rodar de novo cria os mesmos atendimentos, nas datas de agora. */
let semente = 20261224;
function sorte() {
  semente = (semente + 0x6d2b79f5) | 0;
  let x = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}
const um = (lista) => lista[Math.floor(sorte() * lista.length)];
const entre = (a, z) => Math.round(a + sorte() * (z - a));
function pesado(pares) {
  let x = sorte() * pares.reduce((soma, [, peso]) => soma + peso, 0);
  for (const [valor, peso] of pares) if ((x -= peso) < 0) return valor;
  return pares.at(-1)[0];
}
/** Um tempo que quase sempre é curto e às vezes demora (log-normal). */
const demora = (meio, espalha) =>
  Math.round(meio * Math.exp(espalha * Math.sqrt(-2 * Math.log(1 - sorte())) * Math.cos(2 * Math.PI * sorte())));

// ------------------------------------------------------------------ as datas

const agora = new Date(Math.floor(Date.now() / 1000) * 1000);
const mais = (data, segundos) => new Date(data.getTime() + segundos * 1000);
const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO });
const HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const diaDe = (data) => DIA.format(data);
const em1 = (dia, hora, minuto = 0, segundo = 0) =>
  new Date(`${dia}T${[hora, minuto, segundo].map((x) => String(x).padStart(2, '0')).join(':')}-03:00`);
const semana = (dia) => new Date(`${dia}T12:00:00Z`).getUTCDay();
const abre = (dia) => semana(dia) > 0 && semana(dia) < 6 && !FERIADOS.includes(dia);
const aberto = (data) => {
  const h = Number(HORA.format(data).slice(0, 2));
  return abre(diaDe(data)) && h >= 9 && h < 18;
};
/** Quando a equipe volta: o recado é lido neste começo de expediente. */
function proximaAbertura(data) {
  let dia = diaDe(data);
  if (!abre(dia) || Number(HORA.format(data).slice(0, 2)) >= 9) {
    do dia = diaDe(mais(em1(dia, 12), 86_400));
    while (!abre(dia));
  }
  return em1(dia, 9);
}
function tempo(segundos) {
  const m = Math.round(segundos / 60);
  if (m < 1) return 'menos de 1 minuto';
  if (m < 60) return m === 1 ? '1 minuto' : `${m} minutos`;
  const h = Math.floor(m / 60);
  const resto = m % 60;
  return (h === 1 ? '1 hora' : `${h} horas`) + (resto ? ` e ${resto === 1 ? '1 minuto' : `${resto} minutos`}` : '');
}

// ------------------------------------------------------------------ um atendimento, passo a passo, como o servidor grava

const sha = (texto) => createHash('sha256').update(texto, 'utf8').digest();
const FINS = {
  RESOLVIDO: 'resolvido',
  NAO_RESOLVIDO: 'não resolvido',
  INATIVIDADE: 'sem resposta do líder',
  DESISTENCIA: 'saiu da fila',
};
const RESOLVEU = { SIM: 'sim', EM_PARTE: 'em parte', NAO: 'não' };

class Exemplo {
  constructor(id, lider, { assunto, app, aparelho, onde, recado, quando, prometido, posicao = 1 }) {
    Object.assign(this, { id, lider, assunto, app, aparelho, onde, recado: !!recado, naHora: !recado, abertoEm: quando, prometidoAte: prometido?.ate ?? null });
    this.sal = randomBytes(32);
    this.mensagens = [];
    this.registro = [];
    this.notas = [];
    this.avaliacoes = [];
    this.reaberturas = 0;
    this.conversa = 0;
    this.situacao = 'NA_FILA';
    this.naFilaDesde = quando;
    this.esperandoDesde = quando;
    this.versao = 1;
    const conta = recado ? 'recado, com o Suporte fechado' : `posição ${posicao}; ${prometido ? `a tela disse ${prometido.frase}` : 'ninguém disponível'}`;
    this.anotar('ABRIU', 'LIDER', null, `${app ? 'app' : 'site'}; ${conta}`, quando);
  }

  anotar(tipo, quem, usuario, detalhe, quando, mensagem = null, marca = null) {
    const seq = this.registro.length + 1;
    const anterior = this.registro.at(-1)?.esta ?? null;
    const esta = sha(
      ['suporte-1', this.id, seq, iso(quando), tipo, quem, usuario ?? '', mensagem ?? '', marca?.toString('hex') ?? '', detalhe ?? '', anterior?.toString('hex') ?? ''].join('\n'),
    );
    this.registro.push({ seq, quando, tipo, quem, usuario, mensagem, marca, detalhe, anterior, esta });
  }

  linha(autor, pessoa, tipo, quando, { texto = null, aviso = null, nome = pessoa?.visto ?? null }) {
    const seq = this.mensagens.length + 1;
    this.mensagens.push({ seq, autor, usuario: autor === 'EQUIPE' ? pessoa.id : null, nome, tipo, texto, aviso, quando });
    if (tipo === 'TEXTO') {
      const marca = createHmac('sha256', this.sal).update(`${seq}\n${autor}\n${texto}`, 'utf8').digest();
      this.anotar('TEXTO', autor, autor === 'EQUIPE' ? pessoa.id : null, null, quando, seq, marca);
    }
  }

  /** O tempo de conversa cresce a cada palavra; um silêncio conta até 10 minutos (RegrasDoSuporte.SILENCIO_QUE_CONTA). */
  palavra(quando) {
    if (this.situacao !== 'EM_ATENDIMENTO') return;
    const antes = Math.max(this.desde, this.ultimaDoLider ?? 0, this.ultimaDaEquipe ?? 0);
    this.conversa += Math.min(600, Math.round((quando - antes) / 1000));
  }

  lider_(texto, quando) {
    this.palavra(quando);
    this.linha('LIDER', null, 'TEXTO', quando, { texto });
    this.ultimaDoLider = quando;
    this.esperandoDesde ??= quando;
  }

  assumir(pessoa, quando, espera) {
    const primeira = !this.assumidoEm;
    Object.assign(this, { situacao: 'EM_ATENDIMENTO', atendente: pessoa, desde: quando });
    if (primeira) Object.assign(this, { assumidoEm: quando, espera, contaCerta: this.prometidoAte ? quando <= this.prometidoAte : null });
    this.anotar('ASSUMIU', 'EQUIPE', pessoa.id, primeira ? `esperou ${tempo(espera)}` : null, quando);
    this.linha('EQUIPE', pessoa, 'AVISO', quando, { aviso: primeira ? 'ENTROU' : 'TROCOU' });
  }

  equipe(texto, quando, resposta) {
    this.palavra(quando);
    this.linha('EQUIPE', this.atendente, 'TEXTO', quando, { texto });
    this.ultimaDaEquipe = quando;
    this.esperandoDesde = null;
    if (!this.primeiraResposta) Object.assign(this, { primeiraResposta: quando, resposta });
  }

  nota(texto, quando) {
    this.notas.push({ pessoa: this.atendente, texto, quando });
    this.anotar('NOTA', 'EQUIPE', this.atendente.id, null, quando);
  }

  encerrar(fim, quem, quando) {
    if (!this.assumidoEm && this.prometidoAte && quando > this.prometidoAte) this.contaCerta = false;
    this.linha(quem, quem === 'EQUIPE' ? this.atendente : null, 'AVISO', quando, { aviso: fim });
    Object.assign(this, { situacao: 'ENCERRADO', fim, encerradoEm: quando, encerradoPor: quem, desde: null, esperandoDesde: null });
    this.encerradoPorId = quem === 'EQUIPE' ? this.atendente.id : null;
    this.anotar('ENCERROU', quem, this.encerradoPorId, FINS[fim], quando);
  }

  avaliar(nota, resolveu, comentario, quando, visto) {
    this.avaliacoes.push({ numero: this.reaberturas, atendente: this.atendente.id, nota, resolveu, comentario, quando, visto });
    const partes = [`nota ${nota}`, `resolveu: ${RESOLVEU[resolveu]}`];
    if (comentario) partes.push('escreveu um comentário');
    this.anotar('AVALIOU', 'LIDER', null, partes.join('; '), quando);
  }

  /** A equipe volta a falar com quem já saiu. */
  retomar(quando) {
    Object.assign(this, { situacao: 'EM_ATENDIMENTO', desde: quando, ultimaDaEquipe: quando, reabertoEm: quando, fim: null, encerradoEm: null, encerradoPor: null, encerradoPorId: null });
    this.reaberturas++;
    this.anotar('REABRIU', 'EQUIPE', this.atendente.id, null, quando);
    this.linha('EQUIPE', this.atendente, 'AVISO', quando, { aviso: 'CONTINUOU' });
  }

  gravar() {
    const { id, lider: l, atendente: a, onde } = this;
    const s = [];
    s.push(`insert into suporte_atendimento (id, conta_id, nome, chave, situacao, recado, assunto_id, assunto, origem, aparelho, versao_do_app, onde, conteudo,
        aula, segundos, aberto_em, na_fila_desde, prometido_ate, atendente_id, preferido_id, assumido_em, com_atendente_desde, primeira_resposta_em,
        ultima_do_lider_em, ultima_da_equipe_em, esperando_desde, ultima_seq, versao, lida_pelo_lider, lida_pela_equipe, encerrado_em, encerrado_por,
        encerrado_por_id, fim, reaberturas, reaberto_em, espera, resposta, conversa, na_hora, conta_certa, sal, registro_seq, registro_marca)
      overriding system value values (${id}, ${l.id}, ${t(l.nome)}, ${t(randomUUID())}, '${this.situacao}', ${this.recado}, ${n(this.assunto?.id)}, ${t(this.assunto?.nome)},
        '${this.app ? 'APP' : 'SITE'}', ${t(this.aparelho)}, ${this.app ? "'1.1.0'" : 'null'}, ${t(onde?.texto)}, ${t(onde?.conteudo)}, ${t(onde?.aula)}, ${n(onde?.segundos)},
        ${em(this.abertoEm)}, ${em(this.naFilaDesde)}, ${em(this.prometidoAte)}, ${n(this.situacao === 'NA_FILA' ? null : a?.id)}, ${n(this.preferido)}, ${em(this.assumidoEm)},
        ${em(this.desde)}, ${em(this.primeiraResposta)}, ${em(this.ultimaDoLider)}, ${em(this.ultimaDaEquipe)}, ${em(this.esperandoDesde)}, ${this.mensagens.length},
        ${this.mensagens.length + 1}, ${this.mensagens.length}, ${this.situacao === 'NA_FILA' ? 0 : this.mensagens.length}, ${em(this.encerradoEm)}, ${t(this.encerradoPor)},
        ${n(this.encerradoPorId)}, ${t(this.fim)}, ${this.reaberturas}, ${em(this.reabertoEm)}, ${n(this.espera)}, ${n(this.resposta)}, ${this.conversa},
        ${this.naHora}, ${n(this.contaCerta)}, ${b(this.sal)},
        ${this.registro.length}, ${b(this.registro.at(-1).esta)});`);
    s.push(`insert into suporte_mensagem (atendimento_id, seq, chave, autor, usuario_id, autor_nome, tipo, texto, aviso, criada_em) values
      ${this.mensagens.map((m) => `(${id}, ${m.seq}, ${t(randomUUID())}, '${m.autor}', ${n(m.usuario)}, ${t(m.nome)}, '${m.tipo}', ${m.texto == null ? 'null' : b(cifrar(m.texto, `suporte:${id}:${m.seq}`))}, ${t(m.aviso)}, ${em(m.quando)})`).join(',\n')};`);
    s.push(`insert into suporte_registro (corrente, seq, quando, tipo, quem, usuario_id, mensagem_seq, marca, detalhe, anterior, esta) values
      ${this.registro.map((r) => `(${id}, ${r.seq}, ${em(r.quando)}, '${r.tipo}', '${r.quem}', ${n(r.usuario)}, ${n(r.mensagem)}, ${b(r.marca)}, ${t(r.detalhe)}, ${b(r.anterior)}, ${b(r.esta)})`).join(',\n')};`);
    for (const v of this.avaliacoes) {
      s.push(`insert into suporte_avaliacao (atendimento_id, numero, atendente_id, nota, resolveu, comentario, criada_em, mudada_em, vista_em, vista_por) values
        (${id}, ${v.numero}, ${v.atendente}, ${v.nota}, '${v.resolveu}', ${v.comentario ? b(cifrar(v.comentario, `suporte-avaliacao:${id}:${v.numero}`)) : 'null'},
        ${em(v.quando)}, ${em(v.quando)}, ${v.visto ? em(mais(v.quando, 7200)) : 'null'}, ${v.visto ? t(v.visto) : 'null'});`);
    }
    for (const x of this.notas) {
      const nota = notasLivres.shift();
      s.push(`insert into suporte_nota (id, atendimento_id, usuario_id, autor_nome, texto, criada_em) overriding system value values
        (${nota}, ${id}, ${x.pessoa.id}, ${t(x.pessoa.visto)}, ${b(cifrar(x.texto, `suporte-nota:${id}:${nota}`))}, ${em(x.quando)});`);
    }
    return s.join('\n');
  }
}
let notasLivres = [];

// ------------------------------------------------------------------ as conversas de exemplo

/**
 * L: o líder. E: a equipe. N: uma nota só da equipe. {nome}: o primeiro nome do líder. notas: as que os líderes dão; resolveu: o que
 * respondem; depois: a conversa que continua dias mais tarde. peso: quantas vezes aparece.
 */
const CONVERSAS = [
  {
    assunto: 'Aulas e vídeos', aula: ['destrave-sua-carreira', 3], peso: 9, notas: [10, 10, 9, 9, 8], elogios: ['Respondeu rápido e já sabia qual era a aula.', 'Resolveu em poucos minutos.'],
    falas: [
      ['L', 'Oi! O vídeo trava toda hora. Carrega um pouco e para de novo.'],
      ['E', 'Oi, {nome}! Vi aqui que você está na aula 3. Acontece em outras aulas também?'],
      ['L', 'Só testei nessa. Estou no 4G'],
      ['E', 'Faz um teste para mim: passa para o wi-fi e abre a mesma aula. Ela continua de onde parou.'],
      ['L', 'No wi-fi foi direto, sem travar'],
      ['E', 'Então era a conexão. Se acontecer de novo no wi-fi, me chama por aqui que eu olho com calma.'],
      ['L', 'Perfeito, valeu!'],
    ],
  },
  {
    assunto: 'Aulas e vídeos', aula: ['conversas-dificeis', 2], peso: 5, notas: [10, 9, 9, 8, 7],
    falas: [
      ['L', 'Assisti até o final e a aula não ficou marcada como concluída'],
      ['E', 'Oi, {nome}! Você passou para a próxima antes de o vídeo acabar?'],
      ['L', 'Acho que sim, pulei uns segundos no fim'],
      ['E', 'É isso. Volta nela e deixa rodar o último minuto, por favor.'],
      ['L', 'Agora marcou. E a próxima já apareceu'],
      ['E', 'Boa! O resto do seu progresso está certo aqui.'],
    ],
  },
  {
    assunto: 'Aulas e vídeos', aula: ['conversas-dificeis', 2], peso: 4, fim: 'NAO_RESOLVIDO', notas: [7, 6, 8, 6, 7], resolveu: ['EM_PARTE', 'EM_PARTE', 'NAO'],
    criticas: ['O atendimento foi ótimo, mas a legenda faz falta.', 'Assisto no trabalho, sem fone. Sem legenda não dá.'],
    falas: [
      ['L', 'As aulas têm legenda? Não acho o botão'],
      ['E', 'Oi, {nome}! Algumas têm, e o botão fica ao lado do som. A que você está vendo ainda não tem.'],
      ['L', 'Que pena. Às vezes assisto no trabalho, sem fone'],
      ['E', 'Faz sentido. Deixei o seu pedido, com esse motivo, para quem cuida dos vídeos.'],
      ['N', 'Pedido de legenda nesta aula. Já é a terceira pessoa neste mês.'],
      ['L', 'Valeu por anotar'],
    ],
  },
  {
    assunto: 'Aulas e vídeos', peso: 5, notas: [10, 10, 9], elogios: ['Direto ao ponto.', 'Achei na hora.'],
    falas: [
      ['L', 'Onde eu baixo o material de apoio?'],
      ['E', 'Oi, {nome}! Na página do conteúdo, desça até Materiais de apoio e toque no arquivo.'],
      ['L', 'Achei! Estava procurando dentro do vídeo'],
      ['E', 'Muita gente procura lá também. Vou passar essa ideia para a equipe.'],
    ],
  },
  {
    assunto: 'Aulas e vídeos', aula: ['visibilidade-sem-vaidade', 1], peso: 5, notas: [10, 10, 9],
    falas: [
      ['L', 'Comecei a aula no computador e quero terminar no celular. Perco o que já vi?'],
      ['E', 'Oi, {nome}! Não perde. Entre no app com a mesma conta e procure Continuar assistindo, no Início.'],
      ['L', 'Apareceu certinho, no mesmo minuto'],
      ['E', 'Isso! Boa aula.'],
    ],
  },
  {
    assunto: 'Aulas e vídeos', aula: ['agenda-de-lider', 1], peso: 4, notas: [8, 9, 9, 10],
    falas: [
      ['L', 'O som da aula está muito baixo no celular, mesmo com o volume no máximo'],
      ['E', 'Oi, {nome}! Testei a aula agora e o som está normal por aqui. Outros vídeos também ficam baixos no seu celular?'],
      ['L', 'Testei outro e está igual. Acho que é o meu aparelho mesmo'],
      ['E', 'Pode ser. Com fone costuma melhorar.'],
      ['L', 'Com fone ficou ótimo, valeu'],
    ],
  },
  {
    assunto: 'Acesso e conta', peso: 4, notas: [9, 9, 10, 8], elogios: ['Gostei de confirmarem quem eu era antes de mudar.'],
    falas: [
      ['L', 'Mudei de empresa e perdi o e-mail antigo. Como troco o e-mail da minha conta?'],
      ['E', 'Oi, {nome}! Por segurança, preciso confirmar umas coisas antes. Qual foi o último conteúdo que você concluiu?'],
      ['L', 'Destrave a sua carreira, terminei na semana passada'],
      ['E', 'Confere! Qual é o e-mail novo? Só nunca mande a senha: nós não pedimos.'],
      ['L', 'Mandei agora'],
      ['N', 'Confirmei a identidade pelo último conteúdo e pelo pedido da Loja antes de passar para a troca.'],
      ['E', 'Recebi. Chega uma confirmação no endereço novo: é só tocar no botão.'],
      ['L', 'Chegou e confirmei. Já entrei com ele'],
    ],
  },
  {
    assunto: 'Acesso e conta', peso: 5, notas: [10, 9, 10], elogios: ['Ideia simples que resolveu.'],
    falas: [
      ['L', 'Não consigo colocar a minha foto, diz que o arquivo é grande demais'],
      ['E', 'Oi, {nome}! É uma foto da câmera?'],
      ['L', 'É, tem 24 MB'],
      ['E', 'Tire um print da foto e use o print: fica leve, e no perfil a qualidade continua boa.'],
      ['L', 'Deu certo! Nem pensei nisso'],
    ],
  },
  {
    assunto: 'Acesso e conta', peso: 4, notas: [9, 10, 9],
    falas: [
      ['L', 'Estou recebendo muitos avisos no celular. Como diminuo?'],
      ['E', 'Oi, {nome}! Em Avisos e e-mails você escolhe um por um. Quais incomodam mais?'],
      ['L', 'Os da comunidade'],
      ['E', 'Então desligue só Comunidade. Os dos seus estudos continuam.'],
      ['L', 'Feito. Bem melhor assim'],
    ],
  },
  {
    assunto: 'Acesso e conta', peso: 5, fim: 'INATIVIDADE', notas: [],
    falas: [
      ['L', 'Minha senha parou de funcionar no tablet'],
      ['E', 'Oi, {nome}! No celular ou no computador ela funciona?'],
    ],
  },
  {
    assunto: 'Certificados', peso: 7, notas: [10, 10, 9, 10], elogios: ['Já mandei o certificado certo para o RH.', 'Resolvi na hora, e ainda explicaram o código.'],
    falas: [
      ['L', 'O meu certificado saiu sem o sobrenome'],
      ['E', 'Oi, {nome}! Dá para corrigir: em Minha jornada, Certificados, toque em Corrigir. O nome muda em todos os que você já tem.'],
      ['L', 'Corrigi. Preciso baixar de novo?'],
      ['E', 'Precisa: o arquivo novo já sai com o nome completo. O código de verificação continua o mesmo.'],
      ['L', 'Perfeito, já enviei para o RH'],
    ],
  },
  {
    assunto: 'Certificados', peso: 6, notas: [10, 9, 10, 9], elogios: ['Explicou o que faltava sem me fazer sentir culpa.'],
    falas: [
      ['L', 'Terminei o conteúdo inteiro e o certificado não apareceu'],
      ['E', 'Oi, {nome}! As aulas estão completas, mas a avaliação do módulo 2 ficou com 6,0. O certificado sai com 7,0 ou mais em cada módulo.'],
      ['L', 'Não sabia que precisava. Posso refazer?'],
      ['E', 'Pode, quando quiser. Vale a sua melhor nota.'],
      ['L', 'Refiz e tirei 9! Já apareceu aqui'],
      ['E', 'Que bom, {nome}! Parabéns pelo certificado.'],
    ],
  },
  {
    assunto: 'Certificados', peso: 3, notas: [9, 10],
    falas: [
      ['L', 'O RH pediu para validar o meu certificado. Como eles fazem?'],
      ['E', 'Oi, {nome}! No rodapé tem um código. Na página de verificação, eles digitam o código e veem o seu nome, o conteúdo e a data.'],
      ['L', 'Precisa de login?'],
      ['E', 'Não precisa.'],
      ['L', 'Ótimo, vou mandar para eles'],
    ],
  },
  {
    assunto: 'Loja e créditos', peso: 5, notas: [8, 9, 7, 9], criticas: ['Podiam ter me avisado antes que faltava o endereço.'],
    falas: [
      ['L', 'Fiz um pedido na Loja faz três dias e ele continua aguardando'],
      ['E', 'Oi, {nome}! Achei o seu pedido. Falta o complemento do endereço para ele seguir. Pode me dizer por aqui?'],
      ['L', 'Sala 4, segundo andar'],
      ['E', 'Anotei no pedido. Agora ele segue, e você recebe um aviso a cada passo.'],
      ['L', 'Certo, fico de olho'],
    ],
  },
  {
    assunto: 'Loja e créditos', peso: 5, notas: [7, 8, 6, 9], resolveu: ['SIM', 'SIM', 'EM_PARTE'], criticas: ['Entendi, mas a regra podia estar mais clara na Loja.'],
    falas: [
      ['L', 'Concluí uma aula ontem e os meus créditos não mudaram'],
      ['E', 'Oi, {nome}! Cada 10 pontos viram 1 crédito. Você ganhou 5 ontem, então faltam 5 para o próximo.'],
      ['L', 'Achei que cada aula valia um crédito'],
      ['E', 'Entendo. No Ranking, em Como funciona, está tudo o que vale ponto.'],
      ['L', 'Vou olhar'],
    ],
  },
  {
    assunto: 'Loja e créditos', peso: 4, notas: [10, 10, 9], elogios: ['Salvou o meu pedido!'],
    falas: [
      ['L', 'Escolhi o tamanho errado da camiseta. Dá para mudar?'],
      ['E', 'Oi, {nome}! Dá, porque o pedido ainda não saiu. Qual é o certo?'],
      ['L', 'G'],
      ['E', 'Mudei para G. Confere em Meus pedidos?'],
      ['L', 'Está certo agora. Salvou!'],
    ],
  },
  {
    assunto: 'Loja e créditos', peso: 3, notas: [4, 5, 3, 6], resolveu: ['EM_PARTE', 'NAO', 'EM_PARTE'], criticas: ['Resolveram, mas só depois de eu reclamar duas vezes.', 'Demorou demais para alguém olhar.'],
    falas: [
      ['L', 'O caderno que pedi na Loja chegou amassado'],
      ['E', 'Oi, {nome}! Sinto muito por isso. Você consegue mandar uma foto?'],
      ['L', 'Já mandei por e-mail na semana passada e ninguém respondeu'],
      ['E', 'Você tem razão, e a falha foi nossa. Vou pedir o envio de outro agora.'],
      ['N', 'Pedi o reenvio do caderno. O e-mail da pessoa ficou sem resposta por seis dias.'],
      ['L', 'Tá bom'],
    ],
  },
  {
    assunto: 'Comunidade e mensagens', peso: 5, notas: [10, 9, 10],
    falas: [
      ['L', 'Não quero receber mensagens de quem eu não conheço'],
      ['E', 'Oi, {nome}! Você desliga nos ajustes das Mensagens, quando quiser.'],
      ['L', 'E se eu quiser ligar de novo?'],
      ['E', 'Liga no mesmo lugar, e as suas conversas voltam como estavam.'],
      ['L', 'Perfeito, já desliguei'],
    ],
  },
  {
    assunto: 'Comunidade e mensagens', peso: 4, notas: [9, 8, 10],
    falas: [
      ['L', 'Como mudo a frase que aparece no meu perfil da comunidade?'],
      ['E', 'Oi, {nome}! Na Comunidade, toque na sua foto e depois em Editar.'],
      ['L', 'Achei, valeu!'],
      ['E', 'Eu que agradeço. Adorei a frase nova.'],
    ],
  },
  {
    assunto: 'Comunidade e mensagens', peso: 2, fim: 'NAO_RESOLVIDO', notas: [3, 5, 2], resolveu: ['NAO', 'NAO', 'EM_PARTE'], criticas: ['Queria uma resposta mais firme.'],
    falas: [
      ['L', 'Uma pessoa respondeu o meu post de um jeito grosseiro'],
      ['E', 'Oi, {nome}! Sinto muito que isso tenha acontecido. Você já denunciou a resposta?'],
      ['L', 'Denunciei ontem, mas continua lá'],
      ['E', 'A denúncia está com quem cuida da comunidade. Vou pedir prioridade agora.'],
      ['N', 'Pedi prioridade na denúncia. Vale escrever para a pessoa quando a decisão sair.'],
      ['L', 'Ok, fico esperando'],
    ],
  },
  {
    assunto: 'Outro assunto', peso: 5, notas: [9, 10, 9],
    falas: [
      ['L', 'Vocês vão lançar algo sobre gestão de conflitos?'],
      ['E', 'Oi, {nome}! Hoje temos Conversas difíceis, que passa por isso. Quer que eu deixe a sua sugestão com a equipe de conteúdo?'],
      ['L', 'Quero, sim. De preferência com exemplos de operação'],
      ['E', 'Anotei com o exemplo. Que bom que você contou!'],
    ],
  },
  {
    assunto: 'Outro assunto', app: true, peso: 3, fim: 'NAO_RESOLVIDO', notas: [8, 7, 7], resolveu: ['EM_PARTE', 'NAO', 'EM_PARTE'],
    falas: [
      ['L', 'O app fecha sozinho quando eu abro o ranking'],
      ['E', 'Oi, {nome}! O modelo do seu celular já veio com o pedido. Isso começou hoje?'],
      ['L', 'Desde ontem, depois que o celular atualizou'],
      ['E', 'Vou passar para a equipe técnica e te aviso por aqui quando houver uma correção.'],
      ['N', 'Fecha ao abrir o ranking depois da atualização do Android. Mandei para a equipe técnica.'],
      ['L', 'Combinado'],
    ],
    depois: {
      dias: 4, notas: [10, 10, 9], elogios: ['Voltaram para me avisar. Nunca vi isso em lugar nenhum.'],
      falas: [
        ['E', 'Oi, {nome}! A versão nova saiu hoje e corrige isso. Atualiza e me conta?'],
        ['L', 'Atualizei e parou de fechar. Que atenção!'],
        ['E', 'Que bom! Valeu por avisar a gente.'],
      ],
    },
  },
  { assunto: 'Outro assunto', peso: 4, fim: 'DESISTENCIA', notas: [], falas: [['L', 'Deixa, já consegui aqui. Valeu!']] },
  { assunto: 'Aulas e vídeos', peso: 3, fim: 'DESISTENCIA', notas: [], falas: [['L', 'Bom dia, o vídeo não abre'], ['L', 'Abriu agora, era a minha internet']] },
];

const NO_CELULAR = ['Galaxy S24, Android 16', 'Moto G84, Android 15', 'Galaxy A55, Android 16', 'Redmi Note 13, Android 15', 'Galaxy Tab S6 Lite, Android 14'];
const NO_SITE = ['Chrome no Windows', 'Chrome no Windows', 'Safari no iPhone', 'Chrome no Android', 'Edge no Windows', 'Safari no Mac'];
const FAIXAS = [
  { teto: 2, frase: 'menos de 2 minutos' },
  { teto: 5, frase: 'de 2 a 5 minutos' },
  { teto: 10, frase: 'de 5 a 10 minutos' },
  { teto: 15, frase: 'de 10 a 15 minutos' },
];

// ------------------------------------------------------------------ o que já existe no banco

let assuntos;
let aulas;
function carregar() {
  chave = chaveDasMensagens();
  assuntos = new Map(linhas('select id, nome from suporte_assunto').map((a) => [a.nome, a]));
  aulas = new Map();
  for (const a of linhas(`
      select c.slug, c.nome, 'a' || a.id as aula, a.nome as da_aula, count(*) over (partition by c.id) as quantas,
             row_number() over (partition by c.id order by m.ordem, a.ordem) as posicao
        from conteudo c join conteudo_modulo m on m.conteudo_id = c.id join conteudo_aula a on a.modulo_id = m.id where c.estado = 'PUBLICADO'`)) {
    const texto = a.quantas === 1 ? a.nome : `${a.nome}, aula ${a.posicao}: ${a.da_aula}`;
    aulas.set(`${a.slug}:${a.posicao}`, { conteudo: a.slug, aula: a.aula, texto: texto.slice(0, 120) });
  }
  return linhas(`select id, nome, email from portal_conta c where c.email like '%@exemplo.com' and c.ativa
      and not exists (select 1 from mentor_acesso m where lower(m.email) = lower(c.email)) order by c.id`);
}
function reservar(tabela, quantos) {
  if (!quantos) return [];
  return sql(`select nextval(pg_get_serial_sequence('${tabela}', 'id')) from generate_series(1, ${quantos})`).split('\n').map(Number);
}
const lerEstado = () => (existsSync(ESTADO) ? JSON.parse(readFileSync(ESTADO, 'utf8')) : { atendimentos: [], fila: [], usuarios: [] });
const guardarEstado = (e) => writeFileSync(ESTADO, JSON.stringify(e));

/** As duas pessoas da equipe. O hash é um texto sorteado: não existe senha que entre com ele. */
function daEquipe(estado) {
  for (const p of EQUIPE) {
    const jaTem = linhas(`select id from usuario where email = ${t(p.email)}`)[0];
    if (!jaTem) {
      const hash = `$2a$10$${randomBytes(40).toString('base64').replace(/[^A-Za-z0-9]/g, 'x').slice(0, 53)}`;
      sql(`insert into usuario (nome, email, senha_hash) values (${t(p.nome)}, ${t(p.email)}, ${t(hash)})`);
    }
    p.id = linhas(`select id from usuario where email = ${t(p.email)}`)[0].id;
    sql(`insert into suporte_atendente (usuario_id, atende, nome, saudacao, situacao, situacao_em) values (${p.id}, true, ${t(p.visto)}, ${t(SAUDACAO)}, 'FORA', now()) on conflict (usuario_id) do nothing`);
    if (!estado.usuarios.includes(p.id)) estado.usuarios.push(p.id);
  }
  guardarEstado(estado);
}

// ------------------------------------------------------------------ montar

const primeiro = (nome) => nome.split(' ')[0];

/** Uma conversa inteira que começou em "quando". Nulo: ainda estaria acontecendo. */
function montar(id, lider, c, quando, { app, visto = true, avalia = sorte() < 0.6 } = {}) {
  const recado = !aberto(quando);
  const pelaTela = app ?? c.app ?? sorte() < 0.62;
  const espera = Math.min(1700, demora(recado ? 1500 : 100, recado ? 0.6 : 0.85));
  const certa = sorte() < 0.88;
  const faixa = FAIXAS.find((f) => (certa ? f.teto * 60 >= espera : f.teto * 60 >= espera / 3)) ?? FAIXAS.at(-1);
  const onde = c.aula ? { ...aulas.get(c.aula.join(':')), segundos: entre(20, 540) } : null;
  const a = new Exemplo(id, lider, {
    assunto: assuntos.get(c.assunto), app: pelaTela, aparelho: um(pelaTela ? NO_CELULAR : NO_SITE), onde: onde?.conteudo ? onde : null, recado, quando,
    prometido: recado ? null : { frase: faixa.frase, ate: mais(quando, faixa.teto * 60) }, posicao: espera > 240 ? entre(2, 4) : 1,
  });
  const dizer = (texto) => texto.replaceAll('{nome}', primeiro(lider.nome));
  let relogio = mais(quando, 1);
  a.lider_(dizer(c.falas[0][1]), relogio);
  if (c.fim === 'DESISTENCIA') {
    for (const [, texto] of c.falas.slice(1)) a.lider_(dizer(texto), (relogio = mais(relogio, entre(60, 140))));
    a.encerrar('DESISTENCIA', 'LIDER', mais(relogio, 15));
    return a.encerradoEm < agora ? a : null;
  }
  const comeco = recado ? proximaAbertura(quando) : quando;
  relogio = mais(comeco, espera);
  a.assumir(um(EQUIPE), relogio, espera);
  const falar = (falas) => {
    for (const [quem, texto] of falas) {
      if (quem === 'N') a.nota(dizer(texto), (relogio = mais(relogio, entre(15, 40))));
      else if (quem === 'E') {
        relogio = mais(relogio, demora(12 + texto.length * 0.35, 0.35));
        a.equipe(dizer(texto), relogio, Math.round((relogio - comeco) / 1000));
      } else a.lider_(dizer(texto), (relogio = mais(relogio, demora(recado ? 160 : 45, 0.7))));
    }
  };
  falar(c.falas.slice(1));
  const terminar = (fim) => {
    if (fim === 'INATIVIDADE') {
      relogio = mais(relogio, entre(620, 1500));
      const [h, m] = HORA.format(mais(relogio, 359)).split(':').map(Number);
      const hora = `${h < 2 ? 'à' : 'às'}\u00a0${h}h${m ? String(m).padStart(2, '0') : ''}`;
      a.anotar('AVISOU', 'EQUIPE', a.atendente.id, `encerra ${hora}`, relogio);
      a.linha('EQUIPE', a.atendente, 'AVISO', relogio, { aviso: 'VAI_ENCERRAR', nome: hora });
      a.encerrar(fim, 'SISTEMA', (relogio = mais(relogio, 359)));
    } else a.encerrar(fim, sorte() < 0.25 && fim === 'RESOLVIDO' ? 'LIDER' : 'EQUIPE', (relogio = mais(relogio, entre(20, 150))));
  };
  const avaliar = (x) => {
    const nota = um(x.notas);
    const resolveu = x.resolveu ? um(x.resolveu) : nota <= 6 ? 'EM_PARTE' : 'SIM';
    const frases = nota >= 9 ? x.elogios : x.criticas;
    const baixa = nota <= 6 || resolveu === 'NAO';
    a.avaliar(nota, resolveu, frases && sorte() < 0.55 ? um(frases) : null, mais(relogio, entre(15, 400)), baixa && visto ? um(EQUIPE).nome : null);
  };
  terminar(c.fim ?? 'RESOLVIDO');
  if (a.encerradoEm > agora) return null;
  if (c.notas.length && avalia) avaliar(c);
  if (c.depois) {
    const volta = mais(a.encerradoEm, c.depois.dias * 86_400);
    if (volta < mais(agora, -3600) && aberto(volta)) {
      relogio = volta;
      a.retomar(relogio);
      falar(c.depois.falas);
      terminar('RESOLVIDO');
      avaliar(c.depois);
    }
  }
  return mais(a.encerradoEm, 600) < agora ? a : null;
}

/** Quando os pedidos chegam: mais de manhã e no meio da tarde; à noite e no fim de semana, menos, e viram recado. */
const HORAS_UTEIS = [[7, 2], [8, 4], [9, 8], [10, 12], [11, 10], [12, 8], [13, 7], [14, 10], [15, 11], [16, 9], [17, 6], [18, 5], [19, 5], [20, 7], [21, 6], [22, 3], [23, 1]];
const HORAS_DO_DESCANSO = [[9, 2], [10, 4], [11, 4], [14, 3], [15, 3], [16, 3], [18, 3], [19, 4], [20, 5], [21, 4], [22, 2]];

function criar() {
  const estado = lerEstado();
  if (estado.atendimentos.length) return console.log('Os atendimentos de exemplo já existem. Para refazer: apagar e criar.');
  const lideres = carregar();
  if (lideres.length < 10) throw new Error('Faltam os líderes de exemplo: rode antes o comunidade-local.mjs.');
  daEquipe(estado);
  const juliana = lideres.find((l) => l.email === JULIANA);
  const outros = lideres.filter((l) => l !== juliana);

  const pedidos = [];
  for (let atras = DIAS; atras >= 0; atras--) {
    const dia = diaDe(mais(agora, -atras * 86_400));
    const util = abre(dia);
    const cresce = 0.35 + (0.65 * (DIAS - atras)) / DIAS;
    const quantos = Math.round((util ? 4.2 : 1.3) * cresce * (0.6 + sorte() * 0.8) * (semana(dia) === 1 ? 1.25 : 1));
    for (let i = 0; i < quantos; i++) pedidos.push(em1(dia, pesado(util ? HORAS_UTEIS : HORAS_DO_DESCANSO), entre(0, 59), entre(0, 59)));
  }
  const conversas = CONVERSAS.map((c) => [c, c.peso]);
  const daJuliana = juliana
    ? [
        [CONVERSAS.find((c) => c.assunto === 'Certificados'), diaDe(mais(agora, -23 * 86_400)), 10, 24],
        [CONVERSAS.find((c) => c.falas[0][1].startsWith('Comecei a aula no computador')), diaDe(mais(agora, -9 * 86_400)), 15, 8],
      ]
    : [];
  const quando = [
    ...pedidos.filter((d) => d < agora).map((d) => ({ d, quem: um(outros), c: pesado(conversas) })),
    ...daJuliana.map(([c, dia, h, m]) => ({ d: em1(dia, h, m), quem: juliana, c })),
  ].sort((x, y) => x.d - y.d);

  // Um líder não abre dois ao mesmo tempo: quem abriu há menos de cinco dias fica de fora da vez.
  const ultima = new Map();
  const escolhidos = quando.filter(({ d, quem }) => {
    if (ultima.has(quem.id) && d - ultima.get(quem.id) < 5 * 86_400_000 && quem !== juliana) return false;
    ultima.set(quem.id, d);
    return true;
  });
  const ids = reservar('suporte_atendimento', escolhidos.length);
  notasLivres = reservar('suporte_nota', escolhidos.length);
  const recentes = mais(agora, -12 * 86_400);
  const prontos = escolhidos.map(({ d, quem, c }, i) => montar(ids[i], quem, c, d, { visto: d < recentes, ...(quem === juliana && { avalia: true }) })).filter(Boolean);
  for (let i = 0; i < prontos.length; i += 40) {
    const lote = prontos.slice(i, i + 40);
    sql(`begin;\n${lote.map((a) => a.gravar()).join('\n')}\ncommit;`);
    estado.atendimentos.push(...lote.map((a) => a.id));
    guardarEstado(estado);
  }
  const notas = prontos.flatMap((a) => a.avaliacoes.slice(-1)).map((v) => v.nota);
  console.log(`${prontos.length} atendimentos encerrados, ${notas.length} avaliados (média ${(notas.reduce((x, y) => x + y, 0) / notas.length).toFixed(1).replace('.', ',')}), com ${EQUIPE.map((p) => p.nome).join(' e ')} na equipe.`);
}

// ------------------------------------------------------------------ a fila de agora

const NA_FILA = [
  { minutos: 6, assunto: 'Certificados', app: false, textos: ['Bom dia! Terminei o conteúdo e o certificado não apareceu.', 'Fiz a avaliação do módulo 3 agora há pouco'] },
  { minutos: 3, assunto: 'Aulas e vídeos', app: true, aula: ['destrave-sua-carreira', 3], textos: ['O vídeo desta aula para no mesmo ponto toda vez'] },
  { minutos: 1, assunto: 'Loja e créditos', app: true, textos: ['Oi! Dá para mudar o endereço de um pedido que já fiz?'] },
];

function fila() {
  const estado = lerEstado();
  const lideres = carregar().filter((l) => l.email !== JULIANA);
  daEquipe(estado);
  tirar(estado.fila);
  const ocupados = new Set(linhas("select conta_id as id from suporte_atendimento where situacao <> 'ENCERRADO' and conta_id is not null").map((x) => x.id));
  const livres = lideres.filter((l) => !ocupados.has(l.id));
  const g = linhas('select aberto_ate > now() as aberto, fechado_ate > now() as fechado from suporte_geral')[0];
  const abertoAgora = (aberto(agora) || g.aberto) && !g.fechado;
  const ids = reservar('suporte_atendimento', NA_FILA.length + 1);
  const feitos = NA_FILA.map((p, i) => {
    const quando = mais(agora, -p.minutos * 60);
    const onde = p.aula ? { ...aulas.get(p.aula.join(':')), segundos: 214 } : null;
    const a = new Exemplo(ids[i], livres.splice(Math.floor(sorte() * livres.length), 1)[0], {
      assunto: assuntos.get(p.assunto), app: p.app, aparelho: um(p.app ? NO_CELULAR : NO_SITE), onde: onde?.conteudo ? onde : null, recado: !abertoAgora, quando, posicao: i + 1,
    });
    p.textos.forEach((texto, j) => a.lider_(texto, mais(quando, 1 + j * 25)));
    return a;
  });
  // Uma conversa com a Larissa em que a vez é do líder: ela fica em "Com a equipe".
  const quando = mais(agora, -14 * 60);
  const lider = livres[Math.floor(sorte() * livres.length)];
  const a = new Exemplo(ids.at(-1), lider, { assunto: assuntos.get('Comunidade e mensagens'), app: true, aparelho: um(NO_CELULAR), recado: false, quando, prometido: { frase: FAIXAS[1].frase, ate: mais(quando, 300) } });
  a.lider_('Como eu mudo a frase do meu perfil na comunidade?', mais(quando, 1));
  a.assumir(EQUIPE[0], mais(quando, 95), 95);
  a.equipe(`Oi, ${primeiro(lider.nome)}! Na Comunidade, toque na sua foto e depois em Editar. Apareceu para você?`, mais(quando, 150), 150);
  feitos.push(a);
  sql(`begin;\n${feitos.map((x) => x.gravar()).join('\n')}\ncommit;`);
  estado.fila = feitos.map((x) => x.id);
  guardarEstado(estado);
  console.log(`Na fila: ${feitos.slice(0, -1).map((x) => x.lider.nome).join(', ')}. Com a Larissa: ${lider.nome}.${abertoAgora ? '' : ' O Suporte está fechado agora, então são recados.'}`);
}

// ------------------------------------------------------------------ apagar

function tirar(ids) {
  if (!ids.length) return;
  sql(`begin;
    set local suporte.limpeza = 'sim';
    delete from suporte_registro where corrente in (${ids});
    delete from suporte_atendimento where id in (${ids});
    commit;`);
}

function apagar() {
  if (!existsSync(ESTADO)) return console.log('Nada para apagar: o criar não rodou aqui.');
  const estado = lerEstado();
  tirar([...estado.atendimentos, ...estado.fila]);
  let ficaram = 0;
  for (const id of estado.usuarios) {
    try {
      sql(`delete from suporte_atendente where usuario_id = ${id}; delete from usuario where id = ${id};`);
    } catch {
      // Alguém passou uma conversa de verdade para ela: a pessoa sai da equipe, e o nome continua no histórico.
      sql(`update usuario set ativo = false where id = ${id}`);
      ficaram++;
    }
  }
  unlinkSync(ESTADO);
  console.log(`Apagados: ${estado.atendimentos.length + estado.fila.length} atendimentos.${ficaram ? ` ${ficaram} pessoa(s) da equipe ficaram inativas.` : ''}`);
}

const modo = process.argv[2];
if (modo === 'criar') criar();
else if (modo === 'fila') fila();
else if (modo === 'apagar') apagar();
else console.log('Use: criar, fila ou apagar.');
