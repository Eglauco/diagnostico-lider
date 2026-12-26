// Gera tudo o que leva a marca Liderança Adulta a partir de desenho.mjs: os caminhos que o site, o app e os PDFs desenham, os ícones,
// a abertura do app, o ícone do aviso do celular e as imagens dos e-mails. Os arquivos gerados vão para o Git: o build não roda isto.
// Uso: node scripts/marca/gerar.mjs [parte do nome de um arquivo] (precisa do Chrome instalado; CHROME=caminho para outro).
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';

import {
  assinatura,
  CORES,
  icone,
  LUZ_DE_CIMA,
  NOME,
  SIMBOLO,
  SIMBOLO_EM_24,
  SIMBOLO_MINIMO,
  SIMBOLO_PEQUENO,
  svg,
} from './desenho.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SO = process.argv[2] ?? '';

const quer = (caminho) => caminho.includes(SO);
const naRaiz = (caminho) => join(RAIZ, caminho);

// ------------------------------------------------------------------ os textos: os caminhos para quem desenha na hora

const AVISO = 'Gerado por scripts/marca/gerar.mjs a partir de scripts/marca/desenho.mjs. Não mude aqui: mude lá e rode o gerador.';

const corte = (nome, c, doc) => `/** ${doc} */\nexport const ${nome} = {\n  L: '${c.L}',\n  A: '${c.A}',\n};\n`;
const nome = (constante, n, doc) =>
  `/** ${doc} */\nexport const ${constante} = {\n  largura: ${n.largura},\n  altura: ${n.altura},\n  d: '${n.d}',\n};\n`;

const CORTES =
  corte('SIMBOLO', SIMBOLO, 'O símbolo, numa caixa de 50 x 100: o L (encosto e assento) e o A (o que sustenta), que leva a luz.') +
  '\n' +
  corte('SIMBOLO_PEQUENO', SIMBOLO_PEQUENO, 'O símbolo com o traço reforçado, para menos de 40 px de altura.');
const EM_24 = corte('SIMBOLO_EM_24', SIMBOLO_EM_24, 'O reforçado acertado para os 24 px de altura: o assento cai inteiro na grade de pixels.');
const MINIMO = corte('SIMBOLO_MINIMO', SIMBOLO_MINIMO, 'O símbolo dentro de um ícone pequeno.');
const DUAS_LINHAS = nome(
  'NOME_EM_DUAS_LINHAS',
  NOME.duasLinhas,
  'O nome em contorno, já no lugar, à direita do símbolo (a partir de 40 px de altura). A caixa é a do conjunto.',
);

/** Os desenhos dos PDFs e da prévia dos links: fragmentos do Thymeleaf. */
function fragmentos() {
  const n = NOME.duasLinhas;
  return `<!doctype html>
<html lang="pt-BR" xmlns:th="http://www.thymeleaf.org">
<body>
<!--/* ${AVISO}
     Uso: <svg th:replace="~{marca/desenho :: icone(32, '#0F2B26', '#EDF2EF', '#F2A65A')}"></svg> */-->

<!--/* O ícone: o símbolo num quadrado de cantos redondos. lado em px, em múltiplos de 16; fundo, tinta (o L) e luz (o A) em cor do CSS. */-->
<svg th:fragment="icone(lado, fundo, tinta, luz)" th:attr="width=\${lado},height=\${lado}" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="27" th:attr="fill=\${fundo}"/><g transform="translate(31.25 12.5) scale(.75)"><path th:attr="fill=\${tinta}" d="${SIMBOLO_MINIMO.L}"/><path th:attr="fill=\${luz}" d="${SIMBOLO_MINIMO.A}"/></g></svg>

<!--/* A assinatura em duas linhas. altura com a unidade ("14mm"). */-->
<svg th:fragment="assinatura(altura, tinta, luz)" th:attr="style=|display:block;height:\${altura};width:auto|" viewBox="0 0 ${n.largura} ${n.altura}" overflow="visible" role="img" aria-label="Liderança Adulta"><path th:attr="fill=\${tinta}" d="${SIMBOLO.L}"/><path th:attr="fill=\${luz}" d="${SIMBOLO.A}"/><path th:attr="fill=\${tinta}" d="${n.d}"/></svg>
</body>
</html>
`;
}

