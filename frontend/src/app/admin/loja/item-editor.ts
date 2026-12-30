import { Location } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength, SchemaPath, validate } from '@angular/forms/signals';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero, quando } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import { duracao } from '../../portal/loja/encontros';
import { FotosSecao } from './fotos-secao';
import { DadosDaPrevia, ItemPrevia } from './item-previa';
import { ItemSituacao } from './item-situacao';
import {
  CadastroDoItem,
  diaPorExtenso,
  DURACAO_DO_ENCONTRO,
  ENTREGA,
  ENTREGAS,
  EntregaDoItem,
  entregaPorExtenso,
  ESCOLHAS,
  EscolhaDoItem,
  hojeEmBrasilia,
  ICONES_DA_LOJA,
  iconeDoItem,
  inteiroDe,
  ItemNoPainel,
  ItensApi,
  LimiteDoItem,
  LIMITES,
  padraoDaEntrega,
  PeriodoDaEdicao,
  RECEBE_A_ESCREVER,
  RESUMO_A_ESCREVER,
  SITUACOES,
  SituacaoDoItem,
} from './itens-api';
import { LojaAbas } from './loja-abas';
import { OpcoesSecao } from './opcoes-secao';

/** O cadastro na tela: os números como texto (aceitam "1.500") e as escolhas vazias como "". */
interface FormularioDoItem {
  nome: string;
  resumo: string;
  preco: string;
  icone: string;
  entrega: EntregaDoItem;
  recebe: string[];
  quando: string;
  quem: string;
  limitePeriodo: '' | LimiteDoItem;
  limiteTexto: string;
  cancelamento: string;
  etapas: string[];
  cancelaAte: number;
  aprovacao: boolean;
  escolha: '' | EscolhaDoItem;
  duracao: string;
  edicaoLigada: boolean;
  edicaoTotal: string;
  edicaoPeriodo: PeriodoDaEdicao;
  abreEm: string;
  novoAte: string;
  linkDeEntrega: string;
}

type CampoDoItem = keyof FormularioDoItem;

/** A ordem dos campos na tela, para levar o foco ao primeiro com erro. */
const ORDEM_DOS_CAMPOS: CampoDoItem[] = [
  'nome',
  'resumo',
  'icone',
  'recebe',
  'preco',
  'limitePeriodo',
  'limiteTexto',
  'edicaoTotal',
  'edicaoPeriodo',
  'entrega',
  'quando',
  'quem',
  'etapas',
  'cancelaAte',
  'cancelamento',
  'linkDeEntrega',
  'escolha',
  'duracao',
  'novoAte',
  'abreEm',
];

const VAZIO: FormularioDoItem = {
  nome: '',
  resumo: '',
  preco: '',
  icone: '',
  entrega: 'agendado',
  recebe: [''],
  quando: '',
  quem: '',
  limitePeriodo: '',
  limiteTexto: '',
  cancelamento: '',
  etapas: ['', ''],
  cancelaAte: 0,
  aprovacao: false,
  escolha: '',
  duracao: '',
  edicaoLigada: false,
  edicaoTotal: '',
  edicaoPeriodo: 'trimestre',
  abreEm: '',
  novoAte: '',
  linkDeEntrega: '',
};

/** A aprovação da equipe vale sempre a partir deste preço (RegrasDaLoja.APROVACAO_A_PARTIR_DE). */
const APROVACAO_A_PARTIR_DE = 1200;
const MINIMO_DE_ETAPAS = 2;
const MAXIMO_DE_ETAPAS = 6;

function formularioDe(i: ItemNoPainel): FormularioDoItem {
  return {
    nome: i.nome,
    resumo: i.resumo,
    preco: String(i.preco),
    icone: i.icone,
    entrega: i.entrega,
    recebe: i.recebe.length ? [...i.recebe] : [''],
    quando: i.quando,
    quem: i.quem,
    limitePeriodo: i.limitePeriodo ?? '',
    limiteTexto: i.limiteTexto ?? '',
    cancelamento: i.cancelamento,
    etapas: [...i.etapas],
    cancelaAte: i.cancelaAte,
    aprovacao: i.aprovacao,
    escolha: i.escolha ?? '',
    duracao: i.duracao === null ? '' : String(i.duracao),
    edicaoLigada: i.edicaoTotal !== null,
    edicaoTotal: i.edicaoTotal === null ? '' : String(i.edicaoTotal),
    edicaoPeriodo: i.edicaoPeriodo ?? 'trimestre',
    abreEm: i.abreEm ?? '',
    novoAte: i.novoAte ?? '',
    linkDeEntrega: i.linkDeEntrega ?? '',
  };
}

