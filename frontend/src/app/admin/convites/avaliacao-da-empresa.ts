import { DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { baixarArquivo, buscarArquivo, compartilharArquivo, podeCompartilharArquivos } from '../../compartilhado/download';
import { numero } from '../../compartilhado/formatos';
import { ContasDeTeste } from '../acesso/contas-de-teste';
import { API_ADMIN, Convites } from '../admin-modelos';
import { encerramentoPorExtenso } from '../encerramento/secao-encerramento';
import { CartaoAcompanhamento } from '../gestores/cartao-acompanhamento';

/** Um passo do funil: quantos chegaram até ali e a parte dos convidados (nula no "pelo link"). */
interface PassoDoFunil {
  rotulo: string;
  valor: number;
  pct: number | null;
  sub: string;
}

/**
 * A avaliação da empresa, no topo da aba Diagnóstico: o prazo, o envio dos convites (com a prévia do
 * e-mail), os avisos de e-mails que não chegaram, o funil da participação com o relatório para a empresa
 * cobrar quem falta e os relatórios para o gestor. O cadastro dos líderes fica na aba Líderes.
 */
@Component({
  selector: 'app-avaliacao-da-empresa',
  imports: [CartaoAcompanhamento, DecimalPipe, RouterLink],
  templateUrl: './avaliacao-da-empresa.html',
  styleUrl: '../admin.css',
  host: { class: 'block' },
})
export class AvaliacaoDaEmpresa {
  private readonly http = inject(HttpClient);
  private readonly contas = inject(ContasDeTeste);
  private readonly sanitizador = inject(DomSanitizer);
  private readonly dialogoEmail = viewChild<ElementRef<HTMLDialogElement>>('dialogoEmail');
  private readonly caixaEnvio = viewChild<ElementRef<HTMLDialogElement>>('dialogoEnvio');

  readonly empresaId = input.required<number>();

  protected readonly convites = httpResource<Convites>(() => `${API_ADMIN}/empresas/${this.empresaId()}/convites`);
  private readonly dados = computed(() => (this.convites.hasValue() ? this.convites.value() : null));

  protected readonly enviando = signal(false);
  /** Relatório de participação sendo gerado (PDF ou Excel). */
  protected readonly exportando = signal<'pdf' | 'xlsx' | null>(null);
  /** No celular o PDF vai direto para a folha de compartilhar (WhatsApp, e-mail…). */
  protected readonly compartilhaPdf = podeCompartilharArquivos();
  /** PDF já gerado esperando um novo toque (o navegador só compartilha logo depois de um toque). */
  private pdfPronto: File | null = null;
  protected readonly aviso = signal<{ tipo: 'ok' | 'info' | 'erro'; texto: string } | null>(null);
  /** HTML do nosso próprio template de e-mail, mostrado num iframe sem scripts (sandbox). */
  protected readonly htmlEmail = signal<SafeHtml | null>(null);

  protected readonly encerramento = computed(() => {
    const d = this.dados();
    if (!d?.encerraEm) return null;
    return { encerrada: d.encerrada, texto: encerramentoPorExtenso(d.encerraEm) };
  });

  /** Quantos ainda não responderam (ativos), para o texto do relatório de participação. */
  protected readonly faltamResponder = computed(() => {
    const r = this.dados()?.resumo;
    return r ? r.total - r.concluiram - r.peloLinkConcluiram : 0;
  });

  /** O funil: cada número conta quem chegou pelo menos até ali, com a parte dos convidados. */
  protected readonly funil = computed<PassoDoFunil[]>(() => {
    const r = this.dados()?.resumo;
    if (!r) return [];
    const pct = (n: number) => (r.convidados ? Math.round((n / r.convidados) * 100) : 0);
    const passos: PassoDoFunil[] = [
      { rotulo: 'Convidados', valor: r.convidados, pct: r.convidados ? 100 : 0, sub: 'com link pessoal' },
      { rotulo: 'Abriram o link', valor: r.abriram, pct: pct(r.abriram), sub: pct(r.abriram) + '% dos convidados' },
      { rotulo: 'Começaram', valor: r.comecaram, pct: pct(r.comecaram), sub: pct(r.comecaram) + '% dos convidados' },
      { rotulo: 'Concluíram', valor: r.concluiram, pct: pct(r.concluiram), sub: pct(r.concluiram) + '% dos convidados' },
    ];
    if (r.peloLink) {
      passos.push({
        rotulo: 'Pelo link da empresa',
        valor: r.peloLink,
        pct: null,
        sub: r.peloLinkConcluiram === r.peloLink ? 'todos concluíram' : numero(r.peloLinkConcluiram) + ' concluíram',
      });
    }
    return passos;
  });

  /** "2 inativos fora dos cálculos", ao lado do título do funil. */
  protected readonly inativos = computed(() => {
    const n = this.dados()?.resumo.inativos ?? 0;
    return n ? `${numero(n)} ${n === 1 ? 'inativo' : 'inativos'} fora dos cálculos` : null;
  });

  protected readonly pendentesDeEnvio = computed(() => this.dados()?.resumo.aguardandoEnvio ?? 0);

  /**
   * Convites cujo último e-mail não chegou. Os que dá para mandar de novo (falha do provedor, ou
   * e-mail já corrigido) ficam em ids; os que voltaram ou marcaram spam no mesmo endereço, não.
   */
  protected readonly naoSairam = computed(() => {
    const convites = this.dados()?.convites ?? [];
    const repetir = convites.filter((c) => c.falhaEnvio && !c.bloqueio);
    const motivos = [...new Set(repetir.map((c) => c.falhaEnvio))];
    return {
      ids: repetir.map((c) => c.id),
      motivo: motivos.length === 1 ? motivos[0] : repetir.length ? 'Os motivos estão na ficha de cada líder, na aba Líderes.' : null,
      bloqueados: convites.filter((c) => c.bloqueio).length,
    };
  });

  /** PDF de participação: compartilha no celular, baixa no computador. */
  protected async exportarPdf() {
    if (this.exportando()) return;
    const url = this.participacao('pdf');
    if (!this.compartilhaPdf) return this.baixarRelatorio('pdf', url, 'participacao.pdf');
    this.exportando.set('pdf');
    try {
      const arquivo = this.pdfPronto ?? (await buscarArquivo(url, 'participacao.pdf'));
      const resultado = await compartilharArquivo(arquivo, 'Participação no Diagnóstico do Líder');
      this.pdfPronto = resultado === 'precisa-de-toque' ? arquivo : null;
      if (resultado === 'precisa-de-toque') {
        this.aviso.set({ tipo: 'info', texto: 'O PDF está pronto. Toque em "Compartilhar PDF" de novo para enviar.' });
      }
    } catch {
      this.aviso.set({ tipo: 'erro', texto: 'Não foi possível gerar o PDF agora. Tente de novo.' });
    } finally {
      this.exportando.set(null);
    }
  }

  protected exportarExcel() {
    return this.baixarRelatorio('xlsx', this.participacao('xlsx'), 'participacao.xlsx');
  }

  private participacao(tipo: 'pdf' | 'xlsx'): string {
    return this.contas.endereco(`${API_ADMIN}/empresas/${this.empresaId()}/convites/participacao.${tipo}`);
  }

  private async baixarRelatorio(tipo: 'pdf' | 'xlsx', url: string, nome: string) {
    if (this.exportando()) return;
    this.exportando.set(tipo);
    try {
      await baixarArquivo(url, nome);
    } catch {
      this.aviso.set({ tipo: 'erro', texto: `Não foi possível gerar ${tipo === 'pdf' ? 'o PDF' : 'a planilha'} agora. Tente de novo.` });
    } finally {
      this.exportando.set(null);
    }
  }

  /**
   * O botão do topo: confirma antes, porque o lote sai na hora para todo mundo e gasta a cota de
   * e-mails do dia. Sem nada aguardando, explica como reenviar para um líder só.
   */
  protected confirmarEnvio() {
    const d = this.dados();
    if (!d) return;
    if (!d.emailAtivo) {
      void this.enviar();
      return;
    }
    if (!this.pendentesDeEnvio()) {
      this.aviso.set({
        tipo: 'info',
        texto: 'Todos os convites já saíram. Para mandar de novo a um líder, abra o nome dele na aba Líderes e use "Enviar convite por e-mail".',
      });
      return;
    }
    this.caixaEnvio()?.nativeElement.showModal();
  }

  protected confirmouEnvio() {
    this.caixaEnvio()?.nativeElement.close();
    void this.enviar();
  }

  protected fecharEnvio() {
    this.caixaEnvio()?.nativeElement.close();
  }

  /** Sem ids: todos que aguardam envio. Com ids: só esses (ex.: os que não saíram). */
  protected async enviar(ids: number[] = []) {
    const d = this.dados();
    if (!d || this.enviando()) return;
    if (!d.emailAtivo) {
      this.aviso.set({
        tipo: 'info',
        texto: 'O envio por e-mail está desligado neste servidor. Os convites ficam prontos até ele ser ligado.',
      });
      return;
    }
    this.enviando.set(true);
    try {
      const r = await firstValueFrom(
        this.http.post<{ enviando: number }>(`${API_ADMIN}/empresas/${this.empresaId()}/convites/enviar`, { ids }),
      );
      this.aviso.set({ tipo: 'ok', texto: `Enviando ${numero(r.enviando)} ${r.enviando === 1 ? 'convite' : 'convites'} por e-mail.` });
      setTimeout(() => this.convites.reload(), 2500);
    } catch (e) {
      this.aviso.set({ tipo: 'erro', texto: problemaDe(e).detail ?? 'Não foi possível enviar agora.' });
    } finally {
      this.enviando.set(false);
    }
  }

  protected async verEmail() {
    try {
      const html = await firstValueFrom(
        this.http.get(`${API_ADMIN}/empresas/${this.empresaId()}/convites/email-previa`, { responseType: 'text' }),
      );
      this.htmlEmail.set(this.sanitizador.bypassSecurityTrustHtml(html));
      setTimeout(() => this.dialogoEmail()?.nativeElement.showModal(), 0);
    } catch {
      this.aviso.set({ tipo: 'erro', texto: 'Não foi possível montar o e-mail agora.' });
    }
  }

  protected fecharEmail() {
    this.dialogoEmail()?.nativeElement.close();
  }
}
