/**
 * Gera as fotos dos encontros ao vivo da Loja (V66): três por tema, em JPEG de 480 e de 1.200 px (4:3), em
 * backend/src/main/resources/loja/fotos-iniciais. O servidor leva cada uma para a S3 na primeira vez que roda.
 *
 *   capa    o Alê, numa foto de verdade
 *   ideia   o que a pessoa leva do encontro, em poucas palavras
 *   sala    como é a sala on-line (os quadros da turma só têm iniciais, inventadas)
 *
 * As fotos do Alê ficam fora do Git, em marca/loja-encontros/fotos, já tratadas: só corte, cor, luz e fundo. Nenhuma imagem dele é feita
 * por IA. Os objetos são os da página inicial.
 *
 *   node scripts/fotos-da-loja/encontros.mjs                        todas
 *   node scripts/fotos-da-loja/encontros.mjs exigir-capa mesa-ideia  só essas
 *   node scripts/fotos-da-loja/encontros.mjs --previa pasta          só o PNG de 1.200 px, na pasta (para conferir)
 */
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { CORES, SIMBOLO_PEQUENO, simbolo } from '../marca/desenho.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..', '..');
const DESTINO = join(RAIZ, 'backend', 'src', 'main', 'resources', 'loja', 'fotos-iniciais');
const FONTES = join(RAIZ, 'backend', 'src', 'main', 'resources', 'relatorio', 'fontes');
const FOTOS = join(RAIZ, 'marca', 'loja-encontros', 'fotos');
const OBJETOS = join(RAIZ, 'frontend', 'src', 'app', 'inicio', 'imagens');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const JAVA = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const LARGURAS = [480, 1200];

const url = (pasta, nome) => pathToFileURL(join(pasta, nome)).href;
const foto = (nome) => url(FOTOS, nome);
const objeto = (nome) => url(OBJETOS, `objeto-${nome}.webp`);
/** O símbolo sozinho, com 32 px na imagem de 480 (o desenho reforçado) e 80 na de 1.200. */
const marca = ['menor', 'maior']
  .map((c) => `<svg class="marca ${c}" viewBox="0 0 50 100">${simbolo({ tinta: CORES.nevoa, luz: CORES.luz, ...(c === 'menor' && { corte: SIMBOLO_PEQUENO }) })}</svg>`)
  .join('');

/** As cores das iniciais, as mesmas do ranking. */
const TONS = ['#3d5a8a', '#6f4a86', '#2f6e62', '#85553a', '#4f6a2c', '#8a3f52', '#3f6380', '#6b5a2a'];
const pessoa = (iniciais, i, extra = '') => `<div class="pessoa ${extra}" style="--tom:${TONS[i % TONS.length]}"><b>${iniciais}</b></div>`;

const icone = {
  microfone: '<path d="M12 4a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3ZM6 11v1a6 6 0 0 0 12 0v-1M12 18v3"/>',
  camera: '<path d="M4 7h10a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1ZM15 11l6-3v8l-6-3"/>',
  mao: '<path d="M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.500a1.500 1.500 0 0 1 3 0V11M14 11V6a1.500 1.500 0 0 1 3 0v8a6 6 0 0 1-6 6c-3 0-4.500-1.500-6-4.500L3.500 12.500a1.400 1.400 0 0 1 2.300-1.500L8 13.500"/>',
  conversa: '<path d="M4 5h16v11H9l-5 4V5Z"/>',
};
const botao = (nome, extra = '') => `<i class="${extra}"><svg viewBox="0 0 24 24">${icone[nome]}</svg></i>`;

// ------------------------------------------------------------------ as capas

const cena = (nome, onde = '50% 50%') => `<div class="cena" style="background-image:url('${foto(`${nome}.jpg`)}');background-position:${onde}"></div><div class="beirada"></div>`;
const recorte = (nome, fundo, estilo) => `<div class="cena ${fundo}"></div><img class="recorte" src="${foto(`${nome}.png`)}" style="${estilo}"><div class="beirada baixo"></div>`;

// ------------------------------------------------------------------ a sala

