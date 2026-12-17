/**
 * Gera as fotos iniciais da Store a partir dos desenhos (desenhos.mjs): cada vista vira um JPEG de 480 e um de
 * 1.200 px (4:3) em backend/src/main/resources/loja/fotos-iniciais. O servidor sobe essas fotos para a S3 na
 * primeira vez que roda (FotosIniciaisDaLoja) e o banco guarda só a chave.
 *
 * Usa o Chrome instalado (sem janela, com um perfil próprio e temporário) para tirar a foto de cada desenho e o
 * Java (PngParaJpeg.java) para converter em JPEG.
 *
 *   node scripts/fotos-da-loja/gerar.mjs                  todas as vistas
 *   node scripts/fotos-da-loja/gerar.mjs kit-capa pacote  só essas
 *   node scripts/fotos-da-loja/gerar.mjs --previa         só o PNG de 1.200 px, numa pasta temporária (para conferir)
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { CORES, DESENHOS, ESTILO } from './desenhos.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..', '..');
const DESTINO = join(RAIZ, 'backend', 'src', 'main', 'resources', 'loja', 'fotos-iniciais');
const FONTE = join(RAIZ, 'backend', 'src', 'main', 'resources', 'relatorio', 'fontes', 'instrument-sans.woff2');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const JAVA = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const LARGURAS = [480, 1200];

const argumentos = process.argv.slice(2);
const previa = argumentos.includes('--previa');
const pedidas = argumentos.filter((a) => !a.startsWith('--'));
const vistas = pedidas.length ? pedidas : Object.keys(DESENHOS);
for (const v of vistas) if (!DESENHOS[v]) throw new Error(`Vista desconhecida: ${v}`);

const fonte = readFileSync(FONTE).toString('base64');
const trabalho = mkdtempSync(join(tmpdir(), 'fotos-da-loja-'));
const perfil = join(trabalho, 'perfil-do-chrome');
const pngs = join(trabalho, 'png');
mkdirSync(pngs, { recursive: true });

function pagina(vista) {
  const { categoria, svg } = DESENHOS[vista];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: 'Instrument Sans'; src: url(data:font/woff2;base64,${fonte}) format('woff2'); font-weight: 400 700; }
html, body { margin: 0; height: 100%; overflow: hidden; }
body { background: radial-gradient(80% 85% at 50% 28%, color-mix(in srgb, ${CORES[categoria]} 24%, #26272c), #141518 80%); }
svg { display: block; width: 100vw; height: 100vh; }
${ESTILO}
</style></head><body><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet">${svg()}</svg></body></html>`;
}

for (const vista of vistas) {
  const html = join(trabalho, `${vista}.html`);
  writeFileSync(html, pagina(vista));
  for (const largura of previa ? [1200] : LARGURAS) {
    const altura = (largura * 3) / 4;
    execFileSync(CHROME, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--force-device-scale-factor=1',
      `--user-data-dir=${perfil}`,
      `--window-size=${largura},${altura}`,
      '--virtual-time-budget=1500',
      `--screenshot=${join(pngs, `${vista}-${largura}.png`)}`,
      pathToFileURL(html).href,
    ], { stdio: 'ignore' });
  }
  process.stdout.write(`${vista} `);
}
process.stdout.write('\n');

if (previa) {
  console.log(`Prévias em ${pngs}`);
} else {
  mkdirSync(DESTINO, { recursive: true });
  execFileSync(JAVA, [join(AQUI, 'PngParaJpeg.java'), pngs, DESTINO], { stdio: 'inherit' });
  rmSync(trabalho, { recursive: true, force: true });
  console.log(`Fotos em ${DESTINO}`);
}
