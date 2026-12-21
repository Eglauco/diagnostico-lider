import { linkedSignal, WritableSignal } from '@angular/core';

import { salvarBlob } from '../../compartilhado/download';
import { EscolhaDoPdf } from './menu-do-pdf';

export type EstadoDoPdf = 'parado' | 'gerando' | 'baixado';

const ERRO_DO_PDF = 'Não deu para gerar o PDF agora. Confira a conexão e tente de novo.';

/** O PDF guardado serve por até 5 minutos: o "gerado às" impresso nele continua valendo. */
const VALIDADE_DO_PDF = 5 * 60_000;

/** O PDF gerado no servidor para um relatório (chave: o que ele diz; pronto: o arquivo, depois que chega). */
interface PdfGerado {
  chave: string;
  /** Quando foi pedido: o "gerado às" impresso nele. */
  desde: number;
  arquivo: Promise<File>;
  pronto: File | null;
}

/** De onde o PDF de um relatório sai (o painel do líder liga um por relatório). */
export interface FontesDoPdf<R> {
  /** O líder aberto: passar de líder zera o botão. */
  lider: () => number;
  /** O relatório com o que a aba mostra agora (montado na hora do toque). */
  montar: () => R;
  /**
   * O que o relatório diz, menos a hora em que foi montado. Reler o uso (ao voltar à aba, por exemplo) traz
   * os mesmos dados em objetos novos: pelo conteúdo, o PDF guardado só sai de cena quando o relatório
   * muda de verdade.
   */
  chave: (r: R) => string;
  imprimir: (r: R) => void;
  gerar: (r: R) => Promise<File>;
  /** "o relatório de Raquel": o que a aba nova diz enquanto o PDF é gerado. */
  oQue: () => string;
  avisar: (texto: string) => void;
  janela: () => Window | null;
}

/**
 * O PDF de um relatório no menu (imprimir, abrir, baixar). Imprimir usa a impressão do navegador; abrir e
 * baixar, o PDF de verdade, que começa a ser gerado no servidor assim que o menu abre (um só enquanto o
 * relatório não muda, por até 5 minutos; se falhar, o próximo pedido tenta de novo). O estado vai para o
 * botão: gerando depois de um toque, baixado por alguns segundos depois de baixar.
 */
export class PdfDoRelatorio<R> {
  readonly estado: WritableSignal<EstadoDoPdf>;
  private gerado: PdfGerado | null = null;
  private relogio: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly f: FontesDoPdf<R>) {
    this.estado = linkedSignal<number, EstadoDoPdf>({
      source: f.lider,
      computation: () => 'parado',
    });
  }

  escolher(escolha: EscolhaDoPdf): void {
    if (escolha === 'imprimir') this.f.imprimir(this.f.montar());
    else if (escolha === 'abrir') this.abrir();
    else void this.baixar();
  }

  /** O menu abriu: o PDF já começa a ser gerado, para abrir e baixar saírem na hora. */
  preparar(): Promise<File> {
    const relatorio = this.f.montar();
    const chave = this.f.chave(relatorio);
    if (this.gerado && this.valeAinda(this.gerado, chave)) return this.gerado.arquivo;
    const gerado: PdfGerado = {
      chave,
      desde: Date.now(),
      pronto: null,
      arquivo: this.f.gerar(relatorio),
    };
    gerado.arquivo.then(
      (arquivo) => (gerado.pronto = arquivo),
      () => {
        if (this.gerado === gerado) this.gerado = null;
      },
    );
    this.gerado = gerado;
    return gerado.arquivo;
  }

  /** Fechou o painel: o relógio do "Baixado" para. */
  parar(): void {
    clearTimeout(this.relogio);
  }

  /**
   * Abrir: o PDF numa aba nova. Pronto, abre na hora. Ainda gerando, a aba abre já (o navegador só deixa
   * logo depois do toque), mostra que está gerando e recebe o PDF quando ele chegar.
   */
  private abrir(): void {
    const janela = this.f.janela();
    if (!janela) return;
    const pronto = this.pronto();
    if (pronto) {
      if (!janela.open(this.enderecoDe(pronto), '_blank')) this.baixarSemAba(pronto);
      return;
    }
    const aba = janela.open('', '_blank');
    this.esperarNaAba(aba);
    const lider = this.f.lider();
    this.estado.set('gerando');
    this.preparar().then(
      (arquivo) => {
        this.pararDeGerar(lider);
        if (aba && !aba.closed) aba.location.replace(this.enderecoDe(arquivo));
        else this.baixarSemAba(arquivo);
      },
      () => {
        this.pararDeGerar(lider);
        aba?.close();
        this.f.avisar(ERRO_DO_PDF);
      },
    );
  }

  /** Baixar: o PDF vai para os downloads, e o botão confirma por alguns segundos. */
  private async baixar(): Promise<void> {
    const lider = this.f.lider();
    const pronto = this.pronto();
    if (!pronto) this.estado.set('gerando');
    try {
      const arquivo = pronto ?? (await this.preparar());
      salvarBlob(arquivo, arquivo.name);
      if (lider !== this.f.lider()) return;
      clearTimeout(this.relogio);
      this.estado.set('baixado');
      this.relogio = setTimeout(() => this.estado.set('parado'), 4000);
    } catch {
      this.pararDeGerar(lider);
      this.f.avisar(ERRO_DO_PDF);
    }
  }

  private pronto(): File | null {
    const g = this.gerado;
    return g?.pronto && this.valeAinda(g, this.f.chave(this.f.montar())) ? g.pronto : null;
  }

  private valeAinda(g: PdfGerado, chave: string): boolean {
    return g.chave === chave && Date.now() - g.desde < VALIDADE_DO_PDF;
  }

  /** O endereço do PDF para a aba nova (vale por 5 minutos: o leitor de PDF já carregou). */
  private enderecoDe(arquivo: File): string {
    const endereco = URL.createObjectURL(arquivo);
    setTimeout(() => URL.revokeObjectURL(endereco), 5 * 60_000);
    return endereco;
  }

  /** O navegador não abriu a aba nova: o PDF baixa e o aviso explica. */
  private baixarSemAba(arquivo: File): void {
    salvarBlob(arquivo, arquivo.name);
    this.f.avisar('O navegador não abriu a aba nova, então o PDF foi baixado.');
  }

  private pararDeGerar(lider: number): void {
    if (lider === this.f.lider() && this.estado() === 'gerando') this.estado.set('parado');
  }

  /** A aba nova enquanto o PDF não chega: o fundo do site e o que está acontecendo. */
  private esperarNaAba(aba: Window | null): void {
    if (!aba) return;
    try {
      const pagina = aba.document;
      pagina.title = 'Gerando o PDF…';
      pagina.documentElement.lang = 'pt-BR';
      pagina.body.style.cssText =
        'margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #EDF2EF; color: #0F2B26; font: 500 16px/1.4 system-ui, sans-serif; text-align: center;';
      const texto = pagina.createElement('p');
      texto.textContent = `Gerando ${this.f.oQue()} em PDF…`;
      pagina.body.append(texto);
    } catch {
      // Sem acesso à aba nova: ela fica em branco até o PDF chegar.
    }
  }
}