const TURMA = ['MC', 'RT', 'JA', 'LP', 'BS', 'FN', 'AG', 'DV', 'KO', 'HM'];
const mensagem = (iniciais, i, texto) => `<div class="fala"><b style="--tom:${TONS[i % TONS.length]}">${iniciais}</b><p>${texto}</p></div>`;
/** O computador: o Alê grande, a turma ao lado e uma pergunta de alguém. */
function notebook({ quem, estilo, desloca = 0, fala, maoDe = -1, fundo = '' }) {
  const turma = [...TURMA.slice(desloca), ...TURMA.slice(0, desloca)].slice(0, 6);
  return `<div class="cena mesa"></div><div class="notebook"><div class="tela">
    <div class="quem ${fundo}"><img src="${foto(quem)}" style="${estilo}"><span>Alê Prates</span></div>
    <div class="turma">${turma.map((t, i) => pessoa(t, i + desloca, i === maoDe ? 'mao' : '')).join('')}</div>
    <div class="barra">${botao('microfone')}${botao('camera')}${botao('mao', maoDe >= 0 ? 'ligado' : '')}${botao('conversa')}</div>
  </div><div class="base"></div></div><div class="falas embaixo">${mensagem(turma[2], desloca + 2, fala)}</div>`;
}
/** O celular: o Alê em cima, a turma embaixo. */
function celular({ quem, estilo, desloca = 0, falas, fundo = '' }) {
  const turma = [...TURMA.slice(desloca), ...TURMA.slice(0, desloca)].slice(0, 6);
  return `<div class="cena mesa"></div><div class="celular"><div class="quem ${fundo}"><img src="${foto(quem)}" style="${estilo}"><span>Alê Prates</span></div>
    <div class="turma">${turma.map((t, i) => pessoa(t, i + desloca)).join('')}</div>
    <div class="barra">${botao('microfone')}${botao('camera')}${botao('mao')}${botao('conversa')}</div></div>
    <div class="falas ao-lado">${falas.map((f, i) => mensagem(turma[2 + i * 3], desloca + 2 + i * 3, f)).join('')}</div>`;
}

// ------------------------------------------------------------------ as 27

