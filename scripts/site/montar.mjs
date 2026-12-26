// Monta o pacote do site (a página inicial, a política de privacidade, os Termos de uso e o Suporte) para a hospedagem de sites.
//
//   node scripts/site/montar.mjs               faz o build e monta o pacote
//   node scripts/site/montar.mjs --sem-build   monta de novo com o último build
//   node scripts/site/montar.mjs --partes      divide o zip em arquivos de até 9 MB
//
// O resultado fica em frontend/dist/: a pasta "pacote-do-site" (para conferir) e o "site.zip" (para enviar). Como publicar: "Página
// inicial" e "Os dois endereços" no README.md.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const FRONTEND = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'frontend');
const DO_BUILD = join(FRONTEND, 'dist', 'site', 'browser');
const PACOTE = join(FRONTEND, 'dist', 'pacote-do-site');
/** O limite de quem envia pelo navegador com uma ferramenta: 10 MB por vez. */
const LIMITE_DA_PARTE = 9 * 1024 * 1024;

const nomes = readFileSync(join(FRONTEND, 'src', 'app', 'compartilhado', 'nomes.ts'), 'utf8');
const SITE = constante('ENDERECO_DO_SITE');
const SISTEMA = constante('ENDERECO_DO_SISTEMA');
/** As páginas do site, na ordem do sitemap. */
const PAGINAS = ['/', '/privacidade', '/termos', '/suporte'];
/** As páginas além da inicial: "privacidade", "termos"… */
const DE_DENTRO = PAGINAS.slice(1).map((p) => p.slice(1));

if (!process.argv.includes('--sem-build')) construir();
if (!existsSync(join(DO_BUILD, 'index.html'))) parar('não há build do site: rode sem o --sem-build.');

rmSync(PACOTE, { recursive: true, force: true });
mkdirSync(PACOTE, { recursive: true });
// O index.csr.html é a casca das telas montadas no navegador: aqui, toda página sai pronta.
cpSync(DO_BUILD, PACOTE, { recursive: true, filter: (de) => !de.endsWith('index.csr.html') });
// "privacidade.html" no lugar de "privacidade/index.html": com a pasta, a hospedagem mandaria "/privacidade" para "/privacidade/".
for (const pagina of [...DE_DENTRO, '404']) {
  cpSync(join(PACOTE, pagina, 'index.html'), join(PACOTE, `${pagina}.html`));
  rmSync(join(PACOTE, pagina), { recursive: true });
}
writeFileSync(join(PACOTE, '.htaccess'), htaccess(rotasDoSistema()));
writeFileSync(join(PACOTE, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(join(PACOTE, 'sitemap.xml'), sitemap());

const arquivos = todosDe(PACOTE);
conferir(arquivos);
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
console.log(`Pronto: ${arquivos.length} arquivos, ${mb(arquivos.reduce((s, a) => s + a.bytes.length, 0))}.`);
gravarZips(arquivos.map(comprimir));

// ======================================================================================================================= o build

function construir() {
  const r = spawnSync('npx ng build --configuration site', {
    cwd: FRONTEND,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
  });
  if (r.status !== 0) parar('o build do site falhou.');
}

/** O valor de uma constante de texto do nomes.ts. */
function constante(nome) {
  const achada = nomes.match(new RegExp(`export const ${nome} = '([^']+)'`));
  if (!achada) parar(`${nome} não está em nomes.ts.`);
  return achada[1];
}

/** Como começa cada endereço do sistema: as rotas do app.routes.ts que não são do site. Uma rota nova entra sozinha. */
function rotasDoSistema() {
  const rotas = readFileSync(join(FRONTEND, 'src', 'app', 'app.routes.ts'), 'utf8');
  const primeiras = [...rotas.matchAll(/^ {4}path: '([^'/]*)/gm)].map((r) => r[1]);
  const doSistema = [...new Set(primeiras)].filter((r) => r && r !== '**' && !PAGINAS.includes(`/${r}`));
  if (!doSistema.includes('portal-lider') || !doSistema.includes('diagnostico')) parar('não achei as rotas do sistema em app.routes.ts.');
  return doSistema;
}

// ================================================================================================================ os arquivos soltos

