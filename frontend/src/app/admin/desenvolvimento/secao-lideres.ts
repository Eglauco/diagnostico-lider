import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, DOCUMENT, inject, output } from '@angular/core';

import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { DadosDaAba } from './dados-da-aba';
import { baixar, nomeDoArquivo, planilhaDoTime } from './exportar';
import { GraficoSemanas } from './grafico-semanas';
import { IconeDev } from './icone-dev';
import { ImpressaoDoRelatorio } from './impressao-do-relatorio';
import { AbreMenuDoPdf, MenuDoPdf } from './menu-do-pdf';
import { PdfDoRelatorio } from './pdf-do-relatorio';
import { RelatorioDoTime, relatorioDoTime } from './relatorio-do-time';
import { haQuanto, horas, iniciais, porcentagem, SITUACOES } from './situacoes';
import { impressoDoTime } from './time-impresso';

/**
 * Líderes: cada líder numa linha (a situação no portal, as 12 semanas, o tempo no período e, com o diagnóstico individual no ar, o plano),
 * com um sinal só quando há o que fazer (pode parar). Filtra, busca, ordena e exporta: a planilha e o PDF da lista na tela (imprimir, abrir e
 * baixar, como os relatórios de cada líder). A linha abre o painel do líder.
 */
@Component({
  selector: 'app-secao-lideres',
  imports: [AbreMenuDoPdf, DecimalPipe, GraficoSemanas, IconeDev, MenuDoPdf],
  host: { class: 'block' },
  templateUrl: './secao-lideres.html',
  styleUrls: ['../cartoes-rh.css', './secoes.css', './desenvolvimento-rh.css'],
})
export class SecaoLideres {
  readonly verParticipacao = output<void>();

  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);
  private readonly impressao = inject(ImpressaoDoRelatorio);

  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly iniciais = iniciais;
  protected readonly situacoes = SITUACOES;

  /** A lista como está na tela (período, cargo, filtro, busca e ordem), pronta para o PDF. */
  private readonly relatorio = computed(() =>
    relatorioDoTime({
      hoje: this.dados.hoje(),
      periodo: this.dados.periodo(),
      cargo: this.dados.cargo(),
      filtro: this.dados.filtro(),
      busca: this.dados.busca(),
      ordem: this.dados.ordem(),
      lista: this.dados.lista(),
      liberados: this.dados.linhas().length,
      semDiagnostico: this.dados.resumo().semDiagnostico,
    }),
  );

  /** O PDF da lista: imprimir pela impressão do navegador; abrir e baixar, o PDF gerado no servidor. */
  protected readonly pdf = new PdfDoRelatorio<RelatorioDoTime>({
    lider: () => this.dados.empresaId(),
    montar: () => this.relatorio(),
    chave: (r) => JSON.stringify(r),
    imprimir: (r) => this.impressao.imprimir(impressoDoTime(r, new Date())),
    gerar: (r) =>
      this.impressao.gerarPdf(impressoDoTime(r, new Date()), this.dados.urlDoRelatorioPdf()),
    oQue: () => 'a lista de líderes',
    avisar: (texto) => this.dados.avisar(texto),
    janela: () => this.documento.defaultView,
  });

  protected readonly anuncio = computed(() => {
    const estado = this.pdf.estado();
    return estado === 'gerando'
      ? 'Gerando o PDF da lista de líderes…'
      : estado === 'baixado'
        ? 'Lista de líderes baixada em PDF.'
        : '';
  });

  constructor() {
    // Saiu da lista: a impressão que ficou guardada (no celular) sai da página e o "Baixado" para.
    inject(DestroyRef).onDestroy(() => {
      this.impressao.limpar();
      this.pdf.parar();
    });
  }

  protected plano(e: { contaHa: number | null; plano: { feitos: number; total: number } }): number {
    return e.contaHa === null ? 0 : e.plano.feitos / e.plano.total;
  }

  protected baixarPlanilha(): void {
    baixar(
      this.documento,
      nomeDoArquivo('lideres-do-portal', '', 'csv'),
      planilhaDoTime(this.dados.lista()),
    );
  }
}
