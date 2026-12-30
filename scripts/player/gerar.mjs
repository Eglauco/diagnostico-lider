// Escreve a página do player do app (frontend/public/player-do-app.html): o HTML de frontend/src/player-do-app/pagina.html com o código de
// pagina.ts dentro, que usa as mesmas peças do player do site (frontend/src/app/portal/video). Rode depois de mudar um desses arquivos:
//
//   node scripts/player/gerar.mjs
//
// A marca das fontes vai na própria página: o teste PaginaDoPlayerTest, no backend, reclama se ela ficou para trás.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import esbuild from '../../frontend/node_modules/esbuild/lib/main.js';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '../../frontend');
const HTML = 'src/player-do-app/pagina.html';
const LUGAR_DO_CODIGO = '<!-- o código -->';

const { outputFiles, metafile } = await esbuild.build({
  absWorkingDir: SITE,
  entryPoints: ['src/player-do-app/pagina.ts'],
  bundle: true,
  write: false,
  metafile: true,
  format: 'iife',
  minify: true,
  charset: 'utf8',
  target: ['chrome100', 'safari15'],
  tsconfigRaw: {},
});

const ler = async (arquivo) => (await readFile(join(SITE, arquivo), 'utf8')).replace(/\r\n/g, '\n');
const fontes = [HTML, ...Object.keys(metafile.inputs)].sort();
const marca = createHash('sha256');
for (const fonte of fontes) marca.update(await ler(fonte));

const codigo = outputFiles[0].text.trim();
if (codigo.includes('</script')) throw new Error('O código fecharia a própria tag.');
const html = await ler(HTML);
if (!html.includes(LUGAR_DO_CODIGO)) throw new Error(`Falta "${LUGAR_DO_CODIGO}" em ${HTML}.`);

const aviso = `<!--
  Gerada por scripts/player/gerar.mjs: não mude nada aqui.
  Fontes: ${fontes.join(' ')}
  Marca: ${marca.digest('hex')}
-->`;
await writeFile(
  join(SITE, 'public/player-do-app.html'),
  html
    .replace('<!doctype html>', () => `<!doctype html>\n${aviso}`)
    .replace(LUGAR_DO_CODIGO, () => `<script>\n${codigo}\n</script>`),
);
console.log(`player-do-app.html: ${(codigo.length / 1024).toFixed(1)} KB de código, de ${fontes.length} arquivos`);