function cadastroDe(f: FormularioDoItem): CadastroDoItem {
  return {
    nome: f.nome.trim(),
    resumo: f.resumo.trim(),
    preco: inteiroDe(f.preco) ?? 0,
    icone: f.icone,
    entrega: f.entrega,
    recebe: f.recebe.map((l) => l.trim()).filter(Boolean),
    quando: f.quando.trim(),
    quem: f.quem.trim(),
    limitePeriodo: f.limitePeriodo || null,
    limiteTexto: f.limitePeriodo ? f.limiteTexto.trim() || null : null,
    cancelamento: f.cancelamento.trim(),
    etapas: f.etapas.map((e) => e.trim()),
    cancelaAte: f.cancelaAte,
    aprovacao: f.aprovacao,
    escolha: f.escolha || null,
    duracao: f.escolha === 'turma' ? inteiroDe(f.duracao) : null,
    edicaoTotal: f.edicaoLigada ? inteiroDe(f.edicaoTotal) : null,
    edicaoPeriodo: f.edicaoLigada ? f.edicaoPeriodo : null,
    abreEm: f.abreEm || null,
    novoAte: f.novoAte || null,
    linkDeEntrega: f.linkDeEntrega.trim() || null,
  };
}

/** Obrigatório (sem contar os espaços) e com tamanho máximo, como no servidor. */
function texto(campo: SchemaPath<string>, mensagem: string, maximo: number): void {
  validate(campo, ({ value }) =>
    value().trim() ? null : { kind: 'obrigatorio', message: mensagem },
  );
  maxLength(campo, maximo, { message: `Use até ${maximo} letras.` });
}

/**
 * O editor de um item da Loja: o cadastro em blocos (o que é; preço e regras; entrega; escolha do líder;
 * datas), salvo de uma vez pela barra de baixo; à parte, a situação no catálogo (com confirmação), o
 * estoque, as fotos e as datas dos encontros, que salvam na hora; e a prévia do cartão como o líder vê.
 */
@Component({
  selector: 'app-item-editor',
  imports: [
    FormField,
    FotosSecao,
    Icone,
    ItemPrevia,
    ItemSituacao,
    LojaAbas,
    OpcoesSecao,
    RouterLink,
  ],
  styleUrls: ['../admin.css', '../conteudos/conteudos.css', './item-editor.css'],
  templateUrl: './item-editor.html',
  host: { '(window:beforeunload)': 'avisarAoSair($event)' },
})
export class ItemEditor {
  /** O :id da rota. */
  readonly id = input.required<string>();

  private readonly api = inject(ItensApi);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogoSituacao = viewChild<ElementRef<HTMLDialogElement>>('dialogoSituacao');

  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly diaPorExtenso = diaPorExtenso;
  protected readonly entregaPorExtenso = entregaPorExtenso;
  protected readonly entregas = ENTREGAS;
  protected readonly entrega = ENTREGA;
  protected readonly escolhas = ESCOLHAS;
  protected readonly limites = LIMITES;
  protected readonly icones = ICONES_DA_LOJA;
  protected readonly situacoes = SITUACOES;
  protected readonly maximoDeEtapas = MAXIMO_DE_ETAPAS;
  protected readonly minimoDeEtapas = MINIMO_DE_ETAPAS;
  protected readonly hoje = hojeEmBrasilia();
  /** Veio do "Novo item": um aviso do que falta. */
  protected readonly criado = signal(
    !!(inject(Location).getState() as { criado?: boolean } | null)?.criado,
  );

  private readonly carregado = resource({
    params: () => Number(this.id()),
    loader: ({ params }) => this.api.item(params),
  });
  /** O item como está no servidor (atualiza a cada parte salva). */
  protected readonly item = linkedSignal<ItemNoPainel | null>(() =>
    this.carregado.hasValue() ? this.carregado.value() : null,
  );
  protected readonly erroAoCarregar = computed(() =>
    this.carregado.error()
      ? (problemaDe(this.carregado.error()).detail ?? 'Não deu para abrir o item.')
      : null,
  );

