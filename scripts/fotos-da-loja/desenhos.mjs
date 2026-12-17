/**
 * Os desenhos das fotos iniciais da Store: 3 imagens por item, no quadro de 400 × 300 (4:3). O gerar.mjs
 * transforma cada um em JPEG (480 e 1.200 px) para backend/src/main/resources/loja/fotos-iniciais, e o
 * servidor sobe as fotos para a S3 na primeira vez que roda (FotosIniciaisDaLoja). Depois disso, a foto
 * de cada item se troca pelo painel, como qualquer outra.
 *
 * O assunto fica entre x 65–335 e y 15–285: a miniatura quadrada corta as bordas. Pessoas são formas
 * abstratas, sem rosto e sem nome de mentor de verdade.
 */

/**
 * As cores do fundo de cada foto, por tipo de item. A Store não divide mais o catálogo por categoria
 * (16/12/2026); os nomes ficam só para escolher o tom do fundo de cada desenho.
 */
export const CORES = {
  ESTUDO: '#6cc4ff',
  MENTOR: '#ab9dff',
  RECONHECIMENTO: '#ff9fc6',
};

const PAPEL = '#f6f1e6';
const PAPEL_2 = '#ece5d6';
const ABETO = '#0f2b26';
const AZUL = '#1f3f5f';
const OURO = '#ffc94d';
const BRASA = '#ff5b37';
const TELA = '#18191d';
const MOLDURA = '#2a2b31';
const CINZA = '#a39d90';
const CINZA_CLARO = '#c4bdaf';

// ---------------------------------------------------------------- peças

const sombra = (cx, cy, rx, ry) => `<ellipse class="sombra" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;

/** Uma linha de texto de mentira (barra arredondada). */
const barra = (x, y, w, h = 5, cor = CINZA) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${cor}"/>`;

/** Um texto impresso (Instrument Sans). */
const texto = (x, y, conteudo, tamanho, cor, extra = '') =>
  `<text x="${x}" y="${y}" class="impresso" font-size="${tamanho}" fill="${cor}" ${extra}>${conteudo}</text>`;

/** Uma pessoa sem rosto: a cabeça e os ombros. (cx, base) é o meio da base dos ombros. */
function pessoa(cx, base, s, cor) {
  const r = 7 * s;
  const cabeca = base - 18 * s;
  return (
    `<circle cx="${cx}" cy="${cabeca}" r="${r}" fill="${cor}"/>` +
    `<path d="M${cx - 13 * s} ${base} C${cx - 13 * s} ${base - 9 * s} ${cx - 7 * s} ${base - 10 * s} ${cx} ${base - 10 * s} ` +
    `C${cx + 7 * s} ${base - 10 * s} ${cx + 13 * s} ${base - 9 * s} ${cx + 13 * s} ${base} Z" fill="${cor}"/>`
  );
}

/** Um quadro de videochamada com uma pessoa dentro (recortada pelo quadro). */
let quadros = 0;
function quadro(x, y, w, h, cor, destaque = null) {
  const id = `q${++quadros}`;
  const s = Math.min(w / 30, h / 24);
  return (
    `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/></clipPath>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="#2f3038"/>` +
    `<g clip-path="url(#${id})">${pessoa(x + w / 2, y + h + 1, s, cor)}</g>` +
    (destaque ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="none" stroke="${destaque}" stroke-width="2"/>` : '')
  );
}

const TONS = ['#8e8a80', '#b98b5c', '#6d7f8f', '#c7a27a', '#7d6a5a', '#9aa6a0', '#a57f6a', '#5f6f66'];

/** O notebook: a tela (x, y, w, h por dentro) e a base. */
function notebook(x, y, w, h) {
  return (
    sombra(x + w / 2, y + h + 26, w / 2 + 34, 9) +
    `<rect x="${x - 8}" y="${y - 8}" width="${w + 16}" height="${h + 16}" rx="8" fill="${MOLDURA}"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${TELA}"/>` +
    `<path d="M${x - 26} ${y + h + 10} H${x + w + 26} L${x + w + 12} ${y + h + 22} H${x - 12} Z" fill="#3a3b43"/>` +
    `<rect x="${x + w / 2 - 22}" y="${y + h + 10}" width="44" height="4" rx="2" fill="#24252b"/>`
  );
}

/** O celular em pé: a tela por dentro. */
function celular(x, y, w, h) {
  return (
    sombra(x + w / 2, y + h + 14, w / 2 + 30, 8) +
    `<rect x="${x - 7}" y="${y - 12}" width="${w + 14}" height="${h + 24}" rx="18" fill="${MOLDURA}"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${TELA}"/>` +
    `<rect x="${x + w / 2 - 14}" y="${y - 7}" width="28" height="3" rx="1.5" fill="#1a1b20"/>`
  );
}

/** Um balão de conversa (a ponta embaixo, à esquerda ou à direita). */
function balao(x, y, w, h, cor, ponta = 'esquerda') {
  const px = ponta === 'esquerda' ? x + 16 : x + w - 16;
  const dx = ponta === 'esquerda' ? -6 : 6;
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${cor}"/>` +
    `<path d="M${px - 6} ${y + h - 1} L${px + dx} ${y + h + 10} L${px + 6} ${y + h - 1} Z" fill="${cor}"/>`
  );
}

/** O relógio pequeno dos selos de duração. */
const relogio = (cx, cy, r, cor) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${cor}" stroke-width="1.6"/>` +
  `<path d="M${cx} ${cy - r * 0.55} V${cy} L${cx + r * 0.45} ${cy + r * 0.3}" fill="none" stroke="${cor}" stroke-width="1.6" stroke-linecap="round"/>`;

/** Um selo arredondado com texto (largura pela quantidade de letras). */
function selo(x, y, conteudo, fundo, cor, tamanho = 9) {
  const w = conteudo.length * tamanho * 0.62 + 16;
  return `<rect x="${x}" y="${y}" width="${w}" height="${tamanho + 9}" rx="${(tamanho + 9) / 2}" fill="${fundo}"/>` + texto(x + 8, y + tamanho + 3, conteudo, tamanho, cor);
}

/** O selo centrado em cx (embaixo dos notebooks). */
const seloNoMeio = (cx, y, conteudo, fundo, cor, tamanho = 10) => selo(cx - (conteudo.length * tamanho * 0.62 + 16) / 2, y, conteudo, fundo, cor, tamanho);

/** O código de barras de mentira das etiquetas. */
function barras(x, y, altura) {
  const desvios = [0, 2.5, 4, 7, 8.5, 11, 13.5, 15, 18, 19.5, 22, 25, 26.5, 29, 31, 33.5, 36, 37.5, 40, 43, 44.5, 47];
  return desvios.map((d) => `M${x + d} ${y}v${altura}`).join('');
}

function pontosDaCaderneta() {
  let d = '';
  for (let y = 70; y <= 238; y += 12) d += `M74 ${y}h112M216 ${y}h112`;
  return d;
}

function mesesDaGravura() {
  let d = '';
  for (let i = 0; i < 12; i++) d += `M${152 + i * 10.4} 190v3`;
  return d;
}

const ANO = new Date().getFullYear();

/** Um rabisco de letra à mão (uma linha escrita). */
const rabisco = (x, y, w) => {
  let d = `M${x} ${y}`;
  for (let i = 0; i < w; i += 12) d += ` c3 -5 6 -5 6 0 s3 5 6 0`;
  return `<path class="assinatura fina" d="${d}"/>`;
};

