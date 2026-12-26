import { httpResource } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { numero, quando } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { CentralDoSuporte } from './central-do-suporte';
import type { Historico, NoHistorico } from './dados-do-suporte';
import { diaCurto, diaISO, ehDia, maisDias } from './dias';
import { seOFocoSumir } from './foco';
import { FiltroDoHistorico, SuporteApi } from './suporte-api';
import { ValeAoEscolher } from './vale-ao-escolher';

type NomeDoFiltro = keyof FiltroDoHistorico;
type Mudanca = Partial<Record<NomeDoFiltro, string | null>>;

const FILTROS: readonly NomeDoFiltro[] = [
  'busca',
  'situacao',
  'de',
  'ate',
  'atendente',
  'assunto',
  'fim',
  'avaliacao',
  'testes',
  'por',
  'pagina',
];
const SITUACOES = [
  { id: '', nome: 'Todos' },
  { id: 'abertos', nome: 'Abertos' },
  { id: 'encerrados', nome: 'Encerrados' },
];
const FINS = [
  { id: 'resolvido', nome: 'Resolvido' },
  { id: 'nao-resolvido', nome: 'Não resolvido' },
  { id: 'inatividade', nome: 'Sem resposta do líder' },
  { id: 'desistencia', nome: 'Saiu da fila' },
];
const AVALIACOES = [
  { id: 'atencao', nome: 'Pede atenção' },
  { id: 'baixa', nome: 'Nota até 6 ou não resolvido' },
  { id: 'com', nome: 'Com nota' },
  { id: 'sem', nome: 'Sem nota' },
];
const PERIODOS = [
  { nome: 'Hoje', dias: 1 },
  { nome: '7 dias', dias: 7 },
  { nome: '30 dias', dias: 30 },
];

/**
 * Suporte › Histórico: todos os atendimentos, do mais novo para o mais antigo. A busca e os filtros ficam no endereço: voltar
 * de uma conversa, ou mandar o link para alguém da equipe, mostra a mesma lista. A planilha leva a lista inteira do filtro.
 */
@Component({
  selector: 'app-historico-do-suporte',
  imports: [Icone, RouterLink, ValeAoEscolher],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './historico-do-suporte.css'],
  templateUrl: './historico-do-suporte.html',
})
export class HistoricoDoSuporte {
  private readonly api = inject(SuporteApi);
  private readonly central = inject(CentralDoSuporte);
  private readonly router = inject(Router);
  private readonly parametros = toSignal(inject(ActivatedRoute).queryParamMap, {
    requireSync: true,
  });

  /** Falso com uma conversa aberta por cima: a lista espera, e se atualiza quando a pessoa volta. */
  readonly aVista = input(true);
  /** Uma conversa vai abrir. */
  readonly abriu = output();

  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly situacoes = SITUACOES;
  protected readonly fins = FINS;
  protected readonly avaliacoes = AVALIACOES;
  protected readonly periodos = PERIODOS;
  protected readonly vazias = Array.from({ length: 6 }, (_, i) => i);
  protected readonly hoje = computed(() => diaISO(this.central.relogio()));

