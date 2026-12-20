import { IMAGE_LOADER, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  resource,
  signal,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { telaDeComputador } from '../../compartilhado/util';
import { Titulo } from '../../portal/catalogo';
import { carregarImagem } from '../../portal/imagens';
import { primeiroNome } from '../rh-api';
import {
  AVISO_DO_GABARITO,
  duracaoDe,
  NOTA_DE_APROVACAO,
  textoDaNota,
} from './avaliacoes-do-lider';
import { AvisoDaAba } from './aviso-da-aba';
import {
  AulaNoPainel,
  ESTADOS_NO_CONTEUDO,
  EstadoNoConteudo,
  LiderNoPainel,
  naAula,
  ondeEstaNoConteudo,
  ondeParouNaAula,
  ORDEM_DOS_ESTADOS,
  painelDoConteudo,
  ParadoNaAula,
  pontoDoVideo,
} from './conteudo-na-equipe';
import { AbaDoConteudo, AbaDoLider, DadosDaAba, Periodo } from './dados-da-aba';
import { EvolucaoDoLider } from './dados-exemplo';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA } from './dados-lider';
import { GraficoSemanas } from './grafico-semanas';
import { IconeDev } from './icone-dev';
import { ImpressaoDoRelatorio } from './impressao-do-relatorio';
import { AbreMenuDoPdf, MenuDoPdf } from './menu-do-pdf';
import { PdfDoRelatorio } from './pdf-do-relatorio';
import {
  impressoDoConteudo,
  montarRelatorioDoConteudo,
  RelatorioDoConteudo,
} from './relatorio-do-conteudo';
import { nomeDaPlanilhaDoConteudo, planilhaDoConteudo } from './planilha-do-conteudo';
import { salvarBlob } from '../../compartilhado/download';
import { decimal, haQuanto, horas, iniciais, porcentagem } from './situacoes';

type FiltroDosLideres = 'todos' | EstadoNoConteudo;
type OrdemDosLideres = 'atencao' | 'progresso' | 'tempo' | 'nota' | 'nome';

/** O que o painel pode fazer daqui: lembrar quem parou, indicar a quem não começou, parabenizar e convidar. */
interface AcaoDoConteudo {
  tipo: 'lembrar' | 'indicar' | 'reconhecer' | 'convidar';
  icone: string;
  /** "Lembrar os 3 que pararam". */
  rotulo: string;
  /** O rótulo do botão pequeno ("Lembrar"). */
  curto: string;
  lideres: EvolucaoDoLider[];
}

const NOMES_DAS_ORDENS: Record<OrdemDosLideres, string> = {
  atencao: 'Atenção primeiro',
  progresso: 'Mais avançados',
  tempo: 'Mais tempo no conteúdo',
  nota: 'Maior nota',
  nome: 'Nome',
};

const CURTIDAS = { amei: 'Amei', gostei: 'Gostei', nao: 'Não gostei' } as const;

/** Sem acento e em minúsculas: a busca acha "Joao" em "João". */
const semAcento = (texto: string) =>
  texto
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