function htaccess(rotas) {
  const servidor = new URL(SITE).host.replaceAll('.', '\\.');
  return `# O site da Liderança Adulta. Quem escreve este arquivo é o scripts/site/montar.mjs, no projeto: mude lá, porque a próxima
# publicação passa por cima daqui.

Options -Indexes
DirectoryIndex index.html
AddDefaultCharset utf-8
ErrorDocument 404 /404.html
ErrorDocument 410 "Este endereço saiu do ar."

AddType image/avif .avif
AddType image/webp .webp
AddType video/mp4 .mp4
AddType audio/mpeg .mp3
AddType font/woff2 .woff2
AddType application/octet-stream .filme

<IfModule mod_rewrite.c>
  RewriteEngine On

  # O certificado de segurança é renovado por aqui, em qualquer endereço da conta: sem desvio.
  RewriteRule ^\\.well-known/ - [L]

  # O servidor de e-mail, aberto no navegador, leva à caixa de entrada.
  RewriteCond %{HTTP_HOST} ^mail\\.${servidor}$ [NC]
  RewriteRule ^ https://mail.${new URL(SITE).host}:2096/ [R=302,L]

  # O servidor da hospedagem atende também por outros nomes, como o IP. Por eles, nada do site aparece.
  RewriteCond %{HTTP_HOST} !^(www\\.)?${servidor}$ [NC]
  RewriteRule ^ - [G,L]

  # Um endereço só, com https e sem "www".
  RewriteCond %{HTTPS} !=on [OR]
  RewriteCond %{HTTP_HOST} !^${servidor}$ [NC]
  RewriteRule ^ ${SITE}%{REQUEST_URI} [R=301,L]

  # O portal, o diagnóstico e o painel moram em outro endereço. Os links antigos continuam valendo.
  RewriteCond %{QUERY_STRING} (^|&)passo=
  RewriteRule ^$ ${SISTEMA}/diagnostico [R=302,L]
  RewriteRule ^(${rotas.join('|')})(/.*)?$ ${SISTEMA}/$1$2 [R=302,L]

  # As páginas de dentro, sem a barra no fim.
  RewriteRule ^(${DE_DENTRO.join('|')})/$ /$1 [R=301,L]
  RewriteRule ^(${DE_DENTRO.join('|')})$ $1.html [L]
</IfModule>

<IfModule mod_headers.c>
  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "DENY"

  # O que tem o resumo do conteúdo no nome (main-3VFMUIPE.js) nunca muda. O resto, o navegador sempre confere.
  Header set Cache-Control "no-cache"
  <FilesMatch "-[A-Za-z0-9_-]{8}\\.[a-z0-9]+$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css text/javascript application/javascript image/svg+xml text/plain application/xml
</IfModule>
`;
}

function sitemap() {
  const enderecos = PAGINAS.map((p) => `  <url><loc>${SITE}${p}</loc></url>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${enderecos}</urlset>\n`;
}

// ==================================================================================================================== a conferência

function todosDe(pasta) {
  return readdirSync(pasta, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name))
    .sort()
    .map((caminho) => ({ nome: relative(PACOTE, caminho).split(sep).join('/'), bytes: readFileSync(caminho) }));
}