  protected readonly filtro = computed<FiltroDoHistorico>(
    () => {
      const p = this.parametros();
      const f: FiltroDoHistorico = {};
      for (const nome of FILTROS) {
        const valor = p.get(nome);
        if (valor && (ehDia(valor) || (nome !== 'de' && nome !== 'ate'))) f[nome] = valor;
      }
      return f;
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  /** O que este campo mandou para o endereço e ainda não voltou dele. */
  private procurado: string | null = null;
  /** O endereço só muda o campo quando a busca veio de outro lugar: o que ele acabou de mandar pode já ter mais uma letra (ou um espaço). */
  protected readonly busca = linkedSignal<string, string>({
    source: () => this.filtro().busca ?? '',
    computation: (doEndereco, antes) => {
      const daqui = doEndereco === this.procurado;
      this.procurado = null;
      return antes && daqui ? antes.value : doEndereco;
    },
  });
  protected readonly planilha = computed(() => this.api.enderecoDaPlanilha(this.filtro()));

  protected readonly lista = signal<Historico | null>(null);
  protected readonly carregando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly comFiltros = signal(false);

  protected readonly assuntos = this.central.assuntos;
  private readonly usuarios = httpResource<{ id: number; nome: string }[]>(
    () => '/api/admin/usuarios',
    { defaultValue: [] },
  );
  protected readonly equipe = computed(() =>
    this.usuarios.hasValue() ? this.usuarios.value() : [],
  );

  private readonly inicioDaLista = viewChild<ElementRef<HTMLElement>>('inicio');
  private readonly seOFocoSumir = seOFocoSumir();
  private esperaDaBusca: ReturnType<typeof setTimeout> | undefined;
  private leitura = 0;

  /** Os filtros em uso, um a um: tocar num deles o tira. */
  protected readonly emUso = computed<{ texto: string; tirar: Mudanca }[]>(() => {
    const f = this.filtro();
    const nome = (lista: readonly { id: string | number; nome: string }[], id?: string) =>
      lista.find((x) => String(x.id) === id)?.nome;
    const uso: { texto: string | undefined; tirar: Mudanca }[] = [];
    if (f.de || f.ate) {
      const tirar = { de: null, ate: null, por: null };
      uso.push({ texto: noPeriodo(f.de, f.ate, f.por === 'encerrado'), tirar });
    }
    if (f.atendente) {
      const quem = nome(this.equipe(), f.atendente);
      uso.push({ texto: quem ? `Com ${quem}` : 'Uma pessoa', tirar: { atendente: null } });
    }
    if (f.assunto) {
      uso.push({
        texto: nome(this.assuntos(), f.assunto) ?? 'Um assunto',
        tirar: { assunto: null },
      });
    }
    if (f.fim) uso.push({ texto: nome(FINS, f.fim), tirar: { fim: null } });
    if (f.avaliacao) uso.push({ texto: nome(AVALIACOES, f.avaliacao), tirar: { avaliacao: null } });
    if (f.testes) uso.push({ texto: 'Com os testes da equipe', tirar: { testes: null } });
    return uso.filter((u): u is { texto: string; tirar: Mudanca } => !!u.texto);
  });
  protected readonly filtrando = computed(
    () => !!this.filtro().busca || !!this.filtro().situacao || this.emUso().length > 0,
  );

  constructor() {
    this.central.comOsAssuntos();
    effect(() => {
      const f = this.filtro();
      if (this.aVista()) untracked(() => void this.ler(f));
    });
  }

  protected async ler(f = this.filtro()): Promise<void> {
    const minha = ++this.leitura;
    this.carregando.set(true);
    this.falha.set(null);
    try {
      const lista = await this.api.historico(f);
      if (minha === this.leitura) this.lista.set(lista);
    } catch (e) {
      if (minha === this.leitura) {
        this.falha.set(falhaDe(e, 'Não deu para abrir o histórico. Confira a internet.'));
      }
    } finally {
      if (minha === this.leitura) this.carregando.set(false);
    }
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
    clearTimeout(this.esperaDaBusca);
    this.esperaDaBusca = setTimeout(() => {
      this.procurado = texto.trim();
      void this.mudar({ busca: this.procurado || null });
    }, 350);
  }

  /** Um filtro novo volta para a primeira página, sem sair do lugar nem encher o "voltar" do navegador. */
  protected mudar(mudanca: Mudanca): Promise<boolean> {
    return this.router.navigate([], {
      queryParams: { pagina: null, ...mudanca },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  /** O botão usado some com o filtro: quem usa o teclado segue no próximo, ou na busca. */
  protected async tirar(mudanca: Mudanca): Promise<void> {
    await this.mudar(mudanca);
    this.seOFocoSumir('.em-uso');
    this.seOFocoSumir('#busca-no-historico');
  }

  protected noPeriodo(dias: number): void {
    void this.mudar({ de: maisDias(this.hoje(), 1 - dias), ate: this.hoje() });
  }

  protected esteEOPeriodo(dias: number): boolean {
    const f = this.filtro();
    return f.ate === this.hoje() && f.de === maisDias(this.hoje(), 1 - dias);
  }

  protected limpar(): void {
    clearTimeout(this.esperaDaBusca);
    this.busca.set('');
    void this.tirar(Object.fromEntries(FILTROS.map((nome) => [nome, null])));
  }

  protected async irParaAPagina(pagina: number): Promise<void> {
    await this.router.navigate([], {
      queryParams: { pagina: pagina > 1 ? pagina : null },
      queryParamsHandling: 'merge',
      state: MANTER_ROLAGEM,
    });
    this.inicioDaLista()?.nativeElement.scrollIntoView({ block: 'start' });
  }

  protected comoEsta(a: NoHistorico): string {
    if (a.situacao === 'encerrado') return a.fimPorExtenso ?? 'Encerrado';
    return a.situacao === 'fila' ? 'Na fila' : 'Em atendimento';
  }

  protected tom(a: NoHistorico): string {
    if (a.situacao !== 'encerrado') return 'aberto';
    if (a.fim === 'resolvido') return 'bom';
    return a.fim === 'nao-resolvido' ? 'ruim' : 'neutro';
  }

  protected rotulo(a: NoHistorico): string {
    return [
      a.nome,
      a.recado && 'recado',
      a.teste && 'teste da equipe',
      a.resolveu === 'nao' && 'o líder diz que não resolveu',
      `protocolo ${a.protocolo}`,
      a.assunto ?? 'sem assunto',
      quando(a.abertoEm),
      a.atendente ? `com ${a.atendente}` : 'ninguém assumiu',
      a.espera && `espera de ${a.espera}`,
      a.resposta && `primeira resposta em ${a.resposta}`,
      this.comoEsta(a).toLowerCase(),
      a.nota === null ? 'sem nota' : `nota ${a.nota}`,
    ]
      .filter(Boolean)
      .join(', ');
  }
}

/** "Abertos de 01/12/2026 a 24/12/2026", "Encerrados desde 01/12/2026", "Abertos até 24/12/2026". */
function noPeriodo(de: string | undefined, ate: string | undefined, encerrados: boolean): string {
  const quais = encerrados ? 'Encerrados' : 'Abertos';
  if (de && ate) {
    return de === ate
      ? `${quais} em ${diaCurto(de)}`
      : `${quais} de ${diaCurto(de)} a ${diaCurto(ate)}`;
  }
  return de ? `${quais} desde ${diaCurto(de)}` : `${quais} até ${diaCurto(ate!)}`;
}
