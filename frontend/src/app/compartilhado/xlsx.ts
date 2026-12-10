/**
 * Uma planilha do Excel (.xlsx) montada no navegador, sem biblioteca: o arquivo é um zip (aqui sem
 * compressão, que o Excel, o Google Planilhas e o Numbers abrem) com o XML das abas, dos textos e dos
 * estilos. Cobre o que os relatórios do painel usam: várias abas, larguras, linhas presas no alto,
 * filtro, células mescladas, números, porcentagens, datas e os estilos com as cores da marca (os mesmos
 * das planilhas que o servidor gera: Arial, cabeçalho em abeto, linhas finas).
 */

export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Uma data (AAAA-MM-DD) ou data e hora (AAAA-MM-DDTHH:mm), já no fuso em que deve aparecer. */
export interface DataNaPlanilha {
  data: string;
}

export type ValorDaCelula = string | number | DataNaPlanilha | null;

export type EstiloDaCelula =
  | 'titulo'
  | 'subtitulo'
  | 'secao'
  | 'cabecalho'
  | 'texto'
  | 'textoForte'
  | 'rotulo'
  | 'inteiro'
  | 'inteiroForte'
  | 'decimal'
  | 'porcentagem'
  | 'data'
  | 'dataHora'
  | 'notaBoa'
  | 'notaBaixa'
  | 'verde'
  | 'ambar'
  | 'vermelho'
  | 'cinza'
  | 'observacao';

export interface Celula {
  /** Numa célula com fórmula, o resultado já calculado (quem abre sem recalcular vê este). */
  valor: ValorDaCelula;
  estilo?: EstiloDaCelula;
  /** A fórmula, sem o "=" e com os nomes em inglês ("SUM(B4:H4)"). */
  formula?: string;
}

export interface AbaDaPlanilha {
  /** Até 31 caracteres, sem [ ] : * ? / \ (o que vier fora disso é trocado). */
  nome: string;
  /** A largura de cada coluna, em caracteres. */
  larguras: number[];
  /** As linhas, de cima para baixo (null: célula vazia). */
  linhas: (Celula | null)[][];
  /** A altura (em pontos) das linhas que precisam de mais espaço, pelo índice da linha. */
  alturas?: Record<number, number>;
  /** Quantas linhas ficam presas no alto ao rolar. */
  congelar?: number;
  /** A linha do cabeçalho (índice) que ganha o filtro do Excel, até a última linha. */
  filtro?: number;
  /** Células mescladas na mesma linha: [linha, coluna, quantas colunas]. */
  mesclar?: [number, number, number][];
  /** Faixas pintadas pelo valor, do névoa (menor) ao verde (maior): [linha, coluna, última linha, última coluna]. */
  escalas?: [number, number, number, number][];
  semGrade?: boolean;
  /** Na impressão, a folha deitada. */
  deitada?: boolean;
}

// ---------------------------------------------------------------- estilos

interface Fonte {
  tamanho?: number;
  negrito?: boolean;
  italico?: boolean;
  cor?: string;
}

interface DefinicaoDoEstilo {
  fonte?: Fonte;
  fundo?: string;
  borda?: boolean;
  /** Um formato próprio ("0.0") ou um dos prontos do Excel (3: "#,##0"; 9: "0%"). */
  formato?: string | number;
  horizontal?: 'left' | 'center' | 'right';
  vertical?: 'top' | 'center' | 'bottom';
  quebra?: boolean;
  recuo?: number;
}

const ABETO = '0F2B26';
const ABETO_2 = '4A635C';
const LINHA = 'D2DDD8';
const FONTE_BASE: Required<Fonte> = { tamanho: 10, negrito: false, italico: false, cor: ABETO };