/** Um número por conteúdo, para o botão do PDF voltar ao normal ao passar de conteúdo. */
const numeroDoConteudo = (id: string) =>
  [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

/**
 * Um conteúdo no grupo, como o painel do líder: o painel do administrador abre pelo cartão da seção Conteúdos e passa de
 * um em um (pelas setas da tela ou do teclado). No celular ocupa a tela inteira; do tablet em diante abre
 * no meio, grande; no computador se divide em dois: à esquerda o resumo sempre à vista (a frase, quem
 * concluiu, está fazendo, parou ou não começou, as ações e os números), à direita o detalhe em abas: a
 * visão geral (o relatório, a comparação com os outros conteúdos, as semanas e os horários), aula a aula
 * (até onde chegam, quem parou e em que ponto do vídeo, o tempo e quem reviu), os líderes (um por linha;
 * tocar abre o painel do líder) e as avaliações dos módulos (as notas e, pergunta a pergunta, a 1ª
 * tentativa). Tudo respeita o cargo escolhido na aba.
 */
@Component({
  selector: 'app-conteudo-portal-rh',
  imports: [
    AbreMenuDoPdf,
    AvisoDaAba,
    GraficoSemanas,
    IconeDev,
    MenuDoPdf,
    NgOptimizedImage,
    NgTemplateOutlet,
  ],
  providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
  host: { '(document:keydown)': 'tecla($event)' },
  templateUrl: './conteudo-portal-rh.html',
  styleUrls: [
    '../acompanhar.css',
    './folha.css',
    './lider-portal.css',
    './secoes.css',
    './conteudos.css',
    './conteudo-portal.css',
  ],
})
export class ConteudoPortalRh {
  readonly titulo = input.required<Titulo>();
  /** "3 de 12": a posição nos cartões da seção. */
  readonly posicao = input('');
  readonly temAnterior = input(false);
  readonly temProximo = input(false);

  readonly fechar = output<void>();
  readonly anterior = output<void>();
  readonly proximo = output<void>();

  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly impressao = inject(ImpressaoDoRelatorio);
  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');
  private readonly antesDasAbas = viewChild<ElementRef<HTMLElement>>('antesDasAbas');

  protected readonly numero = numero;
  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly decimal = decimal;
  protected readonly iniciais = iniciais;
  protected readonly nota = textoDaNota;
  protected readonly duracao = duracaoDe;
  protected readonly ponto = pontoDoVideo;
  protected readonly naAula = naAula;
  protected readonly estados = ESTADOS_NO_CONTEUDO;
  protected readonly curtidas = CURTIDAS;
  protected readonly ordens = Object.entries(NOMES_DAS_ORDENS) as [OrdemDosLideres, string][];
  protected readonly dias = DIAS_DA_SEMANA;
  protected readonly blocos = BLOCOS_DO_DIA;
  protected readonly periodos: Periodo[] = [7, 30, 90];
  protected readonly aprovacao = NOTA_DE_APROVACAO;
  protected readonly avisoDoGabarito = AVISO_DO_GABARITO;

  /** Computador (a partir de 1024 px): o painel em duas colunas, com o resumo sempre à vista. */
  protected readonly largo = telaDeComputador();
  /** De que lado veio o conteúdo (−1 o anterior, 1 o próximo): ele entra deslizando de lá. */
  protected readonly vindo = signal<-1 | 0 | 1>(0);

  // ---------------------------------------------------------------- os dados
  /** O que o servidor manda quando o painel abre (guardado por 2 minutos): o começo, o tempo de cada aula e as notas. */
  protected readonly doServidor = resource({
    params: () => this.titulo().id,
    loader: async ({ params }) => ({
      id: params,
      dados: await this.dados.detalheDoConteudo(params),
    }),
  });
  private readonly servidor = computed(() => {
    const v = this.doServidor.hasValue() ? this.doServidor.value() : undefined;
    return v && v.id === this.titulo().id ? v.dados : null;
  });
  /** O servidor já respondeu por este conteúdo: o começo de cada um, o tempo por aula e as notas estão na tela. */
  protected readonly servidorPronto = computed(() => this.servidor() !== null);
  private readonly usos = computed(
    () => new Map((this.dados.uso()?.lideres ?? []).map((l) => [l.id, l])),
  );

  protected readonly painel = computed(() => {
    const t = this.titulo();
    return painelDoConteudo({
      titulo: t,
      categorias: this.dados.categorias(),
      linhas: this.dados.linhas(),
      usos: this.usos(),
      hoje: this.dados.hoje(),
      periodo: this.dados.periodo(),
      servidor: this.servidor(),
      indicadoEm: (id) =>
        this.dados.indicacoes.de(id).find((i) => i.tituloId === t.id)?.quando ?? null,
      doTime: this.dados.conteudos(),
    });
  });

  // ---------------------------------------------------------------- as abas
  protected readonly abas = computed(() => {
    const p = this.painel();
    const abas: { id: AbaDoConteudo; nome: string; curto: string }[] = [
      { id: 'visao', nome: 'Visão geral', curto: 'Visão geral' },
      p.umVideo
        ? { id: 'aulas', nome: 'Onde param', curto: 'Onde param' }
        : { id: 'aulas', nome: 'Aula a aula', curto: 'Aulas' },
      { id: 'lideres', nome: 'Líderes', curto: 'Líderes' },
    ];
    if (p.avaliacoes.length)
      abas.push({ id: 'avaliacoes', nome: 'Avaliações', curto: 'Avaliações' });
    return abas;
  });
  /** O que o relatório traz (o de um vídeo só não tem aula a aula; sem avaliação, não fala de notas). */
  protected readonly sobreORelatorio = computed(() => {
    const p = this.painel();
    const partes = ['Os números', p.umVideo ? 'onde param no vídeo' : 'aula a aula', 'cada líder'];
    if (p.avaliacoes.length) partes.push('as avaliações, com as respostas pergunta a pergunta');
    return `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}.`;
  });
  protected readonly aba = computed<AbaDoConteudo>(() => {
    const aba = this.dados.abaDoConteudo();
    return this.abas().some((a) => a.id === aba) ? aba : 'visao';
  });

  // ---------------------------------------------------------------- o resumo
  protected readonly anuncio = computed(() =>
    [this.titulo().nome, this.posicao()].filter(Boolean).join(', '),
  );
  /** "8 aulas em 3 módulos · 1 h 20 min". */
  protected readonly sobre = computed(() => {
    const p = this.painel();
    const aulas = p.umVideo
      ? 'Um vídeo'
      : `${p.aulas.length} aulas${p.variosModulos ? ` em ${p.modulos.length} módulos` : ''}`;
    return p.duracao ? `${aulas} · ${duracaoDe(p.duracao)}` : aulas;
  });
  /** A barra de quem concluiu, está fazendo, parou e não começou (quem não tem acesso fica de fora). */
  protected readonly barra = computed(() => {
    const p = this.painel();
    const ordem: EstadoNoConteudo[] = ['concluiu', 'andamento', 'parou', 'naoComecou'];
    return ordem.map((estado) => ({
      estado,
      quantos: p.contagem[estado],
      parte: p.comAcesso ? p.contagem[estado] / p.comAcesso : 0,
    }));
  });
  protected readonly descricaoDaBarra = computed(() =>
    this.barra()
      .filter((b) => b.quantos)
      .map(
        (b) =>
          `${b.quantos} ${b.quantos === 1 ? ESTADOS_NO_CONTEUDO[b.estado].rotulo.toLocaleLowerCase('pt-BR') : ESTADOS_NO_CONTEUDO[b.estado].plural.toLocaleLowerCase('pt-BR')}`,
      )
      .join(', '),
  );

  /** As ações do painel, a mais urgente primeiro. */
  protected readonly acoes = computed<AcaoDoConteudo[]>(() => {
    const p = this.painel();
    const periodo = this.dados.periodo();
    const de = (filtro: (l: LiderNoPainel) => boolean) => p.lideres.filter(filtro).map((l) => l.e);
    const um = (lideres: EvolucaoDoLider[]) => primeiroNome(lideres[0].lider.nome);
    const lista: AcaoDoConteudo[] = [];
    const parados = de((l) => l.estado === 'parou');
    if (parados.length)
      lista.push({
        tipo: 'lembrar',
        icone: 'sino',
        curto: 'Lembrar',
        lideres: parados,
        rotulo:
          parados.length === 1
            ? `Lembrar ${um(parados)}, que parou`
            : `Lembrar os ${numero(parados.length)} que pararam`,
      });
    const naoComecaram = de((l) => l.estado === 'naoComecou');
    if (naoComecaram.length)
      lista.push({
        tipo: 'indicar',
        icone: 'indicar',
        curto: 'Indicar',
        lideres: naoComecaram,
        rotulo:
          naoComecaram.length === 1
            ? `Indicar a ${um(naoComecaram)}`
            : `Indicar aos ${numero(naoComecaram.length)} que não começaram`,
      });
    const concluiram = de((l) => l.estado === 'concluiu' && (l.concluidoHa ?? periodo) < periodo);
    if (concluiram.length)
      lista.push({
        tipo: 'reconhecer',
        icone: 'conquista',
        curto: 'Parabenizar',
        lideres: concluiram,
        rotulo:
          concluiram.length === 1
            ? `Parabenizar ${um(concluiram)}`
            : `Parabenizar os ${numero(concluiram.length)} que concluíram`,
      });
    const semAcesso = de((l) => l.estado === 'semAcesso');
    if (semAcesso.length)
      lista.push({
        tipo: 'convidar',
        icone: 'convite',
        curto: 'Convidar',
        lideres: semAcesso,
        rotulo:
          semAcesso.length === 1
            ? `Convidar ${um(semAcesso)} para o portal`
            : `Convidar os ${numero(semAcesso.length)} sem acesso`,
      });
    return lista;
  });

  // ---------------------------------------------------------------- os números
  /** "2 amaram · 2 gostaram · 1 não gostou". */
  protected readonly textoDasCurtidas = computed(() => {
    const c = this.painel().curtidas;
    return [
      c.amei ? `${c.amei === 1 ? '1 amou' : `${numero(c.amei)} amaram`}` : '',
      c.gostei ? `${c.gostei === 1 ? '1 gostou' : `${numero(c.gostei)} gostaram`}` : '',
      c.nao ? `${c.nao === 1 ? '1 não gostou' : `${numero(c.nao)} não gostaram`}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });
  /** "2 começaram · 1 concluiu". */
  protected readonly textoDasIndicacoes = computed(() => {
    const i = this.painel().indicacoes;
    return `${i.comecaram === 1 ? '1 começou' : `${numero(i.comecaram)} começaram`} · ${i.concluiram === 1 ? '1 concluiu' : `${numero(i.concluiram)} concluíram`}`;
  });

  // ---------------------------------------------------------------- a visão geral
  /** "+12 pontos" ou "−8 pontos": a diferença para os outros conteúdos, em pontos percentuais. */
  protected diferenca(aqui: number, time: number): string {
    const pontos = Math.round((aqui - time) * 100);
    if (pontos === 0) return 'igual à média';
    return `${pontos > 0 ? '+' : '−'}${Math.abs(pontos)} ${Math.abs(pontos) === 1 ? 'ponto' : 'pontos'}`;
  }
  /** "Nas 12 semanas, 4 começaram e 2 concluíram." */
  protected readonly resumoDasSemanas = computed(() => {
    if (!this.servidorPronto()) return 'Carregando quem começou e concluiu em cada semana…';
    const s = this.painel().semanas;
    const comecaram = s.comecos.reduce((a, b) => a + b, 0);
    const concluiram = s.conclusoes.reduce((a, b) => a + b, 0);
    if (!comecaram && !concluiram)
      return 'Ninguém começou nem concluiu nas últimas 12 semanas. Escolha uma coluna para ver a semana.';
    return `Nas últimas 12 semanas, ${comecaram === 1 ? '1 começou' : `${numero(comecaram)} começaram`} e ${concluiram === 1 ? '1 concluiu' : `${numero(concluiram)} concluíram`}. Escolha uma coluna para ver a semana.`;
  });
  /** A comparação com os outros conteúdos que o time começou (só com base para comparar). */
  protected readonly comparacao = computed(() => {
    const p = this.painel();
    const linhas: { rotulo: string; aqui: number; time: number; texto: string }[] = [];
    if (p.taxa !== null && p.taxaDoTime !== null)
      linhas.push({
        rotulo: 'Concluíram',
        aqui: p.taxa,
        time: p.taxaDoTime,
        texto: 'dos que começaram',
      });
    if (p.curtidas.parte !== null && p.gostaramDoTime !== null)
      linhas.push({
        rotulo: 'Gostaram',
        aqui: p.curtidas.parte,
        time: p.gostaramDoTime,
        texto: 'de quem avaliou',
      });
    return linhas;
  });
  protected readonly formatarMinutos = (v: number) => horas(v);
  protected readonly detalheDaSemana = (i: number) => {
    const s = this.painel().semanas;
    const partes = [
      s.comecos[i] ? (s.comecos[i] === 1 ? '1 começou' : `${s.comecos[i]} começaram`) : '',
      s.conclusoes[i]
        ? s.conclusoes[i] === 1
          ? '1 concluiu'
          : `${s.conclusoes[i]} concluíram`
        : '',
    ];
    return partes.filter(Boolean).join(' · ') || 'Ninguém começou nem concluiu';
  };
  protected readonly celulaAtiva = signal<{ dia: number; bloco: number } | null>(null);
  /** "na terça, das 12h às 14h". */
  protected readonly pico = computed(() => {
    const pico = this.painel().horarios.pico;
    if (!pico) return null;
    const [de, ate] = BLOCOS_DO_DIA[pico.bloco].split('–');
    return `${pico.dia >= 5 ? 'no' : 'na'} ${DIAS_DA_SEMANA[pico.dia].toLocaleLowerCase('pt-BR')}, das ${de} às ${ate}`;
  });

  // ---------------------------------------------------------------- aula a aula
  protected readonly chegaram = computed(() => this.painel().aulas.map((a) => a.chegaram));
  protected readonly rotulosDasAulas = computed(() =>
    this.painel().aulas.map((a) =>
      this.painel().variosModulos ? `M${a.modulo} · A${a.indice + 1}` : `Aula ${a.indice + 1}`,
    ),
  );
  protected readonly formatarLideres = (v: number) =>
    v === 1 ? '1 líder' : `${numero(v)} líderes`;
  protected readonly detalheDaAula = (i: number) => this.painel().aulas[i]?.nome ?? '';
  /** Os parados do vídeo único (o conteúdo de um vídeo só). */
  protected readonly paradosNoVideo = computed(() => this.painel().aulas[0]?.parados ?? []);

  // ---------------------------------------------------------------- os líderes
  protected readonly filtro = linkedSignal<string, FiltroDosLideres>({
    source: () => this.titulo().id,
    computation: () => 'todos',
  });
  protected readonly busca = linkedSignal({
    source: () => this.titulo().id,
    computation: () => '',
  });
  protected readonly ordem = signal<OrdemDosLideres>('atencao');
  protected readonly chips = computed(() => {
    const p = this.painel();
    return [
      { valor: 'todos' as FiltroDosLideres, texto: 'Todos', total: p.lideres.length },
      ...ORDEM_DOS_ESTADOS.filter((s) => p.contagem[s] > 0).map((s) => ({
        valor: s as FiltroDosLideres,
        texto: s === 'semAcesso' ? 'Sem acesso' : ESTADOS_NO_CONTEUDO[s].plural,
        total: p.contagem[s],
      })),
    ];
  });
  protected readonly filtroAtual = computed<FiltroDosLideres>(() =>
    this.chips().some((c) => c.valor === this.filtro()) ? this.filtro() : 'todos',
  );
  protected readonly lista = computed(() => {
    const termo = semAcento(this.busca().trim());
    const filtro = this.filtroAtual();
    const porNome = (a: LiderNoPainel, b: LiderNoPainel) =>
      a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR');
    const lideres = this.painel().lideres.filter(
      (l) =>
        (filtro === 'todos' || l.estado === filtro) &&
        (!termo || semAcento(l.e.lider.nome).includes(termo)),
    );
    switch (this.ordem()) {
      case 'progresso':
        return [...lideres].sort((a, b) => b.progresso - a.progresso || porNome(a, b));
      case 'tempo':
        return [...lideres].sort((a, b) => b.segundos - a.segundos || porNome(a, b));
      case 'nota':
        return [...lideres].sort(
          (a, b) => (b.notas?.melhor ?? -1) - (a.notas?.melhor ?? -1) || porNome(a, b),
        );
      case 'nome':
        return [...lideres].sort(porNome);
      default:
        return lideres;
    }
  });
  /** A ação da lista filtrada (lembrar os que pararam, indicar aos que não começaram…). */
  protected readonly acaoDaLista = computed(() => {
    const filtro = this.filtroAtual();
    const tipo =
      filtro === 'parou'
        ? 'lembrar'
        : filtro === 'naoComecou'
          ? 'indicar'
          : filtro === 'concluiu'
            ? 'reconhecer'
            : filtro === 'semAcesso'
              ? 'convidar'
              : null;
    return tipo ? (this.acoes().find((a) => a.tipo === tipo) ?? null) : null;
  });
  protected readonly ordensQueValem = computed(() =>
    this.ordens.filter(([valor]) => valor !== 'nota' || this.painel().avaliacoes.length > 0),
  );

  // ---------------------------------------------------------------- o relatório (PDF e Excel)
  protected readonly pdf = new PdfDoRelatorio<RelatorioDoConteudo>({
    lider: () => numeroDoConteudo(this.titulo().id),
    montar: () => this.relatorio(),
    chave: (r) => JSON.stringify({ ...r, geradoEm: '' }),
    imprimir: (r) => this.impressao.imprimir(impressoDoConteudo(r)),
    gerar: (r) => this.impressao.gerarPdf(impressoDoConteudo(r), this.dados.urlDoRelatorioPdf()),
    oQue: () => `o relatório de ${this.titulo().nome}`,
    avisar: (texto) => this.dados.avisar(texto),
    janela: () => this.documento.defaultView,
  });
  /** A planilha acabou de baixar: o botão confirma por alguns segundos (passar de conteúdo zera). */
  protected readonly baixou = linkedSignal({
    source: () => this.titulo().id,
    computation: () => false,
  });
  private relogioDoDownload: ReturnType<typeof setTimeout> | undefined;
  protected readonly anuncioDoArquivo = computed(() => {
    const nome = this.titulo().nome;
    const pdf = this.pdf.estado();
    if (pdf === 'gerando') return `Gerando o PDF de ${nome}…`;
    if (pdf === 'baixado') return `Relatório de ${nome} baixado em PDF.`;
    return this.baixou() ? `Relatório de ${nome} baixado em Excel.` : '';
  });

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
    inject(DestroyRef).onDestroy(() => {
      this.impressao.limpar();
      clearTimeout(this.relogioDoDownload);
      this.pdf.parar();
      this.dados.ordemPedida.set(null);
    });
    // No celular a barra das abas rola de lado: a aba escolhida fica sempre inteira à vista.
    afterRenderEffect(() => {
      const botao = this.documento.getElementById(`aba-conteudo-${this.aba()}`);
      this.titulo();
      const barra = botao?.parentElement;
      if (!botao || !barra || barra.scrollWidth <= barra.clientWidth) return;
      const inicio = botao.offsetLeft - 16;
      const fim = botao.offsetLeft + botao.offsetWidth + 16;
      if (inicio < barra.scrollLeft) barra.scrollLeft = inicio;
      else if (fim > barra.scrollLeft + barra.clientWidth)
        barra.scrollLeft = fim - barra.clientWidth;
    });
  }

  /** O relatório com o que o painel mostra agora (montado na hora do toque). */
  private relatorio(): RelatorioDoConteudo {
    return montarRelatorioDoConteudo(this.painel(), {
      empresa: this.dados.nomeDoGrupo(),
      cargo: this.dados.cargo(),
      periodo: this.dados.periodo(),
      hoje: this.dados.hoje(),
      agora: new Date(),
      completo: this.servidor() !== null,
    });
  }

  protected baixarPlanilha(): void {
    const r = this.relatorio();
    salvarBlob(planilhaDoConteudo(r), nomeDaPlanilhaDoConteudo(r));
    clearTimeout(this.relogioDoDownload);
    this.baixou.set(true);
    this.relogioDoDownload = setTimeout(() => this.baixou.set(false), 4000);
  }

  // ---------------------------------------------------------------- o que cada líder diz na lista
  protected estiloDe(l: LiderNoPainel) {
    return ESTADOS_NO_CONTEUDO[l.estado];
  }

  /** "Parou na Aula 3, em 4:10 de 12:00 · sem avançar há 3 semanas". */
  protected ondeEsta(l: LiderNoPainel): string {
    return ondeEstaNoConteudo(l, this.painel().umVideo);
  }

  /** "em 4:10 de 12:00 · há 3 semanas": onde um parado parou. */
  protected ondeParou(x: ParadoNaAula): string {
    return ondeParouNaAula(x);
  }

  protected rotuloDosParados(a: AulaNoPainel): string {
    return a.parados.length === 1
      ? `Lembrar ${primeiroNome(a.parados[0].e.lider.nome)}`
      : `Lembrar os ${a.parados.length}`;
  }

  protected paradosDe(a: AulaNoPainel): EvolucaoDoLider[] {
    return a.parados.map((x) => x.e);
  }

  protected primeiro(e: EvolucaoDoLider): string {
    return primeiroNome(e.lider.nome);
  }

  // ---------------------------------------------------------------- as notas
  /** As faixas da melhor nota: abaixo de 5, de 5 a 6,9, de 7 a 8,9 e de 9 a 10. */
  protected readonly faixas = [
    { rotulo: 'Abaixo de 5', cor: 'var(--color-travada)' },
    { rotulo: '5 a 6,9', cor: 'var(--color-plato)' },
    { rotulo: '7 a 8,9', cor: '#5DAE87' },
    { rotulo: '9 a 10', cor: 'var(--color-ascensao)' },
  ];

  protected descricaoDasFaixas(quantos: number[]): string {
    return this.faixas
      .map((f, i) => `${f.rotulo}: ${quantos[i] === 1 ? '1 líder' : `${quantos[i]} líderes`}`)
      .join('; ');
  }

  /** A barra do acerto de uma pergunta: verde de 70% para cima, âmbar de 40% a 69%, vermelho abaixo. */
  protected corDoAcerto(parte: number): string {
    return parte >= 0.7
      ? 'var(--color-ascensao)'
      : parte >= 0.4
        ? 'var(--color-plato)'
        : 'var(--color-travada)';
  }

  // ---------------------------------------------------------------- ações
  protected fazer(a: AcaoDoConteudo): void {
    const t = this.titulo();
    if (a.tipo === 'indicar')
      this.dados.indicar(a.lideres, { rotulo: 'O conteúdo que você está vendo', titulos: [t] });
    else if (a.tipo === 'convidar') this.dados.escrever('convidar', a.lideres);
    else this.dados.escrever(a.tipo, a.lideres, { titulo: t });
  }

  protected lembrar(lideres: EvolucaoDoLider[]): void {
    this.dados.escrever('lembrar', lideres, { titulo: this.titulo() });
  }

  /** Abre o painel do líder por cima deste; as setas dele passam pela lista de onde ele saiu. */
  protected abrirLider(
    e: EvolucaoDoLider,
    aba: AbaDoLider = 'conteudos',
    sequencia: readonly EvolucaoDoLider[] = this.painel().lideres.map((l) => l.e),
  ): void {
    this.dados.ordemPedida.set(sequencia.map((x) => x.lider.id));
    this.dados.abrirLider(e.lider.id, aba);
  }

  protected abrirDaLista(l: LiderNoPainel): void {
    this.abrirLider(
      l.e,
      'conteudos',
      this.lista().map((x) => x.e),
    );
  }

  /** Tocou num estado da barra: a aba Líderes abre só com eles. */
  protected verEstado(estado: EstadoNoConteudo): void {
    this.filtro.set(estado);
    this.escolherAba('lideres');
  }

  protected mudarOrdem(valor: string): void {
    this.ordem.set(valor as OrdemDosLideres);
  }

  protected passar(passo: -1 | 1): void {
    this.vindo.set(passo);
    if (passo < 0) this.anterior.emit();
    else this.proximo.emit();
  }

  /**
   * Trocou de aba com a barra presa no alto: a aba nova começa do começo, e não no meio da anterior.
   * Trocar o conteúdo da aba pode levar a rolagem ao topo no meio do desenho (ao sair da Visão geral, por
   * exemplo): depois de desenhar, a posição é confirmada.
   */
  protected escolherAba(aba: AbaDoConteudo): void {
    this.dados.abaDoConteudo.set(aba);
    const ancora = this.antesDasAbas()?.nativeElement;
    const rolagem = ancora ? this.rolagemDe(ancora) : null;
    if (!ancora || !rolagem) return;
    const acima = ancora.getBoundingClientRect().top - rolagem.getBoundingClientRect().top;
    if (acima >= 0) return;
    const alvo = rolagem.scrollTop + acima;
    rolagem.scrollTop = alvo;
    afterNextRender({ write: () => (rolagem.scrollTop = alvo) }, { injector: this.injector });
  }

  /** As setas andam entre as abas (Início e Fim vão para a primeira e a última). */
  protected teclaNasAbas(evento: KeyboardEvent): void {
    const abas = this.abas();
    const i = abas.findIndex((a) => a.id === this.aba());
    const destino =
      evento.key === 'ArrowRight'
        ? (i + 1) % abas.length
        : evento.key === 'ArrowLeft'
          ? (i - 1 + abas.length) % abas.length
          : evento.key === 'Home'
            ? 0
            : evento.key === 'End'
              ? abas.length - 1
              : null;
    if (destino === null) return;
    evento.preventDefault();
    this.escolherAba(abas[destino].id);
    this.documento
      .getElementById(`aba-conteudo-${abas[destino].id}`)
      ?.focus({ preventScroll: true });
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }

  /**
   * ← e → passam de conteúdo (fora dos campos e das abas, sem Alt e sem outra folha por cima: o painel
   * de um líder aberto daqui passa de líder com as mesmas setas).
   */
  protected tecla(evento: KeyboardEvent): void {
    if (
      evento.defaultPrevented ||
      evento.altKey ||
      evento.ctrlKey ||
      evento.metaKey ||
      evento.shiftKey
    )
      return;
    const alvo = evento.target as HTMLElement | null;
    if (alvo?.closest('input, textarea, select, [contenteditable], [role="tablist"]')) return;
    if (
      this.documento.querySelector(
        'dialog.folha-centro[open], dialog.folha-lider[open]:not(.folha-conteudo)',
      )
    )
      return;
    if (evento.key === 'ArrowLeft' && this.temAnterior()) this.passar(-1);
    if (evento.key === 'ArrowRight' && this.temProximo()) this.passar(1);
  }

  // ---------------------------------------------------------------- os horários
  protected corDa(v: number): string {
    const parte = v / this.painel().horarios.maximo;
    return v === 0
      ? 'var(--color-nevoa-2)'
      : `color-mix(in oklab, var(--color-abeto) ${Math.round(10 + parte * 88)}%, var(--color-nevoa))`;
  }

  protected blocoCurto(b: number): string {
    return this.blocos[b].replace('h–', '–');
  }

  /** O elemento que rola em volta: a coluna do detalhe no computador, o painel inteiro no celular. */
  private rolagemDe(elemento: HTMLElement): HTMLElement | null {
    for (let pai = elemento.parentElement; pai; pai = pai.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(pai).overflowY)) return pai;
    }
    return null;
  }
}