  // ---------------------------------------------------------------- o cadastro (cópia de trabalho)

  /** O que está na tela. Quando outra parte salva (fotos, situação…), o que estava sendo editado fica. */
  protected readonly modelo = linkedSignal<ItemNoPainel | null, FormularioDoItem>({
    source: this.item,
    computation: (item, anterior) => {
      if (!item) return VAZIO;
      if (!anterior?.source) return formularioDe(item);
      const estavaSujo =
        JSON.stringify(anterior.value) !== JSON.stringify(formularioDe(anterior.source));
      return estavaSujo ? anterior.value : formularioDe(item);
    },
  });

  protected readonly formulario = form(this.modelo, (c) => {
    texto(c.nome, 'Dê um nome ao item.', 120);
    texto(c.resumo, 'Escreva o resumo (uma linha, para o cartão).', 240);
    validate(c.preco, ({ value }) => {
      const n = inteiroDe(value());
      return n === null
        ? { kind: 'obrigatorio', message: 'Diga quantos créditos o item custa.' }
        : n < 1 || n > 100_000
          ? { kind: 'faixa', message: 'O preço vai de 1 a 100.000 créditos.' }
          : null;
    });
    validate(c.icone, ({ value }) =>
      ICONES_DA_LOJA.some((i) => i.nome === value())
        ? null
        : { kind: 'icone', message: 'Escolha o ícone.' },
    );
    validate(c.recebe, ({ value }) =>
      value().some((l) => l.trim())
        ? null
        : { kind: 'obrigatorio', message: 'Diga o que a pessoa recebe (pelo menos uma frase).' },
    );
    texto(c.quando, 'Diga quando chega.', 240);
    texto(c.quem, 'Diga quem entrega.', 160);
    validate(c.limiteTexto, ({ value, valueOf }) =>
      valueOf(c.limitePeriodo) && !value().trim()
        ? {
            kind: 'obrigatorio',
            message: 'Escreva o limite como o líder lê (ex.: 1 por trimestre).',
          }
        : null,
    );
    maxLength(c.limiteTexto, 120, { message: 'Use até 120 letras.' });
    texto(c.cancelamento, 'Diga até quando dá para cancelar.', 240);
    validate(c.etapas, ({ value }) =>
      value().length < MINIMO_DE_ETAPAS || value().length > MAXIMO_DE_ETAPAS
        ? { kind: 'etapas', message: 'Use de 2 a 6 etapas, do pedido à entrega.' }
        : value().some((e) => !e.trim())
          ? { kind: 'etapa-vazia', message: 'Escreva o nome de cada etapa (ou remova a vazia).' }
          : null,
    );
    validate(c.duracao, ({ value, valueOf }) => {
      if (valueOf(c.escolha) !== 'turma') return null;
      const n = inteiroDe(value());
      return n === null || n < DURACAO_DO_ENCONTRO.menor || n > DURACAO_DO_ENCONTRO.maior
        ? { kind: 'faixa', message: 'Diga quanto dura o encontro, em minutos (de 15 a 480).' }
        : null;
    });
    validate(c.edicaoTotal, ({ value, valueOf }) => {
      if (!valueOf(c.edicaoLigada)) return null;
      const n = inteiroDe(value());
      return n === null || n < 1 || n > 100_000
        ? { kind: 'faixa', message: 'A tiragem vai de 1 a 100.000.' }
        : null;
    });
    validate(c.linkDeEntrega, ({ value }) => {
      const v = value().trim();
      return v && !v.startsWith('https://') && !v.startsWith('/portal-lider/')
        ? {
            kind: 'link',
            message: 'Use um link https:// ou um caminho do portal (/portal-lider/…).',
          }
        : null;
    });
    maxLength(c.linkDeEntrega, 500, { message: 'Use até 500 letras.' });
  });

  protected readonly sujo = computed(() => {
    const i = this.item();
    return !!i && JSON.stringify(this.modelo()) !== JSON.stringify(formularioDe(i));
  });
  protected readonly tentou = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erroAoSalvar = signal<string | null>(null);
  protected readonly salvoAs = signal<string | null>(null);
  /** Os erros do servidor, com o cadastro de quando vieram: cada um some quando o campo muda. */
  private readonly falha = signal<{
    campos: Record<string, string>;
    modelo: FormularioDoItem;
  } | null>(null);