const ESTILOS: Record<EstiloDaCelula, DefinicaoDoEstilo> = {
  titulo: { fonte: { tamanho: 16, negrito: true }, vertical: 'center' },
  subtitulo: { fonte: { cor: ABETO_2 }, vertical: 'center' },
  secao: { fonte: { tamanho: 12, negrito: true }, vertical: 'bottom' },
  cabecalho: { fonte: { negrito: true, cor: 'FFFFFF' }, fundo: ABETO, horizontal: 'left', vertical: 'center', quebra: true, recuo: 1 },
  texto: { borda: true, vertical: 'top', quebra: true },
  textoForte: { fonte: { negrito: true }, borda: true, vertical: 'top', quebra: true },
  rotulo: { fonte: { cor: ABETO_2 }, borda: true, vertical: 'top', quebra: true },
  inteiro: { formato: 3, borda: true, horizontal: 'right', vertical: 'top' },
  inteiroForte: { formato: 3, fonte: { negrito: true }, borda: true, horizontal: 'right', vertical: 'top' },
  decimal: { formato: '0.0', borda: true, horizontal: 'right', vertical: 'top' },
  porcentagem: { formato: 9, borda: true, horizontal: 'right', vertical: 'top' },
  data: { formato: 'dd/mm/yyyy', borda: true, horizontal: 'left', vertical: 'top', recuo: 1 },
  dataHora: { formato: 'dd/mm/yyyy hh:mm', borda: true, horizontal: 'left', vertical: 'top', recuo: 1 },
  notaBoa: { formato: '0.0', fonte: { negrito: true, cor: '17714A' }, fundo: 'E2F2EA', borda: true, horizontal: 'center', vertical: 'top' },
  notaBaixa: { formato: '0.0', fonte: { negrito: true, cor: 'A52B40' }, fundo: 'FDEDEF', borda: true, horizontal: 'center', vertical: 'top' },
  verde: { fonte: { negrito: true, cor: '17714A' }, fundo: 'E2F2EA', borda: true, horizontal: 'left', vertical: 'top', quebra: true, recuo: 1 },
  ambar: { fonte: { negrito: true, cor: '855300' }, fundo: 'FBF0DC', borda: true, horizontal: 'left', vertical: 'top', quebra: true, recuo: 1 },
  vermelho: { fonte: { negrito: true, cor: 'A52B40' }, fundo: 'FDEDEF', borda: true, horizontal: 'left', vertical: 'top', quebra: true, recuo: 1 },
  cinza: { fonte: { negrito: true, cor: ABETO_2 }, fundo: 'F5F8F6', borda: true, horizontal: 'left', vertical: 'top', quebra: true, recuo: 1 },
  observacao: { fonte: { tamanho: 9, italico: true, cor: ABETO_2 }, vertical: 'top' },
};

// ---------------------------------------------------------------- XML

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CABECA_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
// Os caracteres de controle não cabem no XML (o Excel recusa o arquivo): saem antes.
// eslint-disable-next-line no-control-regex
const FORA_DO_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

