import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, ElementRef, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { baixarArquivo } from '../../compartilhado/download';
import { numero } from '../../compartilhado/formatos';
import { ContasDeTeste } from '../acesso/contas-de-teste';
import { API_ADMIN, ConviteItem, Convites, EmpresaDetalhe, Importacao, StatusConvite } from '../admin-modelos';
import { EmpresaAtual } from '../empresa/empresa-atual';
import { CLASSE_STATUS, quandoNaLista, ROTULO_STATUS, tomDaAtividade } from './convites';
import { DetalheConvite } from './detalhe-convite';
import { NovoConvite } from './novo-convite';
import { RevisaoImportacao } from './revisao-importacao';

/** PENDENTES: os ativos que ainda não concluíram o diagnóstico (o "Ver quem falta" da aba Diagnóstico). */
type Filtro = 'todos' | 'PENDENTES' | StatusConvite;
type FiltroOrigem = 'todas' | 'convidados' | 'link';

interface Aviso {
  tipo: 'ok' | 'info' | 'erro';
  texto: string;
  /** Um atalho depois do texto (ex.: "Enviar os convites", na aba Diagnóstico). */
  link?: { texto: string; rota: (string | number)[] };
}

/**
 * A aba Líderes de uma empresa: quem são os líderes. O cadastro (planilha com revisão ou um por um), a
 * lista com a situação no diagnóstico e a ficha de cada um (dados, link pessoal, linha do tempo, inativar). Os
 * convites, o prazo e a participação ficam na aba Diagnóstico. Sem o Portal do Líder: desde 20/12/2026 o
 * diagnóstico da empresa não libera o portal (quem já tinha conta aparece no Desenvolvimento do painel).
 */
@Component({
  selector: 'app-admin-convites',
  imports: [DecimalPipe, DetalheConvite, NovoConvite, RevisaoImportacao, RouterLink],
  templateUrl: './admin-convites.html',
  styleUrl: '../admin.css',
  host: { class: 'block' },
})
export class AdminConvites {
  private readonly http = inject(HttpClient);
  private readonly contas = inject(ContasDeTeste);
  private readonly arquivo = viewChild<ElementRef<HTMLInputElement>>('arquivo');

  readonly id = input.required<string>();
  /** ?situacao=pendentes: abre filtrada em quem ainda não concluiu (vem do relatório de participação). */
  readonly situacao = input<string>();

  protected readonly empresa = httpResource<EmpresaDetalhe>(() => `${API_ADMIN}/empresas/${this.id()}`);
  protected readonly convites = httpResource<Convites>(() => `${API_ADMIN}/empresas/${this.id()}/convites`);
  private readonly dados = computed(() => (this.convites.hasValue() ? this.convites.value() : null));
  /** O cabeçalho da empresa (aba Líderes): os números de lá acompanham a lista. */
  private readonly empresaAtual = inject(EmpresaAtual, { optional: true });

  constructor() {
    // Líder adicionado, importado, retirado ou que acabou de responder: o cabeçalho ("24 de 29
    // responderam", a contagem da aba) se atualiza junto. A primeira carga não conta.
    let primeira = true;
    effect(() => {
      if (!this.dados()) return;
      if (primeira) {
        primeira = false;
        return;
      }
      untracked(() => this.empresaAtual?.recarregar());
    });
  }

  protected readonly ROTULO_STATUS = ROTULO_STATUS;
  protected readonly CLASSE_STATUS = CLASSE_STATUS;
  protected readonly quandoNaLista = quandoNaLista;
  protected readonly tomDaAtividade = tomDaAtividade;
  protected readonly filtro = linkedSignal<Filtro>(() => (this.situacao() === 'pendentes' ? 'PENDENTES' : 'todos'));
  protected readonly filtroOrigem = signal<FiltroOrigem>('todas');
  protected readonly busca = signal('');
  protected readonly selecionado = signal<number | null>(null);
  protected readonly importacao = signal<Importacao | null>(null);
  protected readonly lendo = signal(false);
  protected readonly baixando = signal(false);
  protected readonly aviso = signal<Aviso | null>(null);
  protected readonly arrastando = signal(false);
  /** Diálogo "Adicionar líder" aberto. */
  protected readonly adicionando = signal(false);

  /** A situação no diagnóstico: "Todos" são os ativos; o inativo sai da lista e fica no filtro próprio. */
  protected readonly chips = computed(() => {
    const lista = (this.dados()?.convites ?? []).filter((c) => this.daOrigem(c));
    const contar = (s: StatusConvite) => lista.filter((c) => c.status === s).length;
    const pendentes = lista.filter((c) => c.status !== 'INATIVO' && c.status !== 'CONCLUIDO').length;
    const todos: { valor: Filtro; texto: string; total: number }[] = [
      { valor: 'todos', texto: 'Todos', total: lista.filter((c) => c.status !== 'INATIVO').length },
    ];
    if (pendentes && pendentes < todos[0].total) {
      todos.push({ valor: 'PENDENTES', texto: 'Ainda não concluíram', total: pendentes });
    }
    (['AGUARDANDO_ENVIO', 'ENVIADO', 'ABRIU', 'COMECOU', 'CONCLUIDO', 'INATIVO'] as StatusConvite[]).forEach((s) => {
      const total = contar(s);
      if (total) todos.push({ valor: s, texto: ROTULO_STATUS[s], total });
    });
    return todos;
  });