/** O que só apareceria com a página no ar: um arquivo que falta, um link para dentro do sistema ou um endereço de desenvolvimento. */
function conferir(lista) {
  const problemas = [];
  const tem = new Set(lista.map((a) => a.nome));
  const usados = new Set();
  for (const { nome, bytes } of lista) {
    if (!['.html', '.js', '.css'].includes(extname(nome))) continue;
    const texto = bytes.toString('utf8');
    for (const [, usado] of texto.matchAll(/((?:media\/|(?:main|chunk|styles)-)[\w./-]+?\.(?:js|css|avif|webp|filme|mp4|mp3|woff2))/g)) {
      usados.add(usado);
      if (!tem.has(usado) && !tem.has(`media/${usado}`)) problemas.push(`${nome} pede ${usado}, que não está no pacote.`);
    }
    if (/https?:\/\/(localhost|127\.0\.0\.1)/.test(texto)) problemas.push(`${nome} aponta para este computador.`);
    if (extname(nome) !== '.html') continue;
    for (const [, link] of texto.matchAll(/<a\b[^>]*\shref="(\/[^"#?]*)/g)) {
      if (!PAGINAS.includes(link)) problemas.push(`${nome} tem um link para ${link}, que não é do site: use SISTEMA, de enderecos.ts.`);
    }
  }
  for (const pagina of ['index.html', ...DE_DENTRO.map((p) => `${p}.html`)]) {
    const html = lista.find((a) => a.nome === pagina)?.bytes.toString('utf8') ?? '';
    for (const preciso of ['rel="canonical"', 'property="og:image"', 'name="description"', '</footer>']) {
      if (!html.includes(preciso)) problemas.push(`${pagina} saiu do build sem ${preciso}.`);
    }
  }
  for (const { nome } of lista) {
    if (nome.startsWith('media/') && !usados.has(nome)) console.warn(`Sem uso: ${nome}`);
  }
  if (problemas.length) parar([...new Set(problemas)].join('\n'));
}

// ============================================================================================================================ o zip

/** Um zip só ou, com --partes, vários. As páginas vão no último: nenhuma delas pede um arquivo que ainda não chegou. */
function gravarZips(lista) {
  const dist = join(FRONTEND, 'dist');
  for (const nome of readdirSync(dist)) if (/^site(-\d+)?\.zip$/.test(nome)) rmSync(join(dist, nome));
  const ehPagina = (a) => a.nome.endsWith('.html') || a.nome === '.htaccess';
  const partes = [[]];
  let tamanho = 0;
  for (const a of [...lista.filter((b) => !ehPagina(b)), ...lista.filter(ehPagina)]) {
    const mais = a.corpo.length + 2 * a.nome.length + 100;
    if (process.argv.includes('--partes') && tamanho + mais > LIMITE_DA_PARTE && tamanho > 0) {
      partes.push([]);
      tamanho = 0;
    }
    partes.at(-1).push(a);
    tamanho += mais;
  }
  for (const [i, parte] of partes.entries()) {
    const arquivo = join(dist, partes.length > 1 ? `site-${i + 1}.zip` : 'site.zip');
    writeFileSync(arquivo, zipar(parte));
    console.log(`Para enviar: ${arquivo} (${mb(statSync(arquivo).size)}).`);
  }
}

function comprimir({ nome, bytes }) {
  const menor = deflateRawSync(bytes, { level: 9 });
  const comprimido = menor.length < bytes.length;
  return { nome, crc: crc32(bytes), tamanho: bytes.length, comprimido, corpo: comprimido ? menor : bytes };
}

/** Um zip simples, com as permissões do Linux: o que o Windows gera chega à hospedagem com barra invertida no nome ou sem elas. */
function zipar(lista) {
  const partes = [];
  const indice = [];
  let onde = 0;
  // A hora desta publicação: é por ela que o navegador sabe que a página mudou.
  const agora = new Date();
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const data = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
  for (const { nome, crc, tamanho, comprimido, corpo } of lista) {
    const nomeEmBytes = Buffer.from(nome, 'utf8');
    const comum = Buffer.alloc(26);
    comum.writeUInt16LE(20, 0);
    comum.writeUInt16LE(0x0800, 2);
    comum.writeUInt16LE(comprimido ? 8 : 0, 4);
    comum.writeUInt16LE(hora, 6);
    comum.writeUInt16LE(data, 8);
    comum.writeUInt32LE(crc, 10);
    comum.writeUInt32LE(corpo.length, 14);
    comum.writeUInt32LE(tamanho, 18);
    comum.writeUInt16LE(nomeEmBytes.length, 22);
    partes.push(Buffer.from([0x50, 0x4b, 3, 4]), comum, nomeEmBytes, corpo);
    const fim = Buffer.alloc(14);
    // Um arquivo comum que só o dono muda (0644).
    fim.writeUInt32LE((0o100644 << 16) >>> 0, 6);
    fim.writeUInt32LE(onde, 10);
    // 3 << 8: feito num Linux, que é o que faz as permissões valerem.
    indice.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 3]), comum, fim, nomeEmBytes);
    onde += 4 + comum.length + nomeEmBytes.length + corpo.length;
  }
  const central = Buffer.concat(indice);
  const final = Buffer.alloc(22);
  final.writeUInt32LE(0x06054b50, 0);
  final.writeUInt16LE(lista.length, 8);
  final.writeUInt16LE(lista.length, 10);
  final.writeUInt32LE(central.length, 12);
  final.writeUInt32LE(onde, 16);
  return Buffer.concat([...partes, central, final]);
}

function parar(porque) {
  console.error(porque);
  process.exit(1);
}