  // ---------------------------------------------------------------- a situação
  protected readonly pedida = signal<SituacaoDoItem | null>(null);
  protected readonly mudandoSituacao = signal(false);
  protected readonly erroDaSituacao = signal<string | null>(null);
  protected readonly avisoDaSituacao = signal('');

  /** O que falta para publicar (a tela não deixa publicar com isso). */
  protected readonly pendencias = computed(() => {
    const m = this.modelo();
    const lista: string[] = [];
    if (!m.resumo.trim() || m.resumo.trim() === RESUMO_A_ESCREVER)
      lista.push('Escrever o resumo do cartão.');
    if (!m.recebe.some((l) => l.trim()) || m.recebe.some((l) => l.trim() === RECEBE_A_ESCREVER))
      lista.push('Dizer o que a pessoa recebe.');
    if (m.entrega === 'na-hora' && !m.linkDeEntrega.trim())
      lista.push('Colar o link de entrega: o item abre na hora.');
    return lista;
  });

  /** O que não impede publicar, mas o líder vai notar. */
  protected readonly atencoes = computed(() => {
    const i = this.item();
    if (!i) return [];
    const lista: string[] = [];
    if (
      i.escolha === 'turma' &&
      !i.opcoes.some((o) => o.ativa && !o.canceladaEm && Date.parse(o.inicio ?? '') > Date.now())
    )
      lista.push('Sem data marcada, o encontro aparece em “Próximos temas”, com o botão “Avise-me”.');
    if (i.fotos.length === 0) lista.push('Sem fotos, o item aparece só com o ícone. Envie 3, como os outros itens.');
    if (i.estoque === 0) lista.push('O estoque está zerado: o item aparece como “Esgotado”.');
    return lista;
  });

  // ---------------------------------------------------------------- o estoque
  protected readonly controlarEstoque = linkedSignal(() => (this.item()?.estoque ?? null) !== null);
  protected readonly estoqueTexto = linkedSignal(() => {
    const e = this.item()?.estoque;
    return e === null || e === undefined ? '' : String(e);
  });
  protected readonly erroDoEstoque = computed(() => {
    if (!this.controlarEstoque()) return null;
    const t = this.estoqueTexto();
    const n = inteiroDe(t);
    if (n === null) return 'Diga quantas unidades há (0 deixa o item esgotado).';
    return /[^\d.\s]/.test(t) || n > 100_000 ? 'O estoque vai de 0 a 100.000.' : null;
  });
  protected readonly estoqueMudou = computed(() => {
    const i = this.item();
    if (!i) return false;
    return this.controlarEstoque()
      ? inteiroDe(this.estoqueTexto()) !== i.estoque
      : i.estoque !== null;
  });
  protected readonly salvandoEstoque = signal(false);
  protected readonly erroDoEstoqueNoServidor = signal<string | null>(null);
  protected readonly tentouEstoque = signal(false);
  protected readonly avisoDoEstoque = signal('');

  // ---------------------------------------------------------------- derivados para a tela

  protected readonly aprovacaoSempre = computed(() => {
    const m = this.modelo();
    if (m.entrega === 'fisico') return 'Itens pelo correio sempre passam pela equipe.';
    if ((inteiroDe(m.preco) ?? 0) >= APROVACAO_A_PARTIR_DE)
      return `Itens a partir de ${numero(APROVACAO_A_PARTIR_DE)} créditos sempre passam pela equipe.`;
    return null;
  });
  /** As opções de "até quando cancela": nenhuma, ou até cada etapa antes da última (a entrega). */
  protected readonly opcoesDeCancelamento = computed(() => {
    const { etapas, escolha } = this.modelo();
    const nunca = { valor: -1, rotulo: 'Não dá para cancelar' };
    if (escolha === 'turma') return [nunca, { valor: 0, rotulo: 'Até 2 dias antes do encontro' }];
    return [
      nunca,
      ...etapas
        .slice(0, -1)
        .map((e, i) => ({
          valor: i,
          rotulo:
            i === 0
              ? `Enquanto estiver em “${e.trim() || 'etapa 1'}”`
              : `Até “${e.trim() || 'etapa ' + (i + 1)}”`,
        })),
    ];
  });
  /** A entrega mudou e os textos ainda são da anterior: oferece os de partida da nova. */
  protected readonly entregaTrocada = computed(() => {
    const i = this.item();
    return !!i && this.modelo().entrega !== i.entrega;
  });
  /** "1 hora", "1 h 30 min": quanto dura o encontro, como o líder lê (nulo: fora da faixa). */
  protected readonly duracaoPorExtenso = computed(() => {
    const n = inteiroDe(this.modelo().duracao);
    return n && n >= DURACAO_DO_ENCONTRO.menor && n <= DURACAO_DO_ENCONTRO.maior ? duracao(n) : null;
  });
  /** As datas só aparecem (e só se cadastram) com a escolha "turma" já salva. */
  protected readonly turmasSalvas = computed(() => this.item()?.escolha === 'turma');

