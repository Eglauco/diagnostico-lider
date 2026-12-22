// Gera os ícones e a abertura do app Liderança Adulta a partir do desenho da curva da carreira (marca provisória,
// 21/12/2026): a curva de sempre (subida, platô e queda) em névoa e a próxima curva, subindo de novo, em brasa.
// Uso: node scripts/gerar-marca.mjs [arquivo.png] (precisa do Chrome instalado; CHROME=caminho para outro).
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const AQUI = dirname(fileURLToPath(import.meta.url));
const DESTINO = resolve(AQUI, '../assets/marca');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const ABETO = '#0F2B26';
const NEVOA = '#EDF2EF';
const BRASA = '#FF5B37';

// As mesmas contas de frontend/src/app/compartilhado/curva-carreira.ts (e do CurvaCarreira.java).
const alturaNaCurva = (t) => 1 / (1 + Math.exp(-11 * (t - 0.3))) - (t > 0.66 ? ((t - 0.66) / 0.34) ** 2 * 0.42 : 0);
const alturaNaProximaCurva = (t) => 0.55 + 0.68 / (1 + Math.exp(-13 * (t - 0.8)));

/** O caminho de uma das curvas num quadrado de 100, entre as margens (a área segura dos ícones). */
function caminho(inicio, fim, f, { esquerda = 15, direita = 85, base = 76, altura = 50 } = {}) {
  const pontos = [];
  for (let i = 0; i <= 96; i++) {
    const t = inicio + ((fim - inicio) * i) / 96;
    const x = esquerda + t * (direita - esquerda);
    const y = base - (f(t) / 1.25) * altura;
    pontos.push(`${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return pontos.join(' ');
}

/** As duas curvas, para o tamanho dado (escala é a fração do quadrado que o desenho ocupa). */
function curvas({ escala = 1, monocromatico = false } = {}) {
  const deslocamento = (100 - 100 * escala) / 2;
  const primeira = caminho(0, 1, alturaNaCurva);
  const proxima = caminho(0.55, 1, alturaNaProximaCurva);
  const corDaPrimeira = monocromatico ? '#FFFFFF' : NEVOA;
  const corDaProxima = monocromatico ? '#FFFFFF' : BRASA;
  return `<g transform="translate(${deslocamento} ${deslocamento}) scale(${escala})" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="${primeira}" stroke="${corDaPrimeira}" stroke-opacity="${monocromatico ? 0.55 : 0.4}" stroke-width="7"/>
    <path d="${proxima}" stroke="${corDaProxima}" stroke-width="8.5"/>
  </g>`;
}

/** Uma imagem toda transparente (o desenho ficou fora da foto): as linhas do PNG zeradas, menos o byte do filtro. */
function vazia(arquivo) {
  const png = readFileSync(arquivo);
  const dados = [];
  for (let p = 8; p < png.length; p += 12 + png.readUInt32BE(p)) {
    if (png.toString('ascii', p + 4, p + 8) === 'IDAT') dados.push(png.subarray(p + 8, p + 8 + png.readUInt32BE(p)));
  }
  // Largura e tipo de cor (6 é RGBA, 2 é RGB), do cabeçalho.
  const linha = png.readUInt32BE(16) * (png[25] === 6 ? 4 : 3) + 1;
  return inflateSync(Buffer.concat(dados)).every((byte, i) => i % linha === 0 || byte === 0);
}

const fundo = (cor) => `<rect width="100" height="100" fill="${cor}"/>`;
const brilho = `<defs><radialGradient id="g" cx="0.72" cy="0.3" r="0.8"><stop offset="0" stop-color="#1D4A40"/><stop offset="1" stop-color="${ABETO}"/></radialGradient></defs><rect width="100" height="100" fill="url(#g)"/>`;

const PECAS = [
  // iOS e lojas: quadrado cheio, sem transparência.
  { arquivo: 'icone.png', lado: 1024, svg: brilho + curvas({ escala: 0.92 }) },
  // Android adaptativo: o desenho dentro dos 66% centrais (o sistema recorta em círculo, gota ou quadrado).
  { arquivo: 'android-frente.png', lado: 1024, svg: curvas({ escala: 0.62 }), transparente: true },
  { arquivo: 'android-fundo.png', lado: 1024, svg: brilho },
  {
    arquivo: 'android-monocromatico.png',
    lado: 1024,
    svg: curvas({ escala: 0.62, monocromatico: true }),
    transparente: true,
  },
  // A abertura: só o desenho, sobre o fundo da cor do app (app.json).
  { arquivo: 'abertura.png', lado: 1024, svg: curvas({ escala: 1 }), transparente: true },
  { arquivo: 'favicon.png', lado: 512, svg: fundo(ABETO) + curvas({ escala: 1.05 }) },
  // O ícone das notificações no Android: 96 x 96, só branco e transparente (o sistema pinta com a cor do app.json).
  { arquivo: 'notificacao.png', lado: 96, svg: curvas({ escala: 1.12, monocromatico: true }), transparente: true },
];

const trabalho = mkdtempSync(join(tmpdir(), 'marca-do-app-'));
try {
  for (const { arquivo, lado, svg, transparente } of PECAS) {
    if (process.argv[2] && process.argv[2] !== arquivo) continue;
    const html = join(trabalho, `${arquivo}.html`);
    writeFileSync(
      html,
      `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block;width:${lado}px;height:${lado}px}</style></head><body><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${svg}</svg></body></html>`,
    );
    execFileSync(
      CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        `--user-data-dir=${join(trabalho, 'perfil')}`,
        `--window-size=${lado},${lado}`,
        ...(transparente ? ['--default-background-color=00000000'] : []),
        `--screenshot=${join(DESTINO, arquivo)}`,
        `file:///${html.replace(/\\/g, '/')}`,
      ],
      { stdio: 'ignore' },
    );
    if (vazia(join(DESTINO, arquivo))) throw new Error(`${arquivo} saiu vazio: o desenho ficou fora da foto`);
    console.log('gerado', arquivo);
  }
} finally {
  rmSync(trabalho, { recursive: true, force: true });
}