const IMAGENS = {
  'exigir-capa': cena('exigir'),
  'exigir-ideia': `<div class="cena noite"></div><div class="viga">Exigir com respeito</div><div class="pilares">
    ${[['Verdade', 'dizer o que precisa ser dito'], ['Cobrança', 'cobrar com critério é respeito'], ['Confiança', 'acreditar na parte do outro']]
      .map(([nome, oQue]) => `<div class="pilar"><h2>${nome}</h2><p>${oQue}</p></div>`).join('')}</div>`,
  'exigir-sala': notebook({ quem: 'exigir.jpg', estilo: 'width:118%;left:-9%;top:-7%', desloca: 0, fala: 'Como cobrar sem parecer bravo?' }),

  'adulto-capa': cena('adulto'),
  'adulto-ideia': `<div class="cena noite"></div><div class="nove">
    ${[['capa', '“deixa que eu faço”'], ['sanduiche', 'o sanduíche'], ['urso', 'quer ser amada'], ['medalha', '“fiz o meu melhor”'], ['telefone', '“vou falar com o RH”'], ['semaforo', 'espera permissão'],
      ['desenho', 'família feliz'], ['cesta', 'meta elástica'], ['catavento', 'incoerente']].map(([o, nome]) => `<div><img src="${objeto(o)}"><p>${nome}</p></div>`).join('')}</div>`,
  'adulto-sala': celular({ quem: 'adulto.jpg', estilo: 'width:150%;left:-14%;top:-8%', desloca: 3, falas: ['Reconheci três.<br>Em mim.', 'Eu, cinco.'] }),

  'sanduiche-capa': recorte('sanduiche', 'porta', 'height:104%;right:12%;top:5%'),
  'sanduiche-ideia': `<div class="cena noite"></div><img class="objeto" src="${objeto('sanduiche')}" style="width:39%;left:5%;top:17%"><ol class="ordem"><li>O fato</li><li>O impacto</li><li>O que eu espero</li></ol>${marca}`,
  'sanduiche-sala': notebook({ quem: 'sanduiche.png', estilo: 'height:128%;left:24%;top:8%', fundo: 'porta', desloca: 5, fala: 'E se a pessoa chorar?' }),

  'combinado-capa': cena('combinado'),
  'combinado-ideia': `<div class="cena noite"></div><div class="papel"><h2>Combinado</h2><dl><dt>O quê</dt><dd>A proposta revisada</dd><dt>Quem</dt><dd>Ana</dd><dt>Até quando</dt><dd>Quinta, ao meio-dia</dd></dl>
    <svg class="visto" viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg></div>${marca}`,
  'combinado-sala': celular({ quem: 'mesa.jpg', estilo: 'width:170%;left:-62%;top:-12%', desloca: 1, falas: ['E quando o prazo<br>muda no meio?', 'Combina de novo.'] }),

  'deixa-capa': cena('deixa'),
  'deixa-ideia': `<div class="cena noite"></div><img class="objeto" src="${objeto('capa')}" style="width:40%;left:4%;top:21%"><ul class="tarefas"><li>Relatório do mês ${pessoa('BS', 4)}</li><li>Cliente novo ${pessoa('RT', 1)}</li><li>Reunião de segunda ${pessoa('MC', 0)}</li><li class="minha">A direção <em>você</em></li></ul>${marca}`,
  'deixa-sala': notebook({ quem: 'deixa.jpg', estilo: 'width:122%;left:-14%;top:-3%', desloca: 7, fala: 'E se a pessoa errar?' }),

  'mesa-capa': cena('mesa'),
  'mesa-ideia': `<div class="cena noite"></div><div class="reuniao">${['LP', 'KO', 'AG', 'DV', 'FN', 'HM'].map((t, i) => `<span class="lugar l${i}">${pessoa(t, i + 2)}</span>`).join('')}
    <div class="tampo"><div class="folha">O problema</div><div class="etiquetas"><p>dono: Lia</p><p>data: sexta</p></div></div></div>${marca}`,
  'mesa-sala': notebook({ quem: 'mesa.jpg', estilo: 'width:128%;left:-28%;top:-6%', desloca: 2, fala: 'Quem fala primeiro?', maoDe: 1 }),

  'colega-capa': cena('colega'),
  'colega-ideia': `<div class="cena noite"></div><div class="conversa"><p>O que muda entre nós</p><p>O que continua igual</p><p class="fim">O que eu espero de você</p></div>${marca}`,
  'colega-sala': celular({ quem: 'colega.jpg', estilo: 'width:150%;left:-24%;top:-8%', desloca: 6, falas: ['E o almoço de sexta,<br>continua?', 'Boa pergunta.'] }),

  'pergunte-capa': recorte('pergunte', 'aberto', 'height:101%;left:21%;top:6%'),
  'pergunte-ideia': `<div class="cena noite"></div><div class="campo"><h2>O que você quer levar para o encontro?</h2><div><p>Como cobrar alguém que até ontem era meu colega?<i></i></p></div><small>48 de 280</small></div>${marca}`,
  'pergunte-sala': notebook({ quem: 'pergunte.png', estilo: 'height:122%;left:28%;top:7%', fundo: 'aberto', desloca: 4, fala: 'Posso contar o meu caso?', maoDe: 2 }),

  'oficina-capa': recorte('oficina', 'trio', 'height:101%;left:19%;top:6%'),
  'oficina-ideia': `<div class="cena noite"></div><div class="roda"><svg viewBox="0 0 100 100"><path d="M35 24 A34 34 0 0 1 65 24" transform="rotate(60 50 52)"/><path d="M35 24 A34 34 0 0 1 65 24" transform="rotate(180 50 52)"/><path d="M35 24 A34 34 0 0 1 65 24" transform="rotate(300 50 52)"/></svg>
    <div class="papel-de r0">fala</div><div class="papel-de r1">ouve</div><div class="papel-de r2">observa</div><p>e troca</p></div>${marca}`,
  'oficina-sala': `<div class="cena mesa"></div><div class="salas">${[0, 1, 2, 3].map((s) => `<div class="sala ${s === 1 ? 'comele' : ''}"><small>Sala ${s + 1}</small><div>${[0, 1, 2].map((k) => pessoa(TURMA[(s * 3 + k) % 10], s * 3 + k)).join('')}${s === 1 ? `<div class="pessoa ale"><img src="${foto('oficina.png')}"></div>` : ''}</div></div>`).join('')}</div>`,
};