  protected readonly previa = computed<DadosDaPrevia | null>(() => {
    const i = this.item();
    if (!i) return null;
    const m = this.modelo();
    const total = m.edicaoLigada ? inteiroDe(m.edicaoTotal) : null;
    return {
      nome: m.nome.trim(),
      resumo: m.resumo.trim() === RESUMO_A_ESCREVER ? '' : m.resumo.trim(),
      icone: iconeDoItem(m.icone),
      preco: inteiroDe(m.preco),
      fotos: i.fotos.slice(0, 1),
      novo: !!m.novoAte && m.novoAte >= this.hoje,
      situacao: i.situacao,
      esgotado: i.estoque === 0,
      abreEm: m.abreEm || null,
      edicao: total ? { total, restam: total, periodo: m.edicaoPeriodo } : null,
    };
  });

  constructor() {
    const titulo = inject(Title);
    effect(() => {
      const i = this.item();
      if (i) titulo.setTitle(`${i.nome} · Itens da Loja · Administrador`);
    });
  }

  // ---------------------------------------------------------------- erros

  /** O erro de um campo: o do servidor (até o campo mudar) ou o da conferência na tela (depois de sair do campo ou de tentar salvar). */
  protected erro(campo: CampoDoItem): string | null {
    const f = this.falha();
    if (
      f?.campos[campo] &&
      JSON.stringify(f.modelo[campo]) === JSON.stringify(this.modelo()[campo])
    )
      return f.campos[campo];
    const arvore = this.formulario[campo] as unknown as () => {
      touched: () => boolean;
      errors: () => readonly { message?: string }[];
    };
    const estado = arvore();
    if (!this.tentou() && !estado.touched()) return null;
    return estado.errors()[0]?.message ?? null;
  }

  private focarPrimeiroErro(): void {
    const campo = ORDEM_DOS_CAMPOS.find((c) => this.erro(c));
    if (!campo) return;
    afterNextRender(
      {
        write: () => this.host.nativeElement.querySelector<HTMLElement>(`#item-${campo}`)?.focus(),
      },
      { injector: this.injector },
    );
  }

  // ---------------------------------------------------------------- mudar o cadastro

  /** O que o líder escolhe no pedido. Um encontro ao vivo já vem com uma hora de duração. */
  protected escolherNoPedido(escolha: '' | EscolhaDoItem): void {
    const semDuracao = escolha === 'turma' && !this.modelo().duracao;
    this.alterar({
      escolha,
      // Num encontro, quem decide até quando dá para cancelar é a data, e não a etapa.
      ...(escolha === 'turma' ? { cancelaAte: Math.min(this.modelo().cancelaAte, 0) } : {}),
      ...(semDuracao ? { duracao: String(DURACAO_DO_ENCONTRO.padrao) } : {}),
    });
  }

  protected alterar(mudanca: Partial<FormularioDoItem>): void {
    this.modelo.update((m) => ({ ...m, ...mudanca }));
    this.salvoAs.set(null);
  }

  /** O limite muda: o texto acompanha, se ainda era o sugerido (ou estava vazio). */
  protected escolherLimite(valor: string): void {
    const m = this.modelo();
    const antes = LIMITES.find((l) => (l.valor ?? '') === m.limitePeriodo)?.texto ?? '';
    const agora = LIMITES.find((l) => (l.valor ?? '') === valor);
    const texto =
      !m.limiteTexto.trim() || m.limiteTexto.trim() === antes
        ? (agora?.texto ?? '')
        : m.limiteTexto;
    this.alterar({
      limitePeriodo: (agora?.valor ?? '') as FormularioDoItem['limitePeriodo'],
      limiteTexto: texto,
    });
  }