const esc = (s: string) =>
  s.replace(FORA_DO_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A letra da coluna: 0 → A, 25 → Z, 26 → AA. */
export function letraDaColuna(indice: number): string {
  let letras = '';
  for (let n = indice + 1; n > 0; n = Math.floor((n - 1) / 26)) letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras;
  return letras;
}

/** O número de série do Excel (dias desde 1900, com a hora em fração). */
function serialDaData(valor: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(valor);
  if (!m) return null;
  const dias = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000 + 25_569;
  return m[4] ? dias + (Number(m[4]) * 60 + Number(m[5])) / 1440 : dias;
}

/** Os estilos da pasta (styles.xml) e o índice de cada um. */
function montarEstilos(): { xml: string; indice: Map<EstiloDaCelula, number> } {
  const fontes: string[] = [];
  const preenchimentos = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const formatos: string[] = [];
  const porChave = new Map<string, number>();
  const guardar = (lista: string[], xml: string, base = 0) => {
    const chave = `${lista === fontes ? 'f' : lista === preenchimentos ? 'p' : 'n'}${xml}`;
    if (!porChave.has(chave)) {
      porChave.set(chave, base + lista.length);
      lista.push(xml);
    }
    return porChave.get(chave) ?? 0;
  };
  const fonte = (f: Fonte = {}) => {
    const x = { ...FONTE_BASE, ...f };
    return guardar(fontes, `<font>${x.negrito ? '<b/>' : ''}${x.italico ? '<i/>' : ''}<sz val="${x.tamanho}"/><color rgb="FF${x.cor}"/><name val="Arial"/><family val="2"/></font>`);
  };
  const fundo = (cor?: string) => (cor ? guardar(preenchimentos, `<fill><patternFill patternType="solid"><fgColor rgb="FF${cor}"/><bgColor indexed="64"/></patternFill></fill>`) : 0);
  const formato = (f?: string | number) => {
    if (f === undefined) return 0;
    if (typeof f === 'number') return f;
    const id = 164 + formatos.length;
    const usado = porChave.get(`n${f}`);
    if (usado !== undefined) return usado;
    porChave.set(`n${f}`, id);
    formatos.push(`<numFmt numFmtId="${id}" formatCode="${esc(f)}"/>`);
    return id;
  };

  fonte(); // a fonte 0 é a da pasta (o Excel mede as colunas por ela)
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const indice = new Map<EstiloDaCelula, number>();
  for (const [nome, d] of Object.entries(ESTILOS) as [EstiloDaCelula, DefinicaoDoEstilo][]) {
    const numFmt = formato(d.formato);
    const fontId = fonte(d.fonte);
    const fillId = fundo(d.fundo);
    const borderId = d.borda ? 1 : 0;
    const alinhar =
      d.horizontal || d.vertical || d.quebra
        ? `<alignment${d.horizontal ? ` horizontal="${d.horizontal}"` : ''}${d.vertical ? ` vertical="${d.vertical}"` : ''}${d.quebra ? ' wrapText="1"' : ''}${d.recuo && d.horizontal === 'left' ? ` indent="${d.recuo}"` : ''}/>`
        : '';
    const aplicar = `${numFmt ? ' applyNumberFormat="1"' : ''}${fontId ? ' applyFont="1"' : ''}${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''}${alinhar ? ' applyAlignment="1"' : ''}`;
    indice.set(nome, xfs.length);
    xfs.push(`<xf numFmtId="${numFmt}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"${aplicar}${alinhar ? `>${alinhar}</xf>` : '/>'}`);
  }

  const xml =
    `${CABECA_XML}<styleSheet xmlns="${NS}">` +
    (formatos.length ? `<numFmts count="${formatos.length}">${formatos.join('')}</numFmts>` : '') +
    `<fonts count="${fontes.length}">${fontes.join('')}</fonts>` +
    `<fills count="${preenchimentos.length}">${preenchimentos.join('')}</fills>` +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF${LINHA}"/></bottom><diagonal/></border></borders>` +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>` +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  return { xml, indice };
}

/** Os textos da pasta ficam numa lista só (sharedStrings.xml); as células apontam para eles. */
class Textos {
  private readonly lista: string[] = [];
  private readonly posicao = new Map<string, number>();
  private usos = 0;

  indice(texto: string): number {
    this.usos++;
    let i = this.posicao.get(texto);
    if (i === undefined) {
      i = this.lista.length;
      this.posicao.set(texto, i);
      this.lista.push(texto);
    }
    return i;
  }

  xml(): string {
    const itens = this.lista.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('');
    return `${CABECA_XML}<sst xmlns="${NS}" count="${this.usos}" uniqueCount="${this.lista.length}">${itens}</sst>`;
  }
}

/** O nome que o Excel aceita, sem repetir outro da pasta. */
function nomesDasAbas(abas: AbaDaPlanilha[]): string[] {
  const usados = new Set<string>();
  return abas.map((a, i) => {
    const base = (a.nome.replace(/[[\]:*?/\\]/g, ' ').trim() || `Aba ${i + 1}`).slice(0, 31);
    let nome = base;
    for (let n = 2; usados.has(nome.toLocaleLowerCase('pt-BR')); n++) nome = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
    usados.add(nome.toLocaleLowerCase('pt-BR'));
    return nome;
  });
}

const colunasDa = (aba: AbaDaPlanilha) => Math.max(1, aba.larguras.length, ...aba.linhas.map((l) => l.length));

/** O intervalo do filtro: do cabeçalho até a última linha, nas colunas do cabeçalho. */
function intervaloDoFiltro(aba: AbaDaPlanilha): string | null {
  if (aba.filtro === undefined || !aba.linhas[aba.filtro]) return null;
  const ultimaColuna = letraDaColuna(Math.max(1, aba.linhas[aba.filtro].length) - 1);
  return `$A$${aba.filtro + 1}:$${ultimaColuna}$${Math.max(aba.filtro + 1, aba.linhas.length)}`;
}

function abaXml(aba: AbaDaPlanilha, primeira: boolean, textos: Textos, estilos: Map<EstiloDaCelula, number>): string {
  const linhas: string[] = [];
  aba.linhas.forEach((linha, i) => {
    const celulas: string[] = [];
    linha.forEach((celula, j) => {
      if (!celula) return;
      const ref = `${letraDaColuna(j)}${i + 1}`;
      const s = celula.estilo ? (estilos.get(celula.estilo) ?? 0) : 0;
      const estilo = s ? ` s="${s}"` : '';
      const v = celula.valor;
      if (celula.formula) {
        const resultado = typeof v === 'number' && Number.isFinite(v) ? `<v>${v}</v>` : '';
        celulas.push(`<c r="${ref}"${estilo}><f>${esc(celula.formula)}</f>${resultado}</c>`);
      } else if (typeof v === 'string' && v !== '') {
        celulas.push(`<c r="${ref}"${estilo} t="s"><v>${textos.indice(v)}</v></c>`);
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        celulas.push(`<c r="${ref}"${estilo}><v>${v}</v></c>`);
      } else if (v && typeof v === 'object' && serialDaData(v.data) !== null) {
        celulas.push(`<c r="${ref}"${estilo}><v>${serialDaData(v.data)}</v></c>`);
      } else if (s) {
        celulas.push(`<c r="${ref}"${estilo}/>`);
      }
    });
    const altura = aba.alturas?.[i];
    if (celulas.length || altura) linhas.push(`<row r="${i + 1}"${altura ? ` ht="${altura}" customHeight="1"` : ''}>${celulas.join('')}</row>`);
  });

  const ultima = letraDaColuna(colunasDa(aba) - 1);
  const presas = aba.congelar ?? 0;
  const painel = presas
    ? `<pane ySplit="${presas}" topLeftCell="A${presas + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${presas + 1}" sqref="A${presas + 1}"/>`
    : '';
  const colunas = aba.larguras.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('');
  const filtro = intervaloDoFiltro(aba);
  const mescladas = aba.mesclar ?? [];
  const intervalo = (l1: number, c1: number, l2: number, c2: number) => `${letraDaColuna(c1)}${l1 + 1}:${letraDaColuna(c2)}${l2 + 1}`;
  const escalas = (aba.escalas ?? [])
    .map(
      ([l1, c1, l2, c2], i) =>
        `<conditionalFormatting sqref="${intervalo(l1, c1, l2, c2)}"><cfRule type="colorScale" priority="${i + 1}"><colorScale>` +
        '<cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FFF5F8F6"/><color rgb="FF7CC4A0"/></colorScale></cfRule></conditionalFormatting>',
    )
    .join('');
  return (
    `${CABECA_XML}<worksheet xmlns="${NS}" xmlns:r="${NS_REL}">` +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    `<dimension ref="A1:${ultima}${Math.max(1, aba.linhas.length)}"/>` +
    `<sheetViews><sheetView workbookViewId="0"${aba.semGrade ? ' showGridLines="0"' : ''}${primeira ? ' tabSelected="1"' : ''}>${painel}</sheetView></sheetViews>` +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    (colunas ? `<cols>${colunas}</cols>` : '') +
    `<sheetData>${linhas.join('')}</sheetData>` +
    (filtro ? `<autoFilter ref="${filtro.replace(/\$/g, '')}"/>` : '') +
    (mescladas.length
      ? `<mergeCells count="${mescladas.length}">${mescladas
          .map(([l, c, n]) => `<mergeCell ref="${intervalo(l, c, l, c + n - 1)}"/>`)
          .join('')}</mergeCells>`
      : '') +
    escalas +
    '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9" orientation="${aba.deitada ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>` +
    '</worksheet>'
  );
}

// ---------------------------------------------------------------- o zip

const TABELA_CRC = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

function crc32(dados: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < dados.length; i++) c = TABELA_CRC[(c ^ dados[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Um zip sem compressão (o formato mais simples que todo leitor aceita). */
export function zipSemCompressao(arquivos: { nome: string; dados: Uint8Array }[], quando = new Date()): Uint8Array<ArrayBuffer> {
  const codificar = new TextEncoder();
  const hora = (quando.getHours() << 11) | (quando.getMinutes() << 5) | Math.floor(quando.getSeconds() / 2);
  const dia = (Math.max(0, quando.getFullYear() - 1980) << 9) | ((quando.getMonth() + 1) << 5) | quando.getDate();
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let posicao = 0;
  for (const arquivo of arquivos) {
    const nome = codificar.encode(arquivo.nome);
    const crc = crc32(arquivo.dados);
    const tamanho = arquivo.dados.length;

    const local = new Uint8Array(30 + nome.length);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x0800, true); // nomes em UTF-8
    l.setUint16(8, 0, true); // sem compressão
    l.setUint16(10, hora, true);
    l.setUint16(12, dia, true);
    l.setUint32(14, crc, true);
    l.setUint32(18, tamanho, true);
    l.setUint32(22, tamanho, true);
    l.setUint16(26, nome.length, true);
    local.set(nome, 30);
    partes.push(local, arquivo.dados);

    const entrada = new Uint8Array(46 + nome.length);
    const c = new DataView(entrada.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, hora, true);
    c.setUint16(14, dia, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, tamanho, true);
    c.setUint32(24, tamanho, true);
    c.setUint16(28, nome.length, true);
    c.setUint32(42, posicao, true);
    entrada.set(nome, 46);
    central.push(entrada);
    posicao += local.length + tamanho;
  }
  const tamanhoCentral = central.reduce((t, e) => t + e.length, 0);
  const fim = new Uint8Array(22);
  const f = new DataView(fim.buffer);
  f.setUint32(0, 0x06054b50, true);
  f.setUint16(8, arquivos.length, true);
  f.setUint16(10, arquivos.length, true);
  f.setUint32(12, tamanhoCentral, true);
  f.setUint32(16, posicao, true);

  const todas = [...partes, ...central, fim];
  const saida = new Uint8Array(new ArrayBuffer(todas.reduce((t, p) => t + p.length, 0)));
  let i = 0;
  for (const p of todas) {
    saida.set(p, i);
    i += p.length;
  }
  return saida;
}

// ---------------------------------------------------------------- a pasta

/** A pasta do Excel com as abas, na ordem (a primeira abre selecionada). */
export function planilhaXlsx(abas: AbaDaPlanilha[], titulo: string, agora = new Date()): Uint8Array<ArrayBuffer> {
  if (!abas.length) throw new Error('A planilha precisa de pelo menos uma aba.');
  const codificar = new TextEncoder();
  const textos = new Textos();
  const estilos = montarEstilos();
  const nomes = nomesDasAbas(abas);
  const folhas = abas.map((aba, i) => abaXml(aba, i === 0, textos, estilos.indice));
  const quando = agora.toISOString().replace(/\.\d{3}Z$/, 'Z');

  const filtros = abas.flatMap((aba, i) => {
    const intervalo = intervaloDoFiltro(aba);
    return intervalo ? [`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(nomes[i].replace(/'/g, "''"))}'!${intervalo}</definedName>`] : [];
  });
  const pasta =
    `${CABECA_XML}<workbook xmlns="${NS}" xmlns:r="${NS_REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>` +
    nomes.map((nome, i) => `<sheet name="${esc(nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
    '</sheets>' +
    (filtros.length ? `<definedNames>${filtros.join('')}</definedNames>` : '') +
    '</workbook>';
  const ligacoesDaPasta =
    `${CABECA_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
    `<Relationship Id="rId${abas.length + 1}" Type="${NS_REL}/styles" Target="styles.xml"/>` +
    `<Relationship Id="rId${abas.length + 2}" Type="${NS_REL}/sharedStrings" Target="sharedStrings.xml"/>` +
    '</Relationships>';
  const tipos =
    `${CABECA_XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    abas
      .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
      .join('') +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '</Types>';
  const ligacoes =
    `${CABECA_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>` +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '</Relationships>';
  const propriedades =
    `${CABECA_XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<dc:title>${esc(titulo)}</dc:title><dc:creator>Portal do Líder</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${quando}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${quando}</dcterms:modified>` +
    '</cp:coreProperties>';

  return zipSemCompressao(
    [
      { nome: '[Content_Types].xml', dados: codificar.encode(tipos) },
      { nome: '_rels/.rels', dados: codificar.encode(ligacoes) },
      { nome: 'docProps/core.xml', dados: codificar.encode(propriedades) },
      { nome: 'xl/workbook.xml', dados: codificar.encode(pasta) },
      { nome: 'xl/_rels/workbook.xml.rels', dados: codificar.encode(ligacoesDaPasta) },
      { nome: 'xl/styles.xml', dados: codificar.encode(estilos.xml) },
      ...folhas.map((xml, i) => ({ nome: `xl/worksheets/sheet${i + 1}.xml`, dados: codificar.encode(xml) })),
      { nome: 'xl/sharedStrings.xml', dados: codificar.encode(textos.xml()) },
    ],
    agora,
  );
}