const ESTILO = `
* { box-sizing: border-box; margin: 0; }
html, body { height: 100%; overflow: hidden; background: ${CORES.noite}; }
body { position: relative; font: 400 3vw/1.3 'Instrument Sans', sans-serif; color: ${CORES.nevoa}; -webkit-font-smoothing: antialiased; }
h2 { font-family: 'Bricolage Grotesque', sans-serif; font-weight: 700; letter-spacing: -0.03em; line-height: 1.05; }
.cena { position: absolute; inset: 0; background-size: cover; }
.beirada { position: absolute; inset: 0; background: radial-gradient(75% 80% at 50% 42%, transparent 55%, rgb(5 14 12 / 0.55)); }
.beirada.baixo { background: linear-gradient(180deg, transparent 62%, rgb(7 20 17 / 0.85)); }
.noite { background: radial-gradient(85% 90% at 24% 12%, #1d4d42, #12322b 42%, ${CORES.noite} 82%); }
.mesa { background: radial-gradient(70% 60% at 50% 34%, #1f5146, #102c26 58%, #081613); }
.porta { background: radial-gradient(52% 70% at 62% 34%, #3b7d6c, #1c4a3f 52%, #0c211c); }
.aberto { background: radial-gradient(42% 56% at 50% 43%, #7fb3a2 0, #4a8874 38%, #235548 68%, #143a31); }
.trio { background: radial-gradient(28% 37% at 24% 44%, rgb(127 179 162 / 0.42) 98%, transparent), radial-gradient(28% 37% at 76% 44%, rgb(127 179 162 / 0.42) 98%, transparent), radial-gradient(28% 37% at 50% 40%, rgb(127 179 162 / 0.75) 98%, transparent), radial-gradient(90% 90% at 50% 30%, #1f5146, #0f2b26 70%); }
.recorte { position: absolute; filter: drop-shadow(0 2vw 4vw rgb(2 10 8 / 0.5)); }
.marca { position: absolute; right: 4.6vw; bottom: 4.6vw; height: 6.6667vw; } .marca.menor { display: none; }
@media (max-resolution: 0.5dppx) { .marca.maior { display: none; } .marca.menor { display: block; } }
.objeto { position: absolute; filter: drop-shadow(0 3vw 4vw rgb(2 10 8 / 0.55)); }

.viga { position: absolute; left: 6vw; right: 6vw; top: 9vw; height: 15vw; display: grid; place-items: center; border-radius: 1.6vw; background: ${CORES.nevoa}; color: ${CORES.abeto}; font: 700 7vw/1 'Bricolage Grotesque'; letter-spacing: -0.035em; box-shadow: 0 2vw 5vw rgb(2 10 8 / 0.45); }
.pilares { position: absolute; inset: 25.2vw 9vw 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 3.2vw; }
.pilar { padding: 6vw 2.2vw 0; border-radius: 1vw 1vw 0 0; background: linear-gradient(180deg, rgb(237 242 239 / 0.26), rgb(237 242 239 / 0.03)); }
.pilar h2 { font-size: 4.700vw; } .pilar p { margin-top: 2vw; font-size: 3.2vw; line-height: 1.28; color: #cddad5; }

.nove { position: absolute; inset: 3.6vw 3vw 3vw; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); gap: 1.4vw; }
.nove div { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; }
.nove img { height: 14.6vw; max-width: 24vw; object-fit: contain; filter: drop-shadow(0 1vw 1.6vw rgb(2 10 8 / 0.5)); }
.nove p { margin-top: 1.1vw; font-size: 3.2vw; line-height: 1.2; color: #d6e1dc; text-align: center; white-space: nowrap; }

.ordem { position: absolute; left: 48%; top: 19vw; padding: 0; list-style: none; counter-reset: n; display: grid; gap: 5vw; }
.ordem li { counter-increment: n; font: 700 5vw/1.05 'Bricolage Grotesque'; letter-spacing: -0.03em; display: flex; align-items: center; gap: 2.4vw; white-space: nowrap; }
.ordem li::before { content: counter(n); flex: none; width: 7.600vw; height: 7.600vw; border-radius: 50%; display: grid; place-items: center; font-size: 4vw; color: ${CORES.abeto}; background: ${CORES.nevoa}; }

.papel { position: absolute; left: 17vw; top: 8vw; width: 62vw; padding: 5vw 6vw 5.500vw; border-radius: 2vw; background: ${CORES.nevoa}; color: ${CORES.abeto}; transform: rotate(-3deg); box-shadow: 0 4vw 8vw rgb(2 10 8 / 0.55); }
.papel h2 { font-size: 6.600vw; } .papel dl { margin-top: 3vw; display: grid; gap: 0.4vw; }
.papel dt { font-size: 3vw; color: #4a635c; border-top: 0.2vw solid #cbd7d2; padding-top: 1.5vw; } .papel dd { margin: 0 0 1.5vw; font-size: 4.200vw; font-weight: 600; line-height: 1.15; }
.visto { position: absolute; right: 4vw; top: 4.400vw; width: 8vw; fill: none; stroke: #1F8A5B; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }

.pessoa { position: relative; display: grid; place-items: center; background: var(--tom, #2f6e62); border-radius: 1.4vw; overflow: hidden; }
.pessoa b { font: 600 3vw/1 'Instrument Sans'; color: #fff; }
.tarefas { position: absolute; right: 6vw; top: 9.500vw; width: 47vw; padding: 0; list-style: none; display: grid; gap: 2vw; }
.tarefas li { display: flex; align-items: center; justify-content: space-between; min-height: 11vw; padding: 0 2.2vw 0 3vw; border-radius: 2.200vw; background: rgb(237 242 239 / 0.1); font-size: 3.600vw; font-weight: 500; }
.tarefas .pessoa { width: 7vw; height: 7vw; border-radius: 50%; } .tarefas .pessoa b { font-size: 2.700vw; }
.tarefas .minha { background: ${CORES.nevoa}; color: ${CORES.abeto}; font-weight: 700; } .tarefas em { font-style: normal; font-size: 3.200vw; font-weight: 500; color: #4a635c; padding-right: 1vw; }

.reuniao { position: absolute; inset: 0; }
.tampo { position: absolute; left: 20vw; top: 17vw; width: 60vw; height: 41vw; border-radius: 50%; background: radial-gradient(60% 70% at 50% 40%, #35796a, #1d4d42 78%); box-shadow: 0 3vw 6vw rgb(2 10 8 / 0.5), inset 0 0 0 0.4vw rgb(237 242 239 / 0.12); }
.folha { position: absolute; left: 50%; top: 27%; transform: translateX(-50%) rotate(-2deg); padding: 2.6vw 4vw 2.900vw; border-radius: 1vw; background: ${CORES.nevoa}; color: ${CORES.abeto}; font: 700 5.600vw/1 'Bricolage Grotesque'; letter-spacing: -0.03em; white-space: nowrap; box-shadow: 0 0 9vw rgb(237 242 239 / 0.35); }
.etiquetas { position: absolute; left: 0; right: 0; top: 61%; display: flex; justify-content: center; gap: 1.6vw; }
.etiquetas p { font-size: 3.400vw; font-weight: 600; padding: 0.9vw 2.200vw; border-radius: 4vw; background: rgb(8 22 19 / 0.6); white-space: nowrap; }
.lugar { position: absolute; } .lugar .pessoa { width: 10.500vw; height: 10.500vw; border-radius: 50%; box-shadow: 0 1vw 2vw rgb(2 10 8 / 0.4); } .lugar .pessoa b { font-size: 3.600vw; }
.l0 { left: 30vw; top: 6vw; } .l1 { left: 59.500vw; top: 6vw; } .l2 { left: 8vw; top: 32vw; } .l3 { right: 8vw; top: 32vw; } .l4 { left: 30vw; bottom: 6vw; } .l5 { left: 59.500vw; bottom: 6vw; }

.conversa { position: absolute; left: 8vw; right: 8vw; top: 13vw; display: grid; gap: 3.4vw; }
.conversa p { justify-self: start; padding: 3.400vw 4.600vw; border-radius: 4vw 4vw 4vw 1vw; background: rgb(237 242 239 / 0.13); font: 600 5vw/1.1 'Bricolage Grotesque'; letter-spacing: -0.02em; }
.conversa p:nth-child(2) { margin-left: 9vw; } .conversa .fim { justify-self: end; border-radius: 4vw 4vw 1vw 4vw; background: ${CORES.nevoa}; color: ${CORES.abeto}; font-weight: 700; }

.campo { position: absolute; left: 11vw; right: 11vw; top: 11vw; }
.campo h2 { font-size: 5.800vw; max-width: 62vw; }
.campo div { margin-top: 4vw; min-height: 27vw; padding: 3.600vw 4vw; border-radius: 2.400vw; border: 0.4vw solid rgb(237 242 239 / 0.75); background: rgb(8 22 19 / 0.5); }
.campo p { font-size: 4.600vw; line-height: 1.3; } .campo i { display: inline-block; width: 0.45vw; height: 5vw; margin-left: 0.6vw; vertical-align: -0.9vw; background: ${CORES.nevoa}; }
.campo small { display: block; margin-top: 1.6vw; font-size: 3vw; color: #b9c9c3; }

.roda { position: absolute; inset: 0; }
.roda svg { position: absolute; left: 50%; top: 50%; width: 76vw; height: 76vw; transform: translate(-50%, -53%); fill: none; stroke: rgb(237 242 239 / 0.45); stroke-width: 0.8; stroke-linecap: round; stroke-dasharray: 0.1 2.200; }
.papel-de { position: absolute; width: 23vw; height: 23vw; border-radius: 50%; display: grid; place-items: center; font: 700 5vw/1 'Bricolage Grotesque'; letter-spacing: -0.03em; }
.r0 { left: 38.500vw; top: 5vw; background: ${CORES.nevoa}; color: ${CORES.abeto}; } .r1 { left: 14vw; top: 44vw; background: #2f6e62; } .r2 { right: 14vw; top: 44vw; background: #3f6380; }
.roda p { position: absolute; left: 0; right: 0; top: 37vw; text-align: center; font-size: 4vw; color: #c4d3cd; }

.notebook { position: absolute; left: 8vw; right: 8vw; top: 6vw; }
.tela { position: relative; height: 53vw; padding: 1.8vw 1.8vw 8vw; border-radius: 2.400vw 2.400vw 0 0; background: #101416; box-shadow: 0 0 0 0.7vw #2a3033, 0 4vw 9vw rgb(2 10 8 / 0.6); display: grid; grid-template-columns: 1fr 22vw; gap: 1.4vw; }
.base { height: 2.4vw; margin: 0 -4vw; border-radius: 0 0 3vw 3vw; background: linear-gradient(180deg, #59636680, #23292c), #3a4245; }
.quem { position: relative; overflow: hidden; border-radius: 1.4vw; background-color: #16342d; } .quem img { position: absolute; max-width: none; }
.quem span { position: absolute; left: 1.4vw; bottom: 1.4vw; padding: 0.7vw 1.5vw; border-radius: 0.8vw; font-size: 2.700vw; font-weight: 600; line-height: 1.2; background: rgb(5 12 11 / 0.72); }
.turma { display: grid; grid-template: repeat(3, 1fr) / 1fr 1fr; gap: 1.2vw; }
.pessoa.mao { box-shadow: 0 0 0 0.5vw ${CORES.nevoa}; }
.barra { position: absolute; left: 0; right: 0; bottom: 1.4vw; display: flex; justify-content: center; gap: 1.6vw; }
.barra i { width: 5.200vw; height: 5.200vw; border-radius: 50%; display: grid; place-items: center; background: #2a3033; } .barra i.ligado { background: ${CORES.nevoa}; }
.barra svg { width: 3vw; fill: none; stroke: #e6ecea; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; } .barra i.ligado svg { stroke: ${CORES.abeto}; }
.falas { position: absolute; display: flex; } .falas.embaixo { left: 0; right: 0; bottom: 4vw; justify-content: center; } .falas.ao-lado { left: 43.500vw; top: 21vw; width: 52vw; flex-direction: column; align-items: flex-start; gap: 3vw; }
.fala { display: flex; align-items: center; gap: 2vw; padding: 1.500vw 3.600vw 1.500vw 1.500vw; border-radius: 6vw; background: ${CORES.nevoa}; color: ${CORES.abeto}; box-shadow: 0 1.500vw 4vw rgb(2 10 8 / 0.55); }
.falas.ao-lado .fala + .fala { margin-left: 5vw; }
.fala b { flex: none; width: 7vw; height: 7vw; border-radius: 50%; display: grid; place-items: center; font-size: 2.800vw; color: #fff; background: var(--tom); } .fala p { font-size: 3.900vw; font-weight: 600; line-height: 1.2; white-space: nowrap; }

.celular { position: absolute; left: 10vw; top: 4.500vw; width: 38vw; height: 78vw; padding: 1.4vw; border-radius: 6vw; background: #101416; box-shadow: 0 0 0 0.8vw #2a3033, 0 4vw 9vw rgb(2 10 8 / 0.6); }
.celular .quem { height: 26vw; border-radius: 4.600vw 4.600vw 1.4vw 1.4vw; } .celular .turma { height: 31vw; margin-top: 1.4vw; }
.celular .barra { top: 61vw; bottom: auto; gap: 1.4vw; }

.salas { position: absolute; inset: 6vw 6vw 6vw; display: grid; grid-template: 1fr 1fr / 1fr 1fr; gap: 3vw; }
.sala { padding: 2.200vw; border-radius: 2.600vw; background: #101416; box-shadow: 0 0 0 0.5vw #2a3033, 0 2vw 5vw rgb(2 10 8 / 0.5); display: flex; flex-direction: column; }
.sala small { font-size: 2.900vw; font-weight: 600; color: #c4d3cd; margin: 0 0 1.5vw 0.6vw; line-height: 1.2; } .sala > div { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.2vw; }
.sala.comele { box-shadow: 0 0 0 0.6vw ${CORES.nevoa}, 0 2vw 5vw rgb(2 10 8 / 0.5); } .sala.comele > div { grid-template: 1fr 1fr / 1fr 1fr; } .ale { background: linear-gradient(180deg, #4a8874, #235548); } .ale img { position: absolute; width: 74%; left: 13%; top: 7%; }
`;