  protected usarPadraoDaEntrega(): void {
    const p = padraoDaEntrega(this.modelo().entrega);
    this.alterar({
      quando: p.quando,
      quem: p.quem,
      etapas: p.etapas,
      cancelaAte: p.cancelaAte,
      cancelamento: p.cancelamento,
    });
    this.avisoDaSituacao.set('Os textos da entrega foram trocados. Revise e salve.');
  }

  protected mudarLinha(campo: 'recebe' | 'etapas', i: number, valor: string): void {
    const lista = [...this.modelo()[campo]];
    lista[i] = valor;
    this.alterar({ [campo]: lista });
  }

  protected adicionarFrase(): void {
    const recebe = [...this.modelo().recebe, ''];
    this.alterar({ recebe });
    this.focarDepois(`#item-recebe-${recebe.length - 1}`);
  }

  protected removerFrase(i: number): void {
    const recebe = this.modelo().recebe.filter((_, j) => j !== i);
    this.alterar({ recebe: recebe.length ? recebe : [''] });
    this.avisoDaSituacao.set('Frase removida.');
    this.focarDepois(`#item-recebe-${Math.max(0, Math.min(i, recebe.length - 1))}`);
  }

  /** A etapa nova entra antes da última (a entrega). */
  protected adicionarEtapa(): void {
    const m = this.modelo();
    if (m.etapas.length >= MAXIMO_DE_ETAPAS) return;
    const etapas = [...m.etapas];
    const onde = Math.max(1, etapas.length - 1);
    etapas.splice(onde, 0, '');
    this.alterar({ etapas, cancelaAte: m.cancelaAte >= onde ? m.cancelaAte + 1 : m.cancelaAte });
    this.focarDepois(`#item-etapas-${onde}`);
  }

  protected removerEtapa(i: number): void {
    const m = this.modelo();
    if (m.etapas.length <= MINIMO_DE_ETAPAS) return;
    const etapas = m.etapas.filter((_, j) => j !== i);
    // A escolha de cancelamento acompanha: segue a mesma etapa e nunca passa da penúltima.
    const cancelaAte = Math.min(
      m.cancelaAte > i ? m.cancelaAte - 1 : m.cancelaAte,
      etapas.length - 2,
    );
    this.alterar({ etapas, cancelaAte });
    this.avisoDaSituacao.set('Etapa removida.');
    this.focarDepois(`#item-etapas-${Math.min(i, etapas.length - 1)}`);
  }

  private focarDepois(seletor: string): void {
    afterNextRender(
      { write: () => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus() },
      { injector: this.injector },
    );
  }

  protected descartar(): void {
    const i = this.item();
    if (i) this.modelo.set(formularioDe(i));
    this.formulario().reset();
    this.tentou.set(false);
    this.falha.set(null);
    this.erroAoSalvar.set(null);
  }

  /** Salva o cadastro inteiro. Devolve se deu certo (a situação salva antes de mudar). */
  protected async salvar(): Promise<boolean> {
    const i = this.item();
    if (!i || this.salvando()) return false;
    this.tentou.set(true);
    this.erroAoSalvar.set(null);
    if (this.formulario().invalid()) {
      this.erroAoSalvar.set('Revise os campos destacados.');
      this.focarPrimeiroErro();
      return false;
    }
    const enviado = this.modelo();
    this.salvando.set(true);
    this.falha.set(null);
    try {
      const novo = await this.api.salvar(i.id, cadastroDe(enviado));
      // O que foi digitado enquanto salvava continua na tela (por salvar).
      const mexeu = JSON.stringify(this.modelo()) !== JSON.stringify(enviado);
      this.item.set(novo);
      if (!mexeu) {
        this.modelo.set(formularioDe(novo));
        this.formulario().reset();
      }
      this.tentou.set(false);
      this.criado.set(false);
      this.salvoAs.set(
        new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      );
      return true;
    } catch (e) {
      const p = problemaDe(e);
      if (p.campos) this.falha.set({ campos: p.campos, modelo: enviado });
      this.erroAoSalvar.set(
        p.campos
          ? 'Revise os campos destacados.'
          : (p.detail ?? 'Não deu para salvar. Tente de novo.'),
      );
      this.focarPrimeiroErro();
      return false;
    } finally {
      this.salvando.set(false);
    }
  }

  // ---------------------------------------------------------------- a situação