const TEXTOS = {
  'frontend/src/app/compartilhado/desenho-da-marca.ts': `// ${AVISO}\n\n${CORTES}\n${EM_24}\n${MINIMO}\n${DUAS_LINHAS}`,
  'app/src/ui/desenho-da-marca.ts': `// ${AVISO}\n\n${CORTES}\n${EM_24}\n${DUAS_LINHAS}`,
  'backend/src/main/resources/templates/marca/desenho.html': fragmentos(),
  'frontend/public/favicon.svg': favicon() + '\n',
};

/**
 * O favicon. Com a tela do computador em 125% ou 150%, ele aparece em 20 ou 24 px, e o corte mínimo cai em meio pixel: nesses dois
 * entra o reforçado, com o símbolo em 16 px.
 */
function favicon() {
  const desenho = (ocupa, corte) => icone({ lado: 64, ocupa, raio: 16, corte });
  const semDegrade = (d) => d.replace(/<defs>.*?<\/defs>/, '');
  const estilo =
    '<style>.b,.c{display:none}@media (min-width:18px) and (max-width:28px){.a{display:none}}' +
    '@media (min-width:18px) and (max-width:22px){.b{display:inline}}@media (min-width:23px) and (max-width:28px){.c{display:inline}}</style>';
  return svg(
    `${estilo}<g class="a">${desenho(0.75, SIMBOLO_MINIMO)}</g>` +
      `<g class="b">${semDegrade(desenho(0.8, SIMBOLO_PEQUENO))}</g><g class="c">${semDegrade(desenho(2 / 3, SIMBOLO_PEQUENO))}</g>`,
    64,
    64,
  );
}

for (const [arquivo, texto] of Object.entries(TEXTOS)) {
  if (!quer(arquivo)) continue;
  mkdirSync(dirname(naRaiz(arquivo)), { recursive: true });
  writeFileSync(naRaiz(arquivo), texto);
  console.log('escrito', arquivo);
}

// ------------------------------------------------------------------ as imagens

const quadrado = (lado, opcoes) => svg(icone({ lado: 1024, ...opcoes }), 1024, 1024, ` width="${lado}" height="${lado}"`);
const branco = { fundo: null, tinta: '#FFFFFF', luz: '#FFFFFF' };

/**
 * A assinatura clara sobre a noite, para a faixa do alto dos e-mails: 44 px de altura, com 2 px de folga em volta (112 x 48 px), no
 * triplo do tamanho. O fundo vai na imagem, da cor da faixa: assim ela se lê também onde o programa de e-mail troca as cores no modo
 * escuro.
 */
function faixaDoEmail() {
  const { miolo } = assinatura('duasLinhas', { tinta: CORES.nevoa, luz: CORES.luz });
  const [largura, altura] = [336, 144];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}"><rect width="${largura}" height="${altura}" fill="${CORES.noite}"/><g transform="translate(6 6) scale(1.32)">${miolo}</g></svg>`;
}