  protected readonly lista = computed(() => {
    const termo = this.busca().trim().toLowerCase();
    const filtro = this.filtro();
    return (this.dados()?.convites ?? []).filter(
      (c) =>
        this.daOrigem(c) &&
        this.naSituacao(c, filtro) &&
        (!termo ||
          c.nome.toLowerCase().includes(termo) ||
          c.email.toLowerCase().includes(termo) ||
          !!c.cargo?.toLowerCase().includes(termo) ||
          !!c.novaTentativa?.nome.toLowerCase().includes(termo)),
    );
  });

  /** Os dois jeitos de entrar na lista, quando a empresa tem os dois. */
  protected readonly chipsOrigem = computed(() => {
    const r = this.dados()?.resumo;
    if (!r || !r.peloLink || !r.convidados) return [];
    return [
      { valor: 'todas' as FiltroOrigem, texto: 'Todas as origens', total: r.total },
      { valor: 'convidados' as FiltroOrigem, texto: 'Convidados', total: r.convidados },
      { valor: 'link' as FiltroOrigem, texto: 'Pelo link da empresa', total: r.peloLink },
    ];
  });

  protected readonly filtrando = computed(
    () => this.filtro() !== 'todos' || this.filtroOrigem() !== 'todas' || !!this.busca().trim(),
  );

  private daOrigem(c: ConviteItem): boolean {
    const origem = this.filtroOrigem();
    return origem === 'todas' || (origem === 'link' ? c.origem === 'LINK' : c.origem !== 'LINK');
  }

  private naSituacao(c: ConviteItem, filtro: Filtro): boolean {
    if (filtro === 'todos') return c.status !== 'INATIVO';
    if (filtro === 'PENDENTES') return c.status !== 'INATIVO' && c.status !== 'CONCLUIDO';
    return c.status === filtro;
  }

  protected readonly conviteSelecionado = computed<ConviteItem | null>(
    () => this.dados()?.convites.find((c) => c.id === this.selecionado()) ?? null,
  );

  protected limparFiltros() {
    this.filtro.set('todos');
    this.filtroOrigem.set('todas');
    this.busca.set('');
  }

  protected escolherArquivo() {
    this.arquivo()?.nativeElement.click();
  }

  protected aoEscolher(evento: Event) {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.ler(arquivo);
  }

  protected aoSoltar(evento: DragEvent) {
    evento.preventDefault();
    this.arrastando.set(false);
    const arquivo = evento.dataTransfer?.files?.[0];
    if (arquivo) void this.ler(arquivo);
  }

  private async ler(arquivo: File) {
    if (!/\.(xlsx|csv)$/i.test(arquivo.name)) {
      this.aviso.set({ tipo: 'erro', texto: 'Envie a planilha modelo preenchida (.xlsx) ou um arquivo .csv.' });
      return;
    }
    this.lendo.set(true);
    this.aviso.set(null);
    const corpo = new FormData();
    corpo.append('arquivo', arquivo, arquivo.name);
    try {
      this.importacao.set(
        await firstValueFrom(this.http.post<Importacao>(`${API_ADMIN}/empresas/${this.id()}/convites/importar`, corpo)),
      );
    } catch (e) {
      this.aviso.set({ tipo: 'erro', texto: problemaDe(e).detail ?? 'Não foi possível ler a planilha.' });
    } finally {
      this.lendo.set(false);
    }
  }

  /** O atalho para o próximo passo: os convites saem na aba Diagnóstico. */
  private paraEnviar(): Aviso['link'] {
    return { texto: 'Enviar os convites do diagnóstico', rota: ['/administrador/empresas', this.id(), 'diagnostico'] };
  }

  protected criados(total: number) {
    this.importacao.set(null);
    this.limparFiltros();
    this.convites.reload();
    const ativo = this.dados()?.emailAtivo;
    this.aviso.set({
      tipo: 'ok',
      texto: `${numero(total)} ${total === 1 ? 'líder cadastrado' : 'líderes cadastrados'}. ${
        ativo ? 'O convite de cada um sai quando você enviar.' : 'O envio por e-mail está desligado neste servidor.'
      }`,
      link: ativo ? this.paraEnviar() : undefined,
    });
  }

  protected adicionado(nome: string) {
    this.convites.reload();
    this.limparFiltros();
    const ativo = this.dados()?.emailAtivo;
    this.aviso.set({
      tipo: 'ok',
      texto: `${nome} foi cadastrado. ${ativo ? 'O convite sai quando você enviar.' : 'O convite sai por e-mail quando o envio estiver liberado.'}`,
      link: ativo ? this.paraEnviar() : undefined,
    });
  }

  protected async baixarModelo() {
    this.baixando.set(true);
    try {
      const url = this.contas.endereco(`${API_ADMIN}/empresas/${this.id()}/convites/modelo.xlsx`);
      await baixarArquivo(url, 'convite-lideres.xlsx');
    } catch {
      this.aviso.set({ tipo: 'erro', texto: 'Não foi possível gerar a planilha agora.' });
    } finally {
      this.baixando.set(false);
    }
  }
}