  protected pedirSituacao(s: SituacaoDoItem): void {
    this.pedida.set(s);
    this.erroDaSituacao.set(null);
    this.dialogoSituacao()?.nativeElement.showModal();
  }

  /** O texto do botão que confirma: o verbo da mudança pedida ("salvar e publicar", com o cadastro por salvar). */
  protected rotuloDaConfirmacao(comSalvar: boolean): string {
    const atual = this.item()?.situacao;
    const rotulo = ((): string => {
      switch (this.pedida()) {
        case 'publicado':
          return 'Publicar';
        case 'em-breve':
          return 'Anunciar';
        case 'rascunho':
          return atual === 'arquivado' ? 'Desarquivar' : 'Tirar da Loja';
        case 'arquivado':
          return 'Arquivar';
        default:
          return 'Confirmar';
      }
    })();
    return comSalvar ? rotulo.charAt(0).toLowerCase() + rotulo.slice(1) : rotulo;
  }

  protected async confirmarSituacao(): Promise<void> {
    const s = this.pedida();
    const i = this.item();
    if (!s || !i || this.mudandoSituacao()) return;
    this.mudandoSituacao.set(true);
    this.erroDaSituacao.set(null);
    try {
      if (this.sujo() && !(await this.salvar())) {
        this.dialogoSituacao()?.nativeElement.close();
        return;
      }
      const novo = await this.api.mudarSituacao(i.id, s);
      this.item.set(novo);
      this.dialogoSituacao()?.nativeElement.close();
      this.avisoDaSituacao.set(`Situação: ${SITUACOES[novo.situacao].rotulo}.`);
      // O botão que abriu a confirmação pode ter sumido: o foco vai para o bloco da situação.
      this.focarDepois('#titulo-situacao');
    } catch (e) {
      const p = problemaDe(e);
      if (p.campos?.['linkDeEntrega']) {
        // Publicar sem o link de entrega: a mensagem vai para o campo.
        this.falha.set({ campos: p.campos, modelo: this.modelo() });
        this.dialogoSituacao()?.nativeElement.close();
        this.focarDepois('#item-linkDeEntrega');
      } else {
        this.erroDaSituacao.set(p.detail ?? 'Não deu para mudar a situação. Tente de novo.');
      }
    } finally {
      this.mudandoSituacao.set(false);
    }
  }

  // ---------------------------------------------------------------- o estoque

  protected mudarControleDoEstoque(controlar: boolean): void {
    this.controlarEstoque.set(controlar);
    this.erroDoEstoqueNoServidor.set(null);
    if (controlar) this.focarDepois('#item-estoque');
  }

  protected async salvarEstoque(): Promise<void> {
    const i = this.item();
    if (!i || this.salvandoEstoque()) return;
    this.tentouEstoque.set(true);
    if (this.erroDoEstoque()) {
      this.focarDepois('#item-estoque');
      return;
    }
    const estoque = this.controlarEstoque() ? inteiroDe(this.estoqueTexto()) : null;
    this.salvandoEstoque.set(true);
    this.erroDoEstoqueNoServidor.set(null);
    try {
      const novo = await this.api.mudarEstoque(i.id, estoque);
      const voltou = i.estoque === 0 && (estoque === null || estoque > 0);
      this.item.set(novo);
      this.tentouEstoque.set(false);
      this.avisoDoEstoque.set(
        estoque === null
          ? 'Estoque sem controle.'
          : `Estoque salvo: ${numero(estoque)}.` +
              (voltou && novo.situacao === 'publicado' && i.avisos > 0
                ? ' Quem pediu “Avise-me” recebeu o aviso.'
                : ''),
      );
    } catch (e) {
      const p = problemaDe(e);
      this.erroDoEstoqueNoServidor.set(
        p.campos?.['estoque'] ?? p.detail ?? 'Não deu para salvar o estoque. Tente de novo.',
      );
    } finally {
      this.salvandoEstoque.set(false);
    }
  }

  // ---------------------------------------------------------------- as outras partes

  /** As fotos, as opções: já salvas, voltam com o item atualizado. */
  protected mudou(novo: ItemNoPainel): void {
    this.item.set(novo);
  }

  /** Fechar a aba com algo por salvar pergunta antes. */
  protected avisarAoSair(evento: BeforeUnloadEvent): void {
    if (this.sujo()) evento.preventDefault();
  }
}
