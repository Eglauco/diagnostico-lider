import { Component, DOCUMENT, inject, output } from '@angular/core';

import { DadosDaAba } from './dados-da-aba';
import { baixar, nomeDoArquivo, planilhaDoTime } from './exportar';
import { GraficoSemanas } from './grafico-semanas';
import { haQuanto, horas, iniciais, porcentagem, SITUACOES } from './situacoes';

/**
 * Líderes: cada líder numa linha (a situação no portal, as 12 semanas, o tempo no período e o plano),
 * com um sinal só quando há o que fazer (pode parar, prazo atrasado, desafio para validar, PDI
 * atrasado). Filtra, busca, ordena e exporta (planilha e PDF). A linha abre o painel do líder.
 */
@Component({
  selector: 'app-secao-lideres',
  imports: [GraficoSemanas],
  host: { class: 'block' },
  templateUrl: './secao-lideres.html',
  styleUrls: ['../acompanhar.css', './secoes.css', './desenvolvimento-rh.css'],
})
export class SecaoLideres {
  readonly verParticipacao = output<void>();

  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);

  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly iniciais = iniciais;
  protected readonly situacoes = SITUACOES;

  protected plano(e: { contaHa: number | null; plano: { feitos: number; total: number } }): number {
    return e.contaHa === null ? 0 : e.plano.feitos / e.plano.total;
  }

  protected baixarPlanilha(): void {
    baixar(this.documento, nomeDoArquivo(this.dados.painel().empresa.nome, '', 'csv'), planilhaDoTime(this.dados.lista()));
  }
}
