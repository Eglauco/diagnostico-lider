interface Cabecalho {
  l: number;
  a: number;
  tipo: string;
  /** Os quadros na ordem em que vêm: o primeiro, o último, o do meio, os quartos… */
  ordem: number[];
  tam: number[];
}

interface Opcoes {
  /** Quantos quadros ficam abertos na memória. */
  vagas: number;
  /** O giro de um objeto: depois do último quadro vem o primeiro. */
  circular?: boolean;
  /** Um quadro novo abriu: a tela pode querer desenhar de novo. */
  aoAbrir: () => void;
}

/** Quantos quadros abrir ao mesmo tempo: mais que isto, os primeiros demoram mais a chegar. */
const ABRINDO = 4;

/**
 * Um filme que anda com a rolagem ou com o dedo: um arquivo só, com os quadros em sequência. Eles chegam numa ordem que já
 * serve cedo (com nove quadros, a câmera já faz o caminho inteiro) e só ficam abertos os que estão perto do que a tela mostra.
 */
export class Filme {
  /** Quantos quadros o filme tem (0: ainda não chegou o começo do arquivo). */
  total = 0;
  /** Largura dividida pela altura de um quadro. */
  proporcao = 0;
  vagas: number;
  /** Os quadros como vieram no arquivo, ainda comprimidos. */
  private readonly fechados: (Uint8Array<ArrayBuffer> | undefined)[] = [];
  private tipo = '';
  private readonly abertos = new Map<number, ImageBitmap>();
  private readonly abrindo = new Set<number>();
  private readonly fora = new AbortController();
  private centro = 0;

  constructor(
    private readonly url: string,
    private readonly opcoes: Opcoes,
  ) {
    this.vagas = opcoes.vagas;
  }

  /** Baixa o filme inteiro, usando cada quadro assim que ele chega. */
  async baixar(): Promise<void> {
    const resposta = await fetch(this.url, { signal: this.fora.signal });
    if (!resposta.ok || !resposta.body) throw new Error(`${resposta.status} ${this.url}`);
    const leitor = resposta.body.getReader();
    let tudo = new Uint8Array(1 << 16);
    let tem = 0;
    let onde = 0;
    let proximo = 0;
    let cabecalho: Cabecalho | undefined;
    const caber = (tamanho: number) => {
      if (tamanho <= tudo.length) return;
      const maior = new Uint8Array(tamanho);
      maior.set(tudo.subarray(0, tem));
      tudo = maior;
    };
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      if (tem + value.length > tudo.length) caber(Math.max(tudo.length * 2, tem + value.length));
      tudo.set(value, tem);
      tem += value.length;
      if (!cabecalho) {
        const tamanho = tem < 4 ? Infinity : new DataView(tudo.buffer).getUint32(0, true);
        if (tem < 4 + tamanho) continue;
        cabecalho = JSON.parse(
          new TextDecoder().decode(tudo.subarray(4, 4 + tamanho)),
        ) as Cabecalho;
        onde = 4 + tamanho;
        caber(onde + cabecalho.tam.reduce((s, t) => s + t, 0));
        this.tipo = cabecalho.tipo;
        this.proporcao = cabecalho.l / cabecalho.a;
        this.total = cabecalho.ordem.length;
      }
      while (proximo < this.total && onde + cabecalho.tam[proximo] <= tem) {
        const ate = onde + cabecalho.tam[proximo];
        this.fechados[cabecalho.ordem[proximo]] = tudo.subarray(onde, ate);
        onde = ate;
        proximo++;
      }
      this.abrirPerto();
    }
  }

  /** O quadro mais perto do pedido que já está aberto (e pede os que faltam em volta dele). */
  perto(i: number): { indice: number; imagem: ImageBitmap } | null {
    this.centro = i;
    this.largar();
    this.abrirPerto();
    let melhor = -1;
    for (const k of this.abertos.keys()) {
      if (melhor < 0 || this.distancia(k, i) < this.distancia(melhor, i)) melhor = k;
    }
    return melhor < 0 ? null : { indice: melhor, imagem: this.abertos.get(melhor)! };
  }

  fechar(): void {
    this.fora.abort();
    this.abertos.forEach((b) => b.close());
    this.abertos.clear();
  }

  private distancia(a: number, b: number): number {
    const d = Math.abs(a - b);
    return this.opcoes.circular ? Math.min(d, this.total - d) : d;
  }

  private abrirPerto(): void {
    if (this.fora.signal.aborted) return;
    for (const i of this.queremos()) {
      if (this.abrindo.size >= ABRINDO) return;
      if (this.abertos.has(i) || this.abrindo.has(i)) continue;
      this.abrindo.add(i);
      createImageBitmap(new Blob([this.fechados[i]!], { type: this.tipo })).then(
        (imagem) => {
          this.abrindo.delete(i);
          if (this.fora.signal.aborted) return imagem.close();
          this.abertos.set(i, imagem);
          this.largar();
          this.opcoes.aoAbrir();
          this.abrirPerto();
        },
        () => {
          // Não abriu (formato que o navegador não lê): este fica de fora.
          this.abrindo.delete(i);
          this.fechados[i] = undefined;
        },
      );
    }
  }

  /** Os que já chegaram, do mais perto do centro para o mais longe, até encher as vagas. */
  private queremos(): number[] {
    const { total, vagas, centro } = this;
    const r: number[] = [];
    const volta = this.opcoes.circular ? Math.ceil(total / 2) : total;
    for (let d = 0; d < volta && r.length < vagas; d++) {
      for (let i of d ? [centro + d, centro - d] : [centro]) {
        if (this.opcoes.circular) i = ((i % total) + total) % total;
        if (this.fechados[i] && r.length < vagas) r.push(i);
      }
    }
    return r;
  }

  private largar(): void {
    while (this.abertos.size > this.vagas) {
      let longe = -1;
      for (const k of this.abertos.keys()) {
        if (longe < 0 || this.distancia(k, this.centro) > this.distancia(longe, this.centro)) {
          longe = k;
        }
      }
      this.abertos.get(longe)!.close();
      this.abertos.delete(longe);
    }
  }
}