/** O visto (✓) num círculo. */
const visto = (cx, cy, r, fundo, cor = ABETO) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fundo}"/>` +
  `<path d="M${cx - r * 0.45} ${cy + r * 0.02} L${cx - r * 0.1} ${cy + r * 0.38} L${cx + r * 0.5} ${cy - r * 0.35}" fill="none" stroke="${cor}" stroke-width="${Math.max(1.6, r * 0.24)}" stroke-linecap="round" stroke-linejoin="round"/>`;

// ---------------------------------------------------------------- os desenhos

/** Cada vista: a categoria (só a cor do fundo, em CORES) e o desenho. */
export const DESENHOS = {
  // ------------------------------------------------ os itens físicos (os desenhos do protótipo)
  'livro-capa': { categoria: 'ESTUDO', svg: () => livroCapa(false) },
  'livro-guia': {
    categoria: 'ESTUDO',
    svg: () =>
      sombra(200, 258, 106, 9) +
      `<rect x="132" y="46" width="152" height="206" rx="3" fill="#d9d2c3" transform="rotate(-4 200 150)"/>` +
      `<g transform="rotate(3 200 150)">` +
      `<rect x="118" y="40" width="154" height="210" rx="3" fill="${PAPEL}"/>` +
      `<rect x="118" y="40" width="154" height="34" fill="${AZUL}"/>` +
      texto(132, 62, 'GUIA DE LEITURA', 10, '#f4f1ea', 'letter-spacing="1.4"') +
      [0, 1, 2]
        .map(
          (i) =>
            `<circle cx="138" cy="${100 + i * 50}" r="9" fill="#6cc4ff"/>` +
            texto(138, 104.5 + i * 50, '?', 13, ABETO, 'text-anchor="middle"') +
            barra(154, 94 + i * 50, 98) +
            barra(154, 104 + i * 50, 76, 5, CINZA_CLARO) +
            `<rect x="154" y="${120 + i * 50}" width="98" height="1.5" fill="#d4cdbf"/>`,
        )
        .join('') +
      `</g>`,
  },
  pacote: {
    categoria: 'ESTUDO',
    svg: () =>
      sombra(206, 250, 136, 11) +
      `<path d="M90 120 L270 120 L318 92 L138 92 Z" fill="#d6aa79"/>` +
      `<rect x="90" y="120" width="180" height="118" fill="#b98b5c"/>` +
      `<path d="M270 120 L318 92 L318 208 L270 238 Z" fill="#98704a"/>` +
      `<path d="M168 120 L196 120 L244 92 L216 92 Z" fill="#efe2c8" opacity=".7"/>` +
      `<rect x="168" y="120" width="28" height="30" fill="#efe2c8" opacity=".7"/>` +
      `<rect x="112" y="160" width="122" height="62" rx="3" fill="#f7f5f0"/>` +
      barra(124, 170, 62, 5, '#57524a') +
      barra(124, 180, 86, 4) +
      barra(124, 188, 70, 4) +
      `<path d="${barras(124, 200, 15)}" stroke="#262626" stroke-width="1.5"/>`,
  },
  'caderneta-capa': {
    categoria: 'ESTUDO',
    svg: () =>
      sombra(210, 258, 94, 9) +
      `<rect x="147" y="46" width="134" height="208" rx="10" fill="#e7e0d2"/>` +
      `<rect x="142" y="42" width="134" height="208" rx="10" fill="#2a2d33"/>` +
      `<path d="M152 42 H162 V250 H152 A10 10 0 0 1 142 240 V52 A10 10 0 0 1 152 42 Z" fill="#202227"/>` +
      `<rect x="250" y="42" width="8" height="208" fill="#17463d"/>` +
      `<g fill="none" stroke-linecap="round">` +
      `<path d="M172 214 C 196 210 206 192 216 172 S 232 120 240 104" stroke="#000" stroke-width="5" opacity=".45" transform="translate(1 1.6)"/>` +
      `<path class="curva" d="M172 214 C 196 210 206 192 216 172 S 232 120 240 104" stroke-width="4"/>` +
      `<path d="M172 214 C 196 210 206 192 216 172 S 232 120 240 104" stroke="#ffc2b3" stroke-width="1.2" opacity=".7" transform="translate(-.6 -.9)"/>` +
      `</g>` +
      `<circle cx="240" cy="104" r="4.5" fill="${BRASA}"/>` +
      `<path d="M142 42 L212 42 L172 250 L142 250 Z" fill="#fff" opacity=".035"/>`,
  },
  'caderneta-miolo': {
    categoria: 'ESTUDO',
    svg: () =>
      sombra(200, 262, 152, 10) +
      `<rect x="52" y="46" width="296" height="212" rx="10" fill="#2a2d33"/>` +
      `<rect x="60" y="52" width="140" height="200" rx="3" fill="#efe9dc"/>` +
      `<rect x="200" y="52" width="140" height="200" rx="3" fill="${PAPEL}"/>` +
      `<rect x="186" y="52" width="28" height="200" fill="#000" opacity=".07"/>` +
      `<path d="${pontosDaCaderneta()}" class="pontos"/>` +
      `<text x="76" y="96" class="mao" font-size="15">Feedback</text>` +
      `<path class="assinatura fina" d="M76 104 h66 M80 126 h82 M80 150 h64 M80 174 h76 M80 198 h52"/>` +
      `<path class="assinatura" d="M226 226 V96 M226 226 H326"/>` +
      `<path class="curva" d="M230 214 C 254 210 266 198 278 178 S 302 122 318 108" stroke-width="2.4"/>` +
      `<circle cx="318" cy="108" r="3.5" fill="${BRASA}"/>`,
  },
  'livro-capa-autografado': { categoria: 'RECONHECIMENTO', svg: () => livroCapa(true) },
  'livro-dedicatoria': {
    categoria: 'RECONHECIMENTO',
    svg: () =>
      sombra(200, 262, 150, 10) +
      `<rect x="54" y="44" width="292" height="214" rx="6" fill="${AZUL}"/>` +
      `<path d="M62 50 Q130 42 200 54 L200 252 Q130 240 62 248 Z" fill="${PAPEL_2}"/>` +
      `<path d="M338 50 Q270 42 200 54 L200 252 Q270 240 338 248 Z" fill="${PAPEL}"/>` +
      `<path d="M184 52 Q193 53 200 54 L200 252 Q193 251 184 250 Z" fill="#000" opacity=".1"/>` +
      `<path d="M200 54 Q207 53 216 52 L216 250 Q207 251 200 252 Z" fill="#000" opacity=".05"/>` +
      barra(236, 76, 72) +
      barra(250, 86, 44, 4, CINZA_CLARO) +
      `<rect x="94" y="204" width="76" height="28" rx="2" fill="none" stroke="${CINZA}" stroke-width="1.2"/>` +
      texto(132, 222, 'Nº 14 / 30', 11, '#6f695d', 'text-anchor="middle"') +
      `<g transform="rotate(-5 268 160)">` +
      ['Para você,', 'que a sua curva', 'siga subindo.']
        .map((l, i) => `<text class="mao" x="${218 + i * 2}" y="${128 + i * 24}" font-size="${i === 0 ? 17 : 12.5}">${l}</text>`)
        .join('') +
      `<path class="assinatura" d="M234 210 c6 -16 12 -17 11 -2 s8 -13 13 -3 s6 -9 11 1 s8 -8 14 -3 c4 3 12 2 20 -4"/>` +
      `<path class="assinatura fina" d="M230 221 q42 -6 90 -10"/>` +
      `</g>`,
  },
  'livro-caixa': {
    categoria: 'RECONHECIMENTO',
    svg: () =>
      sombra(212, 246, 132, 11) +
      `<path d="M96 112 L274 112 L314 84 L136 84 Z" fill="#d6aa79"/>` +
      `<rect x="96" y="112" width="178" height="124" fill="#b98b5c"/>` +
      `<path d="M274 112 L314 84 L314 206 L274 236 Z" fill="#98704a"/>` +
      `<rect x="96" y="112" width="178" height="5" fill="#000" opacity=".14"/>` +
      `<rect x="96" y="150" width="178" height="52" fill="${ABETO}"/>` +
      `<path d="M274 150 L314 122 L314 174 L274 202 Z" fill="#0a1f1b"/>` +
      texto(178, 171, 'EDIÇÃO AUTOGRAFADA', 9, '#edf2ef', 'text-anchor="middle" letter-spacing="1.6"') +
      texto(178, 192, 'Nº 14 de 30', 14, OURO, 'text-anchor="middle"') +
      `<path class="curva" d="M236 196 c10 -1 16 -6 20 -12 s8 -14 15 -16" stroke-width="2"/>`,
  },
  gravura: {
    categoria: 'RECONHECIMENTO',
    svg: () =>
      sombra(210, 260, 92, 8) +
      `<rect x="132" y="34" width="152" height="215" fill="#f5f2ea"/>` +
      `<rect x="132" y="34" width="152" height="215" fill="none" stroke="#000" opacity=".08"/>` +
      texto(150, 56, ANO, 11, ABETO) +
      `<path d="M150 190 H270 M150 66 V190" stroke="#d6d0c3" stroke-width="1"/>` +
      `<path d="${mesesDaGravura()}" stroke="#b8b1a3" stroke-width="1"/>` +
      `<path class="curva" stroke-width="2.4" d="M152 182 C 160 181 166 176 172 178 S 184 168 190 165 S 202 166 208 156 S 220 141 228 133 S 240 128 246 113 S 258 88 266 80"/>` +
      `<circle cx="266" cy="80" r="3.4" fill="${BRASA}"/>` +
      texto(150, 216, 'Seu nome', 11, ABETO) +
      texto(150, 231, 'Um ano de estudos', 7.5, '#6f695d', 'font-weight="600"') +
      texto(268, 231, 'Nº 014 / 200', 7.5, '#6f695d', 'text-anchor="end" font-weight="600"'),
  },
  'gravura-detalhe': {
    categoria: 'RECONHECIMENTO',
    svg: () =>
      `<g transform="rotate(-6 200 150)">` +
      `<rect x="-10" y="24" width="372" height="270" fill="#000" opacity=".25" transform="translate(4 6)"/>` +
      `<rect x="-10" y="24" width="372" height="270" fill="#f5f2ea"/>` +
      `<path d="M10 214 H340" stroke="#d6d0c3" stroke-width="2"/>` +
      `<path class="curva" stroke-width="6" d="M10 196 C 70 192 104 168 146 138 S 214 70 266 52"/>` +
      `<circle cx="266" cy="52" r="9" fill="${BRASA}"/>` +
      `<circle cx="302" cy="128" r="30" fill="none" stroke="#000" stroke-width="2" opacity=".09"/>` +
      `<circle cx="302" cy="128" r="24" fill="none" stroke="#fff" stroke-width="1.5" opacity=".8"/>` +
      `<path d="M286 140 c8 -1 12 -5 16 -11 s8 -14 14 -16" fill="none" stroke="#000" stroke-width="2.5" opacity=".12" stroke-linecap="round"/>` +
      texto(20, 250, 'Seu nome', 22, ABETO) +
      texto(20, 274, `Um ano de estudos · ${ANO}`, 12, '#6f695d', 'font-weight="600"') +
      texto(338, 274, 'Nº 014 / 200', 16, ABETO, 'text-anchor="end"') +
      `</g>`,
  },
  'gravura-envio': {
    categoria: 'RECONHECIMENTO',
    svg: () =>
      sombra(204, 252, 132, 10) +
      `<g transform="rotate(-3 200 150)">` +
      `<rect x="80" y="64" width="240" height="176" rx="4" fill="#ebe6dc"/>` +
      `<path d="M80 64 L200 120 L320 64" fill="none" stroke="#d1cabd" stroke-width="2"/>` +
      `<rect x="100" y="182" width="98" height="36" rx="2" fill="none" stroke="${ABETO}" stroke-width="2"/>` +
      texto(149, 205, 'NÃO DOBRE', 12, ABETO, 'text-anchor="middle" letter-spacing="1.5"') +
      `<rect x="214" y="150" width="90" height="70" rx="3" fill="#fff"/>` +
      barra(226, 160, 54, 5, '#57524a') +
      barra(226, 170, 66, 4) +
      barra(226, 178, 58, 4) +
      `<path d="${barras(226, 196, 13)}" stroke="#262626" stroke-width="1.5"/>` +
      `<path class="curva" d="M102 164 c10 -1 16 -6 20 -12 s8 -14 15 -16" stroke-width="2"/>` +
      `</g>`,
  },

  // ------------------------------------------------ sua pergunta na próxima live
  'live-pergunta': {
    categoria: 'MENTOR',
    svg: () =>
      celular(150, 34, 100, 228) +
      selo(160, 48, 'PRÓXIMA LIVE', '#ab9dff', '#1b1540', 8) +
      `<circle cx="236" cy="57" r="3.5" fill="#e5484d"/>` +
      balao(170, 84, 72, 64, PAPEL, 'direita') +
      barra(180, 96, 52, 4.5, '#57524a') +
      barra(180, 106, 46, 4.5, CINZA) +
      barra(180, 116, 50, 4.5, CINZA) +
      barra(180, 126, 30, 4.5, CINZA) +
      barra(160, 166, 56, 4, '#4a4b55') +
      barra(160, 175, 40, 4, '#4a4b55') +
      // o campo para escrever e o botão de enviar
      `<rect x="158" y="222" width="62" height="28" rx="14" fill="#2f3038"/>` +
      texto(168, 239.5, 'Sua pergunta', 7.5, '#9a98a6', 'font-weight="600"') +
      `<circle cx="234" cy="236" r="14" fill="#ab9dff"/>` +
      `<path d="M228 236 h11 m-4.5 -5 l5 5 l-5 5" fill="none" stroke="#1b1540" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  'live-ao-vivo': {
    categoria: 'MENTOR',
    svg: () =>
      notebook(78, 54, 244, 150) +
      // o vídeo da live
      `<rect x="84" y="60" width="164" height="138" rx="3" fill="#2b2640"/>` +
      `<g clip-path="url(#live)"><clipPath id="live"><rect x="84" y="60" width="164" height="138" rx="3"/></clipPath>` +
      pessoa(166, 202, 3.2, '#8e8a80') +
      `</g>` +
      `<rect x="92" y="68" width="58" height="16" rx="4" fill="#e5484d"/>` +
      `<circle cx="101" cy="76" r="3" fill="#fff"/>` +
      texto(108, 79.5, 'AO VIVO', 8, '#fff', 'letter-spacing=".8"') +
      // o chat
      balao(254, 66, 62, 24, '#3a3b43', 'esquerda') +
      barra(262, 75, 40, 4, '#6b6c78') +
      balao(254, 100, 62, 24, '#3a3b43', 'esquerda') +
      barra(262, 109, 46, 4, '#6b6c78') +
      balao(254, 136, 62, 40, '#ab9dff', 'esquerda') +
      texto(262, 149, 'Sua pergunta', 7.5, '#1b1540') +
      barra(262, 156, 44, 4, '#6a5fb0') +
      barra(262, 164, 34, 4, '#6a5fb0'),
  },
  'live-video': {
    categoria: 'MENTOR',
    svg: () =>
      celular(150, 34, 100, 228) +
      `<clipPath id="video"><rect x="150" y="34" width="100" height="228" rx="10"/></clipPath>` +
      `<g clip-path="url(#video)">` +
      `<rect x="150" y="34" width="100" height="228" fill="#2b2640"/>` +
      pessoa(200, 268, 3.4, '#8e8a80') +
      `<rect x="150" y="190" width="100" height="72" fill="#000" opacity=".35"/>` +
      `</g>` +
      `<circle cx="200" cy="128" r="22" fill="${PAPEL}" opacity=".95"/>` +
      `<path d="M193 116 L213 128 L193 140 Z" fill="#2b2640"/>` +
      texto(160, 216, 'A resposta', 10, '#fff') +
      texto(160, 229, 'em vídeo curto', 10, '#fff') +
      `<rect x="160" y="242" width="80" height="3" rx="1.5" fill="#fff" opacity=".3"/>` +
      `<rect x="160" y="242" width="30" height="3" rx="1.5" fill="#ab9dff"/>`,
  },

  // ------------------------------------------------ acesso antecipado
  'antecipado-selo': {
    categoria: 'ESTUDO',
    svg: () =>
      sombra(200, 236, 130, 10) +
      `<clipPath id="capa"><rect x="80" y="62" width="240" height="135" rx="8"/></clipPath>` +
      `<g clip-path="url(#capa)">` +
      `<rect x="80" y="62" width="240" height="135" fill="${AZUL}"/>` +
      `<path d="M80 62 H220 L150 197 H80 Z" fill="#fff" opacity=".05"/>` +
      `<path class="curva" d="M92 182 C 140 178 170 150 196 124 S 244 80 300 74" stroke-width="5"/>` +
      `<circle cx="300" cy="74" r="7" fill="${BRASA}"/>` +
      barra(96, 82, 84, 8, PAPEL) +
      barra(96, 96, 56, 8, PAPEL) +
      `</g>` +
      selo(96, 118, 'ANTECIPADO', '#6cc4ff', ABETO, 9.5) +
      `<rect x="134" y="210" width="132" height="28" rx="14" fill="${PAPEL}"/>` +
      relogio(152, 224, 7, ABETO) +
      texto(166, 228.5, '7 dias antes', 11.5, ABETO),
  },
  'antecipado-calendario': {
    categoria: 'ESTUDO',
    svg: () => {
      let dias = '';
      const x0 = 108;
      const y0 = 92;
      for (let i = 0; i < 21; i++) {
        const col = i % 7;
        const lin = Math.floor(i / 7);
        const x = x0 + col * 27;
        const y = y0 + lin * 30;
        const antes = i >= 6 && i < 13;
        const lancamento = i === 13;
        dias += `<rect x="${x}" y="${y}" width="23" height="25" rx="4" fill="${antes ? '#6cc4ff' : lancamento ? PAPEL : '#e4ddcf'}" ${lancamento ? `stroke="${BRASA}" stroke-width="2"` : ''}/>`;
        dias += texto(x + 11.5, y + 16.5, String(i + 3), 9, antes ? ABETO : '#6f695d', 'text-anchor="middle"');
      }
      return (
        sombra(200, 262, 112, 9) +
        `<rect x="96" y="42" width="208" height="214" rx="10" fill="${PAPEL}"/>` +
        `<path d="M96 52 a10 10 0 0 1 10 -10 h188 a10 10 0 0 1 10 10 v24 h-208 Z" fill="${AZUL}"/>` +
        texto(110, 64, 'O PRÓXIMO CONTEÚDO', 9.5, '#f4f1ea', 'letter-spacing="1.4"') +
        dias +
        `<rect x="110" y="190" width="12" height="12" rx="3" fill="#6cc4ff"/>` +
        texto(128, 200, 'Abre para você', 9.5, ABETO) +
        `<rect x="110" y="212" width="12" height="12" rx="3" fill="${PAPEL}" stroke="${BRASA}" stroke-width="2"/>` +
        texto(128, 222, 'Abre para todos', 9.5, ABETO) +
        `<path class="curva" d="M228 238 c14 -2 22 -10 30 -22 s14 -22 26 -26" stroke-width="2.6"/>`
      );
    },
  },
  'antecipado-inicio': {
    categoria: 'ESTUDO',
    svg: () => {
      let cartoes = '';
      for (let i = 0; i < 4; i++) {
        const x = 90 + i * 57;
        cartoes += `<rect x="${x}" y="160" width="50" height="30" rx="3" fill="${['#2d4f73', '#3a3b43', '#3a3b43', '#3a3b43'][i]}"/>`;
      }
      return (
        notebook(82, 56, 236, 146) +
        // o destaque do início, com a curva
        `<rect x="88" y="62" width="224" height="88" rx="2" fill="${AZUL}"/>` +
        `<path class="curva" d="M196 140 C 236 136 252 110 268 92 S 292 72 306 70" stroke-width="3"/>` +
        barra(100, 82, 76, 7, PAPEL) +
        barra(100, 94, 52, 7, PAPEL) +
        barra(100, 112, 70, 4, '#8fa3b8') +
        `<rect x="100" y="126" width="40" height="13" rx="6.5" fill="${PAPEL}"/>` +
        cartoes +
        `<rect x="90" y="160" width="50" height="30" rx="3" fill="none" stroke="#6cc4ff" stroke-width="1.6"/>` +
        `<rect x="93" y="163" width="36" height="10" rx="2" fill="#6cc4ff"/>` +
        texto(96, 170.5, 'Antecipado', 5.6, ABETO)
      );
    },
  },

  // ------------------------------------------------ aula bônus
  'bonus-player': {
    categoria: 'ESTUDO',
    svg: () =>
      sombra(200, 250, 140, 10) +
      `<rect x="68" y="50" width="264" height="148" rx="10" fill="${AZUL}"/>` +
      `<path d="M68 60 a10 10 0 0 1 10 -10 h120 l-60 148 h-60 a10 10 0 0 1 -10 -10 Z" fill="#fff" opacity=".04"/>` +
      `<circle cx="200" cy="120" r="26" fill="${PAPEL}"/>` +
      `<path d="M192 106 L214 120 L192 134 Z" fill="${AZUL}"/>` +
      selo(80, 62, 'AULA BÔNUS', '#6cc4ff', ABETO, 8.5) +
      `<rect x="80" y="182" width="240" height="4" rx="2" fill="#fff" opacity=".25"/>` +
      `<rect x="80" y="182" width="64" height="4" rx="2" fill="#6cc4ff"/>` +
      `<circle cx="144" cy="184" r="5" fill="#fff"/>` +
      barra(68, 212, 168, 9, PAPEL) +
      barra(68, 228, 112, 6, '#8fa3b8'),
  },
  'bonus-duracao': {
    categoria: 'ESTUDO',
    svg: () => {
      const cx = 200;
      const cy = 132;
      const r = 84;
      const ponto = (min, raio) => {
        const a = ((min / 60) * 360 - 90) * (Math.PI / 180);
        return [cx + raio * Math.cos(a), cy + raio * Math.sin(a)];
      };
      const fatia = (de, ate, raio) => {
        const [x1, y1] = ponto(de, raio);
        const [x2, y2] = ponto(ate, raio);
        return `M${cx} ${cy} L${x1.toFixed(1)} ${y1.toFixed(1)} A${raio} ${raio} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
      };
      let marcas = '';
      for (let m = 0; m < 60; m += 5) {
        const [x1, y1] = ponto(m, r - 8);
        const [x2, y2] = ponto(m, r - (m % 15 === 0 ? 18 : 13));
        marcas += `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`;
      }
      const [px, py] = ponto(20, r - 22);
      return (
        sombra(200, 236, 90, 8) +
        `<circle cx="${cx}" cy="${cy + 4}" r="${r}" fill="#000" opacity=".3"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${PAPEL}"/>` +
        `<path d="${fatia(0, 20, r - 6)}" fill="#6cc4ff" opacity=".35"/>` +
        `<path d="${fatia(15, 20, r - 6)}" fill="#6cc4ff"/>` +
        `<path d="${marcas}" stroke="${ABETO}" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M${cx} ${cy} L${px.toFixed(1)} ${py.toFixed(1)}" stroke="${ABETO}" stroke-width="4" stroke-linecap="round"/>` +
        `<circle cx="${cx}" cy="${cy}" r="6" fill="${ABETO}"/>` +
        `<rect x="140" y="246" width="120" height="30" rx="15" fill="${PAPEL}"/>` +
        texto(200, 266.5, '15 a 20 min', 13, ABETO, 'text-anchor="middle"')
      );
    },
  },
  'bonus-lista': {
    categoria: 'ESTUDO',
    svg: () => {
      let linhas = '';
      for (let i = 0; i < 4; i++) {
        const y = 92 + i * 40;
        const bonus = i === 0;
        linhas +=
          `<rect x="160" y="${y}" width="40" height="28" rx="3" fill="${bonus ? AZUL : '#3a3b43'}"/>` +
          barra(206, y + 6, bonus ? 36 : 34, 4.5, bonus ? '#e6e3dc' : '#5b5c66') +
          barra(206, y + 15, bonus ? 26 : 24, 4, '#4a4b55');
        if (bonus) linhas += `<rect x="163" y="${y + 3}" width="24" height="8" rx="2" fill="#6cc4ff"/>` + texto(166, y + 9.2, 'BÔNUS', 5, ABETO);
      }
      return (
        celular(150, 34, 100, 228) +
        texto(160, 66, 'Minha lista', 12, '#fff') +
        `<path d="M230 56 h10 v14 l-5 -4 l-5 4 Z" fill="#6cc4ff"/>` +
        linhas +
        `<rect x="156" y="88" width="88" height="36" rx="5" fill="none" stroke="#6cc4ff" stroke-width="1.4"/>`
      );
    },
  },

  // ------------------------------------------------ kit de planejamento
  'kit-capa': {
    categoria: 'ESTUDO',
    svg: () =>
      sombra(204, 262, 96, 9) +
      `<rect x="140" y="40" width="148" height="214" rx="3" fill="#d9d2c3" transform="rotate(5 214 147)"/>` +
      `<rect x="126" y="32" width="148" height="218" rx="3" fill="${PAPEL}"/>` +
      `<rect x="126" y="32" width="148" height="78" fill="${ABETO}"/>` +
      texto(140, 62, 'KIT DE', 10, '#edf2ef', 'letter-spacing="1.6"') +
      texto(140, 78, 'PLANEJAMENTO', 12.5, '#edf2ef', 'letter-spacing="1"') +
      texto(140, 96, 'do líder', 9, '#9fc2b8', 'font-weight="600"') +
      `<path class="curva" d="M142 214 C 170 210 186 190 202 168 S 230 124 258 116" stroke-width="3.4"/>` +
      `<circle cx="258" cy="116" r="5" fill="${BRASA}"/>` +
      texto(140, 236, '6 MODELOS', 10, ABETO, 'letter-spacing="1.4"') +
      `<rect x="238" y="222" width="46" height="22" rx="3" fill="#c2364b"/>` +
      texto(261, 237.5, 'PDF', 11, '#fff', 'text-anchor="middle" letter-spacing="1"'),
  },
  'kit-modelos': {
    categoria: 'ESTUDO',
    svg: () => {
      const nomes = ['1:1', 'Feedback', 'Metas', 'Delegação', 'Reunião', 'PDI'];
      const cores = ['#6cc4ff', '#ffc94d', '#6fdcc0', '#ff9fc6', '#ab9dff', BRASA];
      let cartoes = '';
      nomes.forEach((nome, i) => {
        const x = 70 + (i % 3) * 90;
        const y = 44 + Math.floor(i / 3) * 112;
        cartoes +=
          `<rect x="${x + 2}" y="${y + 4}" width="80" height="100" rx="6" fill="#000" opacity=".25"/>` +
          `<rect x="${x}" y="${y}" width="80" height="100" rx="6" fill="${PAPEL}"/>` +
          `<path d="M${x} ${y + 6} a6 6 0 0 1 6 -6 h68 a6 6 0 0 1 6 6 v4 h-80 Z" fill="${cores[i]}"/>` +
          texto(x + 10, y + 30, nome, nome.length > 7 ? 10 : 11.5, ABETO) +
          barra(x + 10, y + 44, 58, 4, CINZA_CLARO) +
          barra(x + 10, y + 54, 46, 4, CINZA_CLARO) +
          barra(x + 10, y + 64, 52, 4, CINZA_CLARO) +
          `<rect x="${x + 10}" y="${y + 78}" width="9" height="9" rx="2" fill="none" stroke="${CINZA}" stroke-width="1.3"/>` +
          barra(x + 24, y + 80.5, 34, 4, CINZA_CLARO);
      });
      return sombra(200, 268, 140, 8) + cartoes;
    },
  },
  'kit-1a1': {
    categoria: 'ESTUDO',
    svg: () => {
      const secao = (y, titulo, n, marcados) => {
        let s = texto(132, y, titulo, 8.5, ABETO, 'letter-spacing=".6"');
        for (let i = 0; i < n; i++) {
          const ly = y + 16 + i * 15;
          s += `<rect x="132" y="${ly - 8}" width="9" height="9" rx="2" fill="none" stroke="${CINZA}" stroke-width="1.3"/>`;
          if (i < marcados) s += `<path d="M134 ${ly - 3.5} l2.5 2.5 l5 -6" fill="none" stroke="#1f2f6b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
          s += rabisco(148, ly - 3, 70 + ((i * 23) % 40));
        }
        return s;
      };
      return (
        sombra(200, 262, 100, 8) +
        `<rect x="116" y="30" width="168" height="228" rx="3" fill="${PAPEL}"/>` +
        `<rect x="116" y="30" width="168" height="6" fill="#6cc4ff"/>` +
        texto(132, 66, '1:1', 24, ABETO) +
        texto(184, 54, 'com', 8, '#6f695d', 'font-weight="600"') +
        `<text x="184" y="68" class="mao" font-size="13">Ana</text>` +
        `<path d="M132 78 H268" stroke="#d6d0c3" stroke-width="1"/>` +
        secao(98, 'COMO VOCÊ ESTÁ', 1, 1) +
        secao(140, 'PAUTA', 2, 2) +
        secao(197, 'PRÓXIMOS PASSOS', 2, 1)
      );
    },
  },

  // ------------------------------------------------ carta de reconhecimento
  'carta-folha': {
    categoria: 'RECONHECIMENTO',
    svg: () => {
      let corpo = '';
      [196, 180, 190, 150, 186, 170, 120].forEach((w, i) => (corpo += barra(134, 92 + i * 13, w * 0.68, 4, CINZA_CLARO)));
      return (
        sombra(204, 262, 100, 9) +
        `<g transform="rotate(-2 200 150)">` +
        `<rect x="112" y="28" width="176" height="232" rx="3" fill="${PAPEL}"/>` +
        `<path class="curva" d="M134 64 c8 -1 12 -5 16 -11 s8 -14 15 -16" stroke-width="2.4"/>` +
        barra(172, 48, 60, 5, '#57524a') +
        barra(172, 58, 40, 4) +
        corpo +
        `<text x="134" y="204" class="mao" font-size="11">Equipe da plataforma</text>` +
        `<path class="assinatura fina" d="M134 212 q46 -5 98 -8"/>` +
        `</g>` +
        `<circle cx="262" cy="238" r="24" fill="#c2466f"/>` +
        `<circle cx="262" cy="238" r="24" fill="#ff9fc6" opacity=".55"/>` +
        `<circle cx="262" cy="238" r="17" fill="none" stroke="#7a1f40" stroke-width="1.2" opacity=".6"/>` +
        `<path d="M252 246 c6 0 9 -4 11 -8 s4 -9 9 -10" fill="none" stroke="#5a1430" stroke-width="2.6" stroke-linecap="round"/>`
      );
    },
  },
  'carta-conquistas': {
    categoria: 'RECONHECIMENTO',
    svg: () => {
      let itens = '';
      [108, 92, 102, 80].forEach((w, i) => {
        const y = 96 + i * 36;
        itens += visto(146, y, 10, '#ff9fc6', '#5a1430') + barra(164, y - 7, w, 5.5, '#57524a') + barra(164, y + 3, w * 0.55, 4, CINZA_CLARO);
      });
      return (
        sombra(200, 262, 100, 9) +
        `<rect x="116" y="30" width="168" height="228" rx="3" fill="${PAPEL}"/>` +
        texto(132, 58, 'Conteúdos', 14, ABETO) +
        texto(132, 74, 'concluídos', 14, ABETO) +
        `<path d="M132 82 H268" stroke="#d6d0c3" stroke-width="1"/>` +
        itens +
        `<path class="curva" d="M226 244 c10 -1 16 -6 20 -12 s8 -14 15 -16" stroke-width="2.2"/>`
      );
    },
  },
  'carta-envio': {
    categoria: 'RECONHECIMENTO',
    svg: () => {
      const etiqueta = (x, y, nome) =>
        `<rect x="${x + 2}" y="${y + 4}" width="${nome.length * 7.2 + 44}" height="30" rx="15" fill="#000" opacity=".25"/>` +
        `<rect x="${x}" y="${y}" width="${nome.length * 7.2 + 44}" height="30" rx="15" fill="${PAPEL}"/>` +
        `<circle cx="${x + 16}" cy="${y + 15}" r="9" fill="#ff9fc6"/>` +
        pessoa(x + 16, y + 22, 0.42, '#5a1430') +
        texto(x + 32, y + 19.5, nome, 11.5, ABETO);
      return (
        sombra(200, 250, 120, 9) +
        `<path d="M200 120 C 160 104 140 84 126 70" fill="none" stroke="${PAPEL}" stroke-width="2" stroke-dasharray="4 4" opacity=".7"/>` +
        `<path d="M200 120 C 240 104 262 90 278 78" fill="none" stroke="${PAPEL}" stroke-width="2" stroke-dasharray="4 4" opacity=".7"/>` +
        `<rect x="112" y="118" width="176" height="118" rx="6" fill="#ebe6dc"/>` +
        `<path d="M112 124 L200 184 L288 124" fill="none" stroke="#d1cabd" stroke-width="2.4"/>` +
        `<path d="M112 236 L178 172 M288 236 L222 172" stroke="#d1cabd" stroke-width="1.6"/>` +
        `<circle cx="200" cy="186" r="15" fill="#c2466f"/>` +
        `<path d="M193 190 c4 0 6 -3 7 -6 s3 -6 6 -7" fill="none" stroke="#5a1430" stroke-width="2.2" stroke-linecap="round"/>` +
        etiqueta(70, 46, 'Você') +
        etiqueta(208, 56, 'Gestor ou RH')
      );
    },
  },

  // ------------------------------------------------ clube do livro com o mentor
  'clube-livro': {
    categoria: 'MENTOR',
    svg: () =>
      sombra(200, 258, 112, 9) +
      `<path d="M150 62 L162 54 L162 250 L150 256 Z" fill="#251f45"/>` +
      `<rect x="162" y="54" width="122" height="196" rx="3" fill="#3b3170"/>` +
      `<rect x="162" y="54" width="8" height="196" fill="#000" opacity=".2"/>` +
      barra(180, 78, 86, 9, PAPEL) +
      barra(180, 94, 58, 9, PAPEL) +
      `<circle cx="223" cy="164" r="34" fill="${OURO}"/>` +
      `<path class="curva" d="M196 196 c12 -1 20 -8 26 -16 s10 -18 20 -22" stroke="#251f45" stroke-width="3"/>` +
      `<path d="M162 54 L224 54 L190 250 L162 250 Z" fill="#fff" opacity=".05"/>` +
      balao(74, 74, 66, 40, PAPEL, 'direita') +
      barra(86, 86, 42, 5, '#57524a') +
      barra(86, 96, 30, 5, CINZA) +
      balao(286, 120, 50, 34, '#ab9dff', 'esquerda') +
      `<circle cx="300" cy="137" r="3.2" fill="#1b1540"/><circle cx="311" cy="137" r="3.2" fill="#1b1540"/><circle cx="322" cy="137" r="3.2" fill="#1b1540"/>` +
      balao(82, 176, 56, 32, '#e4ddcf', 'direita') +
      barra(92, 187, 36, 5, CINZA),
  },
  'clube-encontro': {
    categoria: 'MENTOR',
    svg: () => {
      let grade = '';
      const x0 = 80;
      const y0 = 58;
      const w = 46;
      const h = 34;
      for (let i = 0; i < 20; i++) {
        const x = x0 + (i % 5) * (w + 3);
        const y = y0 + Math.floor(i / 5) * (h + 3);
        grade += quadro(x, y, w, h, TONS[(i * 3) % TONS.length], i === 7 ? '#ab9dff' : null);
      }
      return notebook(76, 54, 248, 148) + grade + seloNoMeio(200, 244, '20 líderes · 1 hora', PAPEL, ABETO);
    },
  },
  'clube-convite': {
    categoria: 'MENTOR',
    svg: () =>
      sombra(200, 262, 112, 9) +
      `<rect x="92" y="36" width="216" height="216" rx="12" fill="${PAPEL}"/>` +
      `<path d="M92 48 a12 12 0 0 1 12 -12 h192 a12 12 0 0 1 12 12 v26 h-216 Z" fill="#3b3170"/>` +
      `<rect x="108" y="48" width="22" height="16" rx="2" fill="none" stroke="#fff" stroke-width="1.8"/>` +
      `<path d="M108 50 l11 8 l11 -8" fill="none" stroke="#fff" stroke-width="1.8"/>` +
      texto(140, 61, 'Clube do livro', 12, '#fff') +
      texto(110, 102, 'O encontro é amanhã', 11, ABETO) +
      barra(110, 114, 160, 4.5, CINZA_CLARO) +
      barra(110, 124, 132, 4.5, CINZA_CLARO) +
      barra(110, 134, 146, 4.5, CINZA_CLARO) +
      `<rect x="108" y="154" width="184" height="36" rx="18" fill="#ab9dff"/>` +
      texto(200, 176.5, 'Entrar na sala', 12, '#1b1540', 'text-anchor="middle"') +
      `<rect x="110" y="206" width="54" height="24" rx="12" fill="#e4ddcf"/>` +
      relogio(124, 218, 6, ABETO) +
      texto(135, 222, '1 h', 10, ABETO),
  },

  // ------------------------------------------------ mentoria em grupo
  'mentoria-desafio': {
    categoria: 'MENTOR',
    svg: () =>
      sombra(200, 262, 116, 9) +
      `<rect x="88" y="34" width="224" height="220" rx="12" fill="${PAPEL}"/>` +
      texto(106, 64, 'O desafio que você', 13, ABETO) +
      texto(106, 80, 'quer levar', 13, ABETO) +
      `<rect x="104" y="94" width="192" height="98" rx="8" fill="#fff" stroke="#d6d0c3" stroke-width="1.2"/>` +
      rabisco(116, 114, 150) +
      rabisco(116, 132, 166) +
      rabisco(116, 150, 120) +
      rabisco(116, 168, 140) +
      `<rect x="104" y="206" width="192" height="34" rx="17" fill="#ab9dff"/>` +
      texto(200, 227.5, 'Enviar ao mentor', 11.5, '#1b1540', 'text-anchor="middle"'),
  },
  'mentoria-sala': {
    categoria: 'MENTOR',
    svg: () => {
      let grade = '';
      for (let i = 0; i < 12; i++) {
        const x = 200 + (i % 4) * 31;
        const y = 58 + Math.floor(i / 4) * 47;
        grade += quadro(x, y, 28, 44, TONS[(i * 5) % TONS.length]);
      }
      return notebook(76, 54, 248, 148) + quadro(80, 58, 116, 140, '#9a8fd0', '#ab9dff') + grade + seloNoMeio(200, 244, '8 a 15 líderes · 2 horas', PAPEL, ABETO);
    },
  },
  'mentoria-quadro': {
    categoria: 'MENTOR',
    svg: () => {
      const nota = (x, y, cor, giro) =>
        `<g transform="rotate(${giro} ${x + 21} ${y + 21})"><rect x="${x + 1.5}" y="${y + 3}" width="42" height="42" fill="#000" opacity=".12"/>` +
        `<rect x="${x}" y="${y}" width="42" height="42" fill="${cor}"/>` +
        barra(x + 7, y + 12, 26, 3.5, '#00000040') +
        barra(x + 7, y + 20, 20, 3.5, '#00000040') +
        `</g>`;
      return (
        sombra(200, 250, 140, 9) +
        `<rect x="66" y="36" width="268" height="190" rx="6" fill="#d7d9de"/>` +
        `<rect x="72" y="42" width="256" height="178" rx="3" fill="#fbfbf8"/>` +
        nota(88, 58, '#ffd66b', -4) +
        nota(138, 54, '#ff9fc6', 3) +
        nota(88, 112, '#6cc4ff', 2) +
        nota(138, 108, '#6fdcc0', -3) +
        nota(188, 60, '#ab9dff', -2) +
        `<path d="M196 206 C 232 202 252 176 270 150 S 296 92 318 80" fill="none" stroke="${BRASA}" stroke-width="3" stroke-linecap="round"/>` +
        `<path d="M196 206 H320 M196 206 V120" stroke="#9a9ca3" stroke-width="1.4"/>` +
        `<rect x="150" y="226" width="100" height="8" rx="3" fill="#b9bbc1"/>` +
        `<rect x="164" y="220" width="30" height="6" rx="3" fill="${BRASA}"/>` +
        `<rect x="200" y="220" width="30" height="6" rx="3" fill="#1f3f5f"/>`
      );
    },
  },

  // ------------------------------------------------ sessão individual com um mentor
  'sessao-agenda': {
    categoria: 'MENTOR',
    svg: () => {
      const horas = ['09:00', '10:30', '11:15', '14:00', '15:30', '17:00'];
      let chips = '';
      horas.forEach((h, i) => {
        const x = 108 + (i % 3) * 64;
        const y = 132 + Math.floor(i / 3) * 44;
        const escolhido = i === 3;
        const ocupado = i === 1 || i === 5;
        chips +=
          `<rect x="${x}" y="${y}" width="56" height="32" rx="8" fill="${escolhido ? '#ab9dff' : ocupado ? '#e4ddcf' : '#fff'}" stroke="${escolhido ? '#ab9dff' : '#d6d0c3'}" stroke-width="1.2"/>` +
          texto(x + 28, y + 20.5, h, 11, ocupado ? '#b3ad9f' : ABETO, `text-anchor="middle" ${ocupado ? 'text-decoration="line-through"' : ''}`);
      });
      return (
        sombra(200, 262, 116, 9) +
        `<rect x="92" y="36" width="216" height="220" rx="12" fill="${PAPEL}"/>` +
        texto(108, 66, 'Horários abertos', 13, ABETO) +
        texto(108, 82, 'neste mês', 9.5, '#6f695d', 'font-weight="600"') +
        `<rect x="232" y="54" width="62" height="24" rx="12" fill="#e4ddcf"/>` +
        relogio(246, 66, 6, ABETO) +
        texto(257, 70, '45 min', 9.5, ABETO) +
        `<path d="M108 96 H292" stroke="#d6d0c3" stroke-width="1"/>` +
        texto(108, 118, 'Quinta, 14', 10, ABETO) +
        chips
      );
    },
  },
  'sessao-chamada': {
    categoria: 'MENTOR',
    svg: () =>
      notebook(76, 54, 248, 148) +
      quadro(82, 62, 116, 112, '#9a8fd0', '#ab9dff') +
      quadro(202, 62, 116, 112, '#b98b5c') +
      selo(88, 154, 'Mentor', '#00000080', '#fff', 8) +
      selo(208, 154, 'Você', '#00000080', '#fff', 8) +
      `<circle cx="176" cy="188" r="8" fill="#3a3b43"/><circle cx="200" cy="188" r="8" fill="#3a3b43"/>` +
      `<circle cx="224" cy="188" r="8" fill="#e5484d"/>` +
      `<rect x="172" y="185" width="8" height="6" rx="1.5" fill="#cfcdd6"/>` +
      `<rect x="197" y="183" width="6" height="9" rx="3" fill="#cfcdd6"/>` +
      `<path d="M219 189 q5 -4 10 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>` +
      seloNoMeio(200, 244, '45 minutos, a sós', PAPEL, ABETO),
  },
  'sessao-desafio': {
    categoria: 'MENTOR',
    svg: () =>
      sombra(200, 262, 104, 9) +
      `<circle cx="200" cy="118" r="62" fill="${OURO}" opacity=".18"/>` +
      `<path d="M200 66 a42 42 0 0 1 24 76 c-6 5 -8 10 -8 18 h-32 c0 -8 -2 -13 -8 -18 a42 42 0 0 1 24 -76 Z" fill="${OURO}"/>` +
      `<path d="M188 160 v-24 q12 -14 24 0 v24" fill="none" stroke="#b8862a" stroke-width="2"/>` +
      `<rect x="182" y="162" width="36" height="10" rx="3" fill="#cfcbc2"/>` +
      `<rect x="184" y="174" width="32" height="10" rx="3" fill="#b9b5ac"/>` +
      `<rect x="190" y="186" width="20" height="8" rx="3" fill="#9a968e"/>` +
      `<path d="M174 74 a40 40 0 0 0 -10 26" fill="none" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/>` +
      balao(70, 186, 104, 52, PAPEL, 'direita') +
      barra(82, 200, 76, 5, '#57524a') +
      barra(82, 211, 64, 5, CINZA) +
      barra(82, 222, 48, 5, CINZA) +
      balao(226, 186, 104, 52, '#ab9dff', 'esquerda') +
      barra(238, 200, 74, 5, '#1b1540') +
      barra(238, 211, 60, 5, '#6a5fb0') +
      barra(238, 222, 70, 5, '#6a5fb0'),
  },
};

function livroCapa(autografado) {
  return (
    sombra(210, 258, 98, 9) +
    sombra(210, 258, 70, 5) +
    `<path d="M128 52 L142 42 L142 254 L128 262 Z" fill="#132a40"/>` +
    `<rect x="142" y="42" width="140" height="212" rx="3" fill="${AZUL}"/>` +
    `<rect x="142" y="42" width="9" height="212" fill="#000" opacity=".2"/>` +
    barra(162, 66, 100, 10, '#f4f1ea') +
    barra(162, 84, 68, 10, '#f4f1ea') +
    `<circle cx="214" cy="152" r="40" fill="#f2c14e"/>` +
    `<rect x="160" y="196" width="108" height="3" rx="1.5" fill="#f4f1ea" opacity=".5"/>` +
    `<rect x="162" y="228" width="58" height="6" rx="3" fill="#f4f1ea" opacity=".6"/>` +
    `<path d="M142 42 L214 42 L172 254 L142 254 Z" fill="#fff" opacity=".05"/>` +
    (autografado
      ? `<g transform="rotate(-12 260 214)">` +
        `<circle cx="260" cy="214" r="27" fill="${OURO}"/>` +
        `<circle cx="260" cy="214" r="22" fill="none" stroke="#1b1406" stroke-width="1" stroke-dasharray="2 3" opacity=".55"/>` +
        `<path class="assinatura escura" d="M244 218 c5 -12 9 -12 8 -1 s7 -10 10 -2 s5 -7 9 1 s6 -5 10 -3"/>` +
        `</g>`
      : '')
  );
}

/** As fotos de cada item, na ordem da galeria, com a legenda (o texto alternativo). */
export const FOTOS_DOS_ITENS = {
  caderneta: [
    ['caderneta-capa', 'A capa dura, com a curva da carreira em relevo'],
    ['caderneta-miolo', 'As páginas pontilhadas, abertas'],
    ['pacote', 'A embalagem de envio, com a etiqueta'],
  ],
  livro: [
    ['livro-capa', 'O livro do trimestre (a capa muda a cada trimestre)'],
    ['livro-guia', 'O guia de leitura de 4 páginas, com as perguntas do mentor'],
    ['pacote', 'A embalagem da livraria, com a etiqueta'],
  ],
  'livro-autografado': [
    ['livro-capa-autografado', 'O livro do trimestre, com o selo de autografado'],
    ['livro-dedicatoria', 'A dedicatória com o seu nome, escrita à mão pelo mentor'],
    ['livro-caixa', 'A caixa numerada da edição autografada'],
  ],
  'edicao-numerada': [
    ['gravura', 'A gravura em papel de algodão, com a curva do seu ano'],
    ['gravura-detalhe', 'O detalhe: o seu nome e o número do exemplar'],
    ['gravura-envio', 'O envelope rígido de envio, para não dobrar'],
  ],
  'pergunta-na-live': [
    ['live-pergunta', 'Você escreve a pergunta pelo portal'],
    ['live-ao-vivo', 'O mentor responde ao vivo, na live do portal'],
    ['live-video', 'Se não der tempo ao vivo, a resposta chega num vídeo curto'],
  ],
  'acesso-antecipado': [
    ['antecipado-selo', 'O próximo conteúdo, com o selo Antecipado'],
    ['antecipado-calendario', 'Ele abre para você 7 dias antes de abrir para todos'],
    ['antecipado-inicio', 'Ele aparece no início do portal'],
  ],
  'aula-bonus': [
    ['bonus-player', 'A aula bônus, que não está no catálogo'],
    ['bonus-duracao', 'Uma aula de 15 a 20 minutos'],
    ['bonus-lista', 'Ela fica no seu portal para você rever quando quiser'],
  ],
  'kit-planejamento': [
    ['kit-capa', 'O kit em PDF, com 6 modelos'],
    ['kit-modelos', 'Os modelos: 1:1, feedback, metas, delegação, reunião e PDI'],
    ['kit-1a1', 'O modelo do 1:1, preenchido'],
  ],
  carta: [
    ['carta-folha', 'A carta assinada pela equipe da plataforma'],
    ['carta-conquistas', 'Os conteúdos que você concluiu'],
    ['carta-envio', 'Ela vai para o seu e-mail e, se você quiser, para o seu gestor ou o RH'],
  ],
  'clube-do-livro': [
    ['clube-livro', 'O livro do trimestre, para conversar em grupo'],
    ['clube-encontro', 'O encontro on-line, com até 20 líderes e 1 hora'],
    ['clube-convite', 'O link da sala chega por e-mail um dia antes'],
  ],
  'mentoria-grupo': [
    ['mentoria-desafio', 'Antes do encontro, você manda o desafio que quer levar'],
    ['mentoria-sala', 'A turma on-line: o mentor e de 8 a 15 líderes'],
    ['mentoria-quadro', 'O mentor prepara a conversa com os desafios da turma'],
  ],
  'sessao-individual': [
    ['sessao-agenda', 'Você escolhe um dos horários que os mentores abriram'],
    ['sessao-chamada', '45 minutos a sós com o mentor, on-line'],
    ['sessao-desafio', 'A conversa é sobre o desafio que você escolher'],
  ],
};

/** O estilo dos desenhos (as mesmas classes do protótipo). */
export const ESTILO = `
  .sombra { fill: #000; opacity: .35; }
  .curva { fill: none; stroke: ${BRASA}; stroke-linecap: round; stroke-linejoin: round; }
  .mao { fill: #1f2f6b; font-family: 'Segoe Script', 'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', cursive; }
  .assinatura { fill: none; stroke: #1f2f6b; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .assinatura.fina { stroke-width: 1.2; opacity: .75; }
  .assinatura.escura { stroke: #1b1406; }
  .pontos { fill: none; stroke: #c4bdae; stroke-width: 2.2; stroke-linecap: round; stroke-dasharray: 0 12; }
  .impresso { font-family: 'Instrument Sans', sans-serif; font-weight: 700; }
`;