const fonte = (arquivo) => readFileSync(join(FONTES, arquivo)).toString('base64');
const letras = readdirSync(FONTES);
const instrument = fonte(letras.find((f) => /instrument-sans.*\.woff2$/.test(f)));
const bricolage = fonte(letras.find((f) => /bricolage.*\.woff2$/.test(f)));
const pagina = (nome) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>
@font-face { font-family: 'Instrument Sans'; src: url(data:font/woff2;base64,${instrument}) format('woff2'); font-weight: 400 700; }
@font-face { font-family: 'Bricolage Grotesque'; src: url(data:font/woff2;base64,${bricolage}) format('woff2'); font-weight: 200 800; }
${ESTILO}</style></head><body>${IMAGENS[nome]}</body></html>`;

// ------------------------------------------------------------------ gerar

const argumentos = process.argv.slice(2);
const naPrevia = argumentos.indexOf('--previa');
const previa = naPrevia >= 0 ? resolve(argumentos.splice(naPrevia, 2)[1]) : null;
const quais = argumentos.length ? argumentos : Object.keys(IMAGENS);
for (const q of quais) if (!IMAGENS[q]) throw new Error(`Imagem desconhecida: ${q}`);
if (!existsSync(FOTOS)) throw new Error(`Faltam as fotos do Alê em ${FOTOS}`);

const trabalho = mkdtempSync(join(tmpdir(), 'encontros-'));
const pngs = join(trabalho, 'png');
mkdirSync(pngs);
const rodar = promisify(execFile);
const fila = quais.flatMap((nome) => (previa ? [1200] : LARGURAS).map((largura) => ({ nome, largura })));
for (const nome of quais) writeFileSync(join(trabalho, `${nome}.html`), pagina(nome));
await Promise.all(
  Array.from({ length: 5 }, async (_, k) => {
    for (let t = fila.shift(); t; t = fila.shift()) {
      await rodar(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--allow-file-access-from-files',
        // A página tem sempre 1.200 px: a janela do Chrome não fica mais estreita que 500, e uma de 480 sairia com a beira direita cortada.
        `--force-device-scale-factor=${t.largura / 1200}`, `--user-data-dir=${join(trabalho, `perfil-${k}`)}`, '--window-size=1200,900', '--virtual-time-budget=2500',
        `--screenshot=${join(pngs, `encontro-${t.nome}-${t.largura}.png`)}`, pathToFileURL(join(trabalho, `${t.nome}.html`)).href]);
    }
  }),
);
if (previa) {
  mkdirSync(previa, { recursive: true });
  for (const p of readdirSync(pngs)) copyFileSync(join(pngs, p), join(previa, p));
  console.log(`${quais.length} prévias em ${previa}`);
} else {
  execFileSync(JAVA, [join(AQUI, 'PngParaJpeg.java'), pngs, DESTINO], { stdio: 'inherit' });
}
rmSync(trabalho, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
