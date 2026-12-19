import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, ElementRef, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { baixarArquivo } from '../../compartilhado/download';
import { numero } from '../../compartilhado/formatos';
import { API_ADMIN, ConviteItem, Convites, EmpresaDetalhe, Importacao, PortalDoLider, StatusConvite } from '../admin-modelos';
import { EmpresaAtual } from '../empresa/empresa-atual';
import { CLASSE_STATUS, quandoNaLista, ROTULO_STATUS, situacaoNoPortal, tomDaAtividade } from './convites';
import { DetalheConvite } from './detalhe-convite';
import { NovoConvite } from './novo-convite';
import { RevisaoImportacao } from './revisao-importacao';

/** PENDENTES: os ativos que ainda não concluíram o diagnóstico (o "Ver quem falta" da aba Diagnóstico). */
type Filtro = 'todos' | 'PENDENTES' | StatusConvite;
type FiltroOrigem = 'todas' | 'convidados' | 'link';
type FiltroPortal = 'todos' | 'entrou' | 'nao-entrou';

interface Aviso {
  tipo: 'ok' | 'info' | 'erro';
  texto: string;
  /** Um atalho depois do texto (ex.: "Enviar os convites", na aba Diagnóstico). */
  link?: { texto: string; rota: (string | number)[] };
}

/**
 * A aba Líderes de uma empresa: quem são os líderes. O cadastro (planilha com revisão ou um por um), a
 * lista com a situação no diagnóstico e no Portal do Líder, e a ficha de cada um (dados, link pessoal,
 * portal, linha do tempo, inativar). Os convites, o prazo e a participação ficam na aba Diagnóstico.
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
  private readonly arquivo = viewChild<ElementRef<HTMLInputElement>>('arquivo');

  readonly id = input.required<string>();
  /** ?situacao=pendentes: abre filtrada em quem ainda não concluiu (vem do relatório de participação). */
  readonly situacao = input<string>();

  protected readonly empresa = httpResource<EmpresaDetalhe>(() => `${API_ADMIN}/empresas/${this.id()}`);
  protected readonly convites = httpResource<Convites>(() => `${API_ADMIN}/empresas/${this.id()}/convites`);
  /** O Portal do Líder de quem já criou o acesso, pelo id do convite. */
  protected readonly portal = httpResource<PortalDoLider[]>(() => `${API_ADMIN}/empresas/${this.id()}/lideres/portal`);
  private readonly dados = computed(() => (this.convites.hasValue() ? this.convites.value() : null));
  private readonly portalPorLider = computed(
    () => new Map((this.portal.hasValue() ? this.portal.value() : []).map((p) => [p.id, p] as const)),
  );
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
  protected readonly filtroPortal = signal<FiltroPortal>('todos');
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

  /** Quantos ativos já entraram no portal e quantos não (para as opções do filtro). */
  protected readonly contagemPortal = computed(() => {
    const ativos = (this.dados()?.convites ?? []).filter((c) => this.daOrigem(c) && c.status !== 'INATIVO');
    const entrou = ativos.filter((c) => this.portalPorLider().has(c.id)).length;
    return { entrou, naoEntrou: ativos.length - entrou };
  });

  protected readonly lista = computed(() => {
    const termo = this.busca().trim().toLowerCase();
    const filtro = this.filtro();
    const portal = this.filtroPortal();
    return (this.dados()?.convites ?? []).filter(
      (c) =>
        this.daOrigem(c) &&
        this.naSituacao(c, filtro) &&
        (portal === 'todos' || this.portalPorLider().has(c.id) === (portal === 'entrou')) &&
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
    () => this.filtro() !== 'todos' || this.filtroOrigem() !== 'todas' || this.filtroPortal() !== 'todos' || !!this.busca().trim(),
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

  /** O portal do líder aberto na ficha: undefined enquanto carrega, null sem conta. */
  protected readonly portalSelecionado = computed<PortalDoLider | null | undefined>(() => {
    const id = this.selecionado();
    if (id === null || this.portal.isLoading()) return undefined;
    if (this.portal.error()) return undefined;
    return this.portalPorLider().get(id) ?? null;
  });

  protected readonly carregandoPortal = computed(() => this.portal.isLoading() && !this.portal.hasValue());

  /** Sem a resposta do portal (erro), a coluna fica em branco em vez de dizer "ainda não entrou". */
  protected situacaoNoPortal(c: ConviteItem) {
    if (this.portal.error()) return { texto: '—', detalhe: null, entrou: false };
    return situacaoNoPortal(c, this.portalPorLider().get(c.id));
  }

  protected limparFiltros() {
    this.filtro.set('todos');
    this.filtroOrigem.set('todas');
    this.filtroPortal.set('todos');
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
      await baixarArquivo(`${API_ADMIN}/empresas/${this.id()}/convites/modelo.xlsx`, 'convite-lideres.xlsx');
    } catch {
      this.aviso.set({ tipo: 'erro', texto: 'Não foi possível gerar a planilha agora.' });
    } finally {
      this.baixando.set(false);
    }
  }
}
