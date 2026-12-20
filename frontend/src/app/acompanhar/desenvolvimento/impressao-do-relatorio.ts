import { HttpClient } from '@angular/common/http';
import {
  ApplicationRef,
  ComponentRef,
  createComponent,
  DOCUMENT,
  EnvironmentInjector,
  inject,
  Service,
  Type,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { salvarBlob } from '../../compartilhado/download';
import { nomeDaPlanilha, nomeDoPdf, planilhaDoLider } from './planilha-do-lider';
import { RelatorioDoLider } from './relatorio-do-lider';
import { RelatorioImpresso } from './relatorio-impresso';
import cssDaBase from './impresso-base.css' with { loader: 'text' };
import cssDoRelatorio from './relatorio-impresso.css' with { loader: 'text' };

/**
 * Um relatório para imprimir ou virar PDF: o componente que o desenha (o host com a classe
 * relatorio-impresso, que a impressão mostra sozinha), o que ele recebe e o CSS dele (o :host vira a
 * classe no PDF).
 */
export interface Impresso {
  componente: Type<unknown>;
  /** As entradas do componente. */
  entradas: Record<string, unknown>;
  /** O CSS do componente, como texto (com o :host): impresso-base.css e o dele, nesta ordem. */
  css: string;
  /** "Relatório - Raquel Siqueira - 2026-12-07": o nome sugerido ao salvar e o título do PDF. */
  titulo: string;
  /** O rodapé de cada folha, à esquerda (à direita vai a página). */
  rodape: string;
  /** O nome do arquivo do PDF. */
  arquivo: string;
}

/** O relatório do líder (a aba Conteúdos) para imprimir ou virar PDF. */
export function impressoDoRelatorio(r: RelatorioDoLider): Impresso {
  return {
    componente: RelatorioImpresso,
    entradas: { relatorio: r },
    css: cssDaBase + cssDoRelatorio,
    titulo: `Relatório - ${r.lider.nome} - ${r.hoje}`,
    rodape: `Relatório de ${r.lider.nome} · ${r.empresa}`,
    arquivo: nomeDoPdf(r),
  };
}

/** O rodapé de cada folha (nome e página) e o tamanho do papel, só enquanto o relatório imprime. */
function folhaDoRelatorio(rodape: string): string {
  const limpo = rodape.replace(/[\\"\r\n<]/g, ' ');
  const letra = "font: 500 8pt 'Instrument Sans Variable', sans-serif; color: #4A635C;";
  return (
    `@page { size: A4; margin: 14mm 13mm 15mm; ` +
    `@bottom-left { content: "${limpo}"; ${letra} } ` +
    `@bottom-right { content: "Página " counter(page) " de " counter(pages); ${letra} } }`
  );
}

/** A página que o servidor transforma em PDF (ver PaginaParaPdf no backend). */
interface PaginaParaPdf {
  titulo: string;
  rodape: string;
  html: string;
  css: string;
}

/**
 * Os relatórios de um líder em PDF e em Excel. Imprimir usa a impressão do navegador: o relatório entra
 * solto no fim da página e, na impressão, só ele aparece (styles.css, html.imprimindo-relatorio); o
 * título da página vira o nome sugerido do arquivo. No computador a impressão segura a página até
 * fechar, e tudo volta ao normal logo depois; no celular ela não segura, então o relatório fica guardado
 * (escondido) até o próximo ou até fechar o painel do líder. Abrir e baixar usam o PDF de verdade, que o
 * servidor gera da mesma página (o HTML e o CSS do relatório): sai igual ao impresso.
 */
@Service()
export class ImpressaoDoRelatorio {
  private readonly documento = inject(DOCUMENT);
  private readonly app = inject(ApplicationRef);
  private readonly injetor = inject(EnvironmentInjector);
  private readonly http = inject(HttpClient);

  private aberto: {
    ref: ComponentRef<unknown>;
    folha: HTMLStyleElement;
    titulo: string;
    aoImprimir: () => void;
  } | null = null;

  imprimir(impresso: Impresso): void {
    const janela = this.documento.defaultView;
    if (!janela) return;
    this.limpar();

    const lugar = this.documento.createElement('div');
    this.documento.body.append(lugar);
    const ref = this.desenhar(impresso, lugar);
    this.app.attachView(ref.hostView);
    ref.changeDetectorRef.detectChanges();

    const folha = this.documento.createElement('style');
    folha.textContent = folhaDoRelatorio(impresso.rodape);
    this.documento.head.append(folha);
    const titulo = this.documento.title;
    this.documento.title = impresso.titulo;
    this.documento.documentElement.classList.add('imprimindo-relatorio');

    const seguraAPagina = !janela.matchMedia('(pointer: coarse)').matches;
    const aoImprimir = () => {
      if (seguraAPagina) this.limpar();
    };
    janela.addEventListener('afterprint', aoImprimir, { once: true });
    this.aberto = { ref, folha, titulo, aoImprimir };
    janela.print();
  }

  /** Tira o relatório da página e devolve o título dela. */
  limpar(): void {
    const a = this.aberto;
    if (!a) return;
    this.aberto = null;
    this.documento.defaultView?.removeEventListener('afterprint', a.aoImprimir);
    this.documento.documentElement.classList.remove('imprimindo-relatorio');
    this.documento.title = a.titulo;
    a.folha.remove();
    this.app.detachView(a.ref.hostView);
    a.ref.destroy();
    a.ref.location.nativeElement.remove();
  }

  /**
   * O PDF de verdade, gerado no servidor (url: o do grupo, no /api/admin). O relatório é desenhado fora
   * da página só para copiar o HTML, e o CSS dele vai junto (o :host vira a classe do relatório).
   */
  async gerarPdf(impresso: Impresso, url: string): Promise<File> {
    const blob = await firstValueFrom(
      this.http.post(url, this.paginaDoPdf(impresso), { responseType: 'blob' }),
    );
    return new File([blob], impresso.arquivo, { type: 'application/pdf' });
  }

  /** A planilha do relatório do líder (a aba Conteúdos). */
  baixarPlanilha(r: RelatorioDoLider): void {
    salvarBlob(planilhaDoLider(r), nomeDaPlanilha(r));
  }

  private desenhar(impresso: Impresso, lugar: HTMLElement): ComponentRef<unknown> {
    const ref = createComponent(impresso.componente, {
      environmentInjector: this.injetor,
      hostElement: lugar,
    });
    for (const [nome, valor] of Object.entries(impresso.entradas)) ref.setInput(nome, valor);
    return ref;
  }

  private paginaDoPdf(impresso: Impresso): PaginaParaPdf {
    const lugar = this.documento.createElement('div');
    const ref = this.desenhar(impresso, lugar);
    ref.changeDetectorRef.detectChanges();
    const html = lugar.outerHTML;
    ref.destroy();
    const css = impresso.css.replaceAll(':host', '.relatorio-impresso');
    return {
      titulo: impresso.titulo,
      rodape: impresso.rodape,
      html,
      css: this.coresDoTema(html, css) + css,
    };
  }

  /**
   * As cores do tema que a página usa (var(--color-ascensao) no ponto da situação, por exemplo), com o
   * valor daqui: o servidor não tem o tema do site. As fontes ficam com ele (lá elas têm outro nome).
   */
  private coresDoTema(...textos: string[]): string {
    const estilo = this.documento.defaultView?.getComputedStyle(this.documento.documentElement);
    if (!estilo) return '';
    const nomes = new Set(
      textos.flatMap((t) => [...t.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1])),
    );
    const cores = [...nomes]
      .filter((nome) => !nome.startsWith('--font-'))
      .map((nome) => [nome, estilo.getPropertyValue(nome).trim()])
      .filter(([, valor]) => valor)
      .map(([nome, valor]) => `${nome}: ${valor};`);
    return cores.length ? `.relatorio-impresso { ${cores.join(' ')} }\n` : '';
  }
}