const IMAGENS = [
  // O site: o iPhone e os buscadores recortam o canto sozinhos; o de 96, na aba do navegador, já vai recortado.
  { arquivo: 'frontend/public/icones/icone-180.png', lado: 180, desenho: quadrado(180, { ocupa: 0.6 }) },
  { arquivo: 'frontend/public/icones/icone-512.png', lado: 512, desenho: quadrado(512, { ocupa: 0.6 }) },
  {
    arquivo: 'frontend/public/icones/icone-96.png',
    lado: 96,
    desenho: quadrado(96, { ocupa: 2 / 3, raio: 256, corte: SIMBOLO_PEQUENO }),
    transparente: true,
  },

  // Os e-mails: o servidor leva a imagem dentro do e-mail, e as prévias a pegam do site (por isso as duas cópias).
  {
    arquivo: 'backend/src/main/resources/marca/assinatura-email.png',
    largura: 336,
    lado: 144,
    desenho: faixaDoEmail(),
    copia: 'frontend/public/marca/assinatura-email.png',
  },
  {
    arquivo: 'backend/src/main/resources/marca/icone-email.png',
    lado: 96,
    desenho: quadrado(96, { ocupa: 0.75, raio: 276, corte: SIMBOLO_MINIMO }),
    transparente: true,
    copia: 'frontend/public/marca/icone-email.png',
  },

  // O app. iPhone e lojas: quadrado cheio, sem transparência. O escuro vai sem fundo (o iPhone põe o dele) e o tingido, em cinza.
  { arquivo: 'app/assets/marca/icone.png', lado: 1024, desenho: quadrado(1024, { ocupa: 0.6 }) },
  { arquivo: 'app/assets/marca/icone-escuro.png', lado: 1024, desenho: quadrado(1024, { ocupa: 0.6, fundo: null }), transparente: true },
  {
    arquivo: 'app/assets/marca/icone-tingido.png',
    lado: 1024,
    desenho: quadrado(1024, { ocupa: 0.6, fundo: '#000000', tinta: '#FFFFFF', luz: '#B4B4B4' }),
  },
  // Android adaptativo: o aparelho mostra só os dois terços do meio, em círculo, gota ou quadrado. O símbolo toma 60% deles, como no iPhone.
  { arquivo: 'app/assets/marca/android-frente.png', lado: 1024, desenho: quadrado(1024, { ocupa: 0.4, fundo: null }), transparente: true },
  { arquivo: 'app/assets/marca/android-fundo.png', lado: 1024, desenho: quadrado(1024, { tinta: 'none', luz: 'none' }) },
  { arquivo: 'app/assets/marca/android-monocromatico.png', lado: 1024, desenho: quadrado(1024, { ocupa: 0.4, ...branco }), transparente: true },
  // A abertura: só o símbolo, sobre a cor de fundo do app (app.json).
  { arquivo: 'app/assets/marca/abertura.png', lado: 1024, desenho: quadrado(1024, { ocupa: 0.98, fundo: null }), transparente: true },
  { arquivo: 'app/assets/marca/favicon.png', lado: 96, desenho: quadrado(96, { ocupa: 2 / 3, raio: 256, corte: SIMBOLO_PEQUENO }), transparente: true },
  // O ícone dos avisos no Android: só branco e transparente (o sistema pinta com a cor do app.json).
  { arquivo: 'app/assets/marca/notificacao.png', lado: 96, desenho: quadrado(96, { ocupa: 5 / 6, corte: SIMBOLO_PEQUENO, ...branco }), transparente: true },
];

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

const trabalho = mkdtempSync(join(tmpdir(), 'marca-'));

function fotografar({ arquivo, lado, largura = lado, desenho, transparente, copia }, i) {
  const destino = naRaiz(arquivo);
  mkdirSync(dirname(destino), { recursive: true });
  const html = join(trabalho, `${i}.html`);
  writeFileSync(
    html,
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block}</style></head><body>${desenho}</body></html>`,
  );
  rmSync(destino, { force: true });
  return new Promise((pronto, falhou) => {
    spawn(
      CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        `--user-data-dir=${join(trabalho, `perfil-${i}`)}`,
        `--window-size=${largura},${lado}`,
        ...(transparente ? ['--default-background-color=00000000'] : []),
        `--screenshot=${destino}`,
        pathToFileURL(html).href,
      ],
      { stdio: 'ignore' },
    )
      .on('error', falhou)
      .on('exit', () => {
        if (!existsSync(destino)) return falhou(new Error(`${arquivo} não saiu: o Chrome não fotografou`));
        // O fundo do Android é só o degradê, sem desenho: ele nunca sai vazio, porque não é transparente.
        if (transparente && vazia(destino)) return falhou(new Error(`${arquivo} saiu vazio: o desenho ficou fora da foto`));
        if (copia) {
          mkdirSync(dirname(naRaiz(copia)), { recursive: true });
          copyFileSync(destino, naRaiz(copia));
        }
        console.log('gerado', arquivo);
        pronto();
      });
  });
}

try {
  const fila = IMAGENS.filter((p) => quer(p.arquivo)).entries();
  // Quatro por vez: cada foto abre um Chrome.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (const [i, peca] of fila) await fotografar(peca, i);
    }),
  );
} finally {
  rmSync(trabalho, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
