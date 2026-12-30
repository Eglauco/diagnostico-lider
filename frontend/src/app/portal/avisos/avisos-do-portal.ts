import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContaPortal } from '../conta/conta-portal';

const API = '/api/portal/avisos';

/** De quanto em quanto tempo o número do sino é conferido, com a aba à vista. */
const INTERVALO = 120_000;

/** Voltar para a aba confere o sino, no máximo uma vez a cada 15 s. */
const INTERVALO_MINIMO = 15_000;

/** Quanto tempo a mensagem de uma ação (e o "Desfazer") fica na tela; parada enquanto o foco está nela. */
const TEMPO_DA_MENSAGEM = 8_000;

/** O canal entre as abas abertas do portal: ler numa aba atualiza o número nas outras. */
const CANAL = 'portal-lider-avisos';

export type TipoDeAviso =
  | 'CERTIFICADO'
  | 'INDICACAO'
  | 'ESTREIA'
  | 'REVISAO'
  | 'CHECK_IN'
  | 'MEDIR'
  | 'SEMANA'
  | 'NOVIDADE'
  | 'NOVO_MODULO'
  | 'EM_BREVE'
  | 'LOJA'
  | 'COMUNIDADE'
  | 'MENTOR'
  | 'COMBINADO'
  | 'PLANO';

/** O que a pessoa liga e desliga no sino (as essenciais aparecem sempre). */
export type Categoria = 'ESSENCIAIS' | 'REVISOES' | 'RITMO' | 'NOVIDADES' | 'COMUNIDADE';

export interface Aviso {
  id: number;
  tipo: TipoDeAviso;
  categoria: Categoria;
  /** Da pessoa (certificado, indicação, revisão…); os outros são as novidades do portal. */
  paraVoce: boolean;
  titulo: string;
  texto: string;
  /** Para onde o aviso leva (null: abre os detalhes do conteúdo). */
  link: string | null;
  conteudo: string | null;
  quando: string;
  lido: boolean;
  /** Chegou depois da última vez que a pessoa abriu o sino. */
  novo: boolean;
  /** Dá para pedir "Lembrar amanhã" ou "na segunda". */
  adiavel: boolean;
}

/**
 * novos: o número do sino (só os avisos para você que chegaram desde a última vez; as novidades do portal
 * entram na lista sem tocar o sino). naoLidos: o que o filtro "Não lidos" mostra.
 */
export interface Contagem {
  novos: number;
  naoLidos: number;
}

export interface Preferencias {
  resumoSemanal: boolean;
  sinoSem: Categoria[];
  /** "segunda-feira, 14 de dezembro, a partir das 7h" (null: resumo desligado). */
  proximoResumo: string | null;
}

export type Filtro = 'todos' | 'naoLidos';
export type Adiamento = 'AMANHA' | 'SEGUNDA';

interface Pagina {
  contagem: Contagem;
  avisos: Aviso[];
  mais: boolean;
}

type Mensagem = { tipo: 'contagem'; contagem: Contagem } | { tipo: 'mudou' };

const ZERO: Contagem = { novos: 0, naoLidos: 0 };

/**
 * O sino do Portal do Líder, lido do servidor: o número, a lista (com o filtro "Não lidos") e as ações de
 * cada aviso. O cabeçalho liga o serviço enquanto o portal está aberto: o número é conferido a cada 2
 * minutos com a aba à vista, ao voltar para a aba e quando outra aba muda algo. "Visto" e "lido" são
 * diferentes: ver a lista zera o número; o aviso só fica lido quando a pessoa toca nele. Nada é anunciado
 * ao leitor de tela quando um aviso chega (não interrompe): o nome do sino diz quantos há.
 */
@Service()
export class AvisosDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly documento = inject(DOCUMENT);

  readonly contagem = signal<Contagem>(ZERO);
  readonly filtro = signal<Filtro>('todos');
  /** A lista do sino (null: ainda não leu). */
  readonly itens = signal<Aviso[] | null>(null);
  readonly mais = signal(false);
  readonly carregando = signal(false);
  readonly erro = signal(false);
  /** O último removido, para o "Desfazer". */
  readonly removido = signal<Aviso | null>(null);
  /** O resultado da última ação, para a região de status do painel e da página. */
  readonly mensagem = signal('');

  private pagina = 0;
  /** Cada leitura da lista ganha um número: só a última vale. */
  private pedido = 0;
  /** Cada ação muda a versão: um número que saiu do servidor antes dela já está velho. */
  private versao = 0;
  private ligados = 0;
  /** Quantas listas estão à vista (o painel do sino e a página de avisos). */
  private abertas = 0;
  private conferidoEm = 0;
  /** Alterna um espaço no fim da mensagem: a mesma mensagem duas vezes seguidas também é anunciada. */
  private alternada = false;
  private relogio: ReturnType<typeof setInterval> | undefined;
  private relogioDaMensagem: ReturnType<typeof setTimeout> | undefined;
  private canal: BroadcastChannel | null = null;
  private posicaoDoRemovido = 0;
  private readonly aoVoltar = () => {
    if (this.documento.visibilityState === 'visible') this.conferir();
  };

  /** O cabeçalho liga ao abrir o portal; a função devolvida desliga (e esquece a lista: a conta pode trocar). */
  ligar(): () => void {
    if (this.ligados++ === 0) {
      this.conferir(true);
      this.relogio = setInterval(() => {
        if (this.documento.visibilityState === 'visible') this.conferir(true);
      }, INTERVALO);
      this.documento.addEventListener('visibilitychange', this.aoVoltar);
      this.documento.defaultView?.addEventListener('focus', this.aoVoltar);
      if (typeof BroadcastChannel !== 'undefined') {
        this.canal = new BroadcastChannel(CANAL);
        this.canal.onmessage = (e: MessageEvent<Mensagem>) => this.deOutraAba(e.data);
      }
    }
    return () => {
      if (--this.ligados > 0) return;
      clearInterval(this.relogio);
      clearTimeout(this.relogioDaMensagem);
      this.documento.removeEventListener('visibilitychange', this.aoVoltar);
      this.documento.defaultView?.removeEventListener('focus', this.aoVoltar);
      this.canal?.close();
      this.canal = null;
      this.pedido++;
      this.versao++;
      this.abertas = 0;
      this.contagem.set(ZERO);
      this.filtro.set('todos');
      this.itens.set(null);
      this.removido.set(null);
      this.mensagem.set('');
    };
  }

  /**
   * Uma lista ficou à vista (o painel do sino ou a página): lê a primeira página e, com ela na tela, o
   * número do sino zera. Enquanto estiver aberta, o que chegar entra na hora. A função devolvida fecha.
   */
  abrir(): () => void {
    this.abertas++;
    this.carregar();
    return () => {
      this.abertas = Math.max(0, this.abertas - 1);
    };
  }

  /** Confere o número do sino (forcar: mesmo que tenha conferido há pouco). */
  conferir(forcar = false): void {
    if (!this.conta.pessoa()) return;
    const agora = Date.now();
    if (!forcar && agora - this.conferidoEm < INTERVALO_MINIMO) return;
    this.conferidoEm = agora;
    const versao = this.versao;
    this.http.get<Contagem>(`${API}/contagem`).subscribe({
      next: (c) => {
        if (versao !== this.versao) return;
        const antes = this.contagem();
        this.contagem.set(c);
        if (this.abertas && (c.novos > antes.novos || c.naoLidos > antes.naoLidos)) this.carregar();
      },
      error: () => undefined,
    });
  }

  /** Lê a primeira página do sino (com o filtro escolhido). */
  carregar(filtro: Filtro = this.filtro()): void {
    this.filtro.set(filtro);
    this.pagina = 0;
    this.ler(false);
  }

  carregarMais(): void {
    if (this.carregando() || !this.mais()) return;
    this.pagina++;
    this.ler(true);
  }

  /** Tocou no aviso: fica lido. */
  abriu(aviso: Aviso): void {
    if (!aviso.lido) this.marcar(aviso, true, false);
  }

  marcar(aviso: Aviso, lido: boolean, avisar = true): void {
    this.trocar(aviso.id, { lido, novo: false });
    this.enviar(`${API}/${aviso.id}/lido`, { lido }, () =>
      this.trocar(aviso.id, { lido: aviso.lido, novo: aviso.novo }),
    );
    if (avisar) this.avisar(lido ? 'Marcado como lido.' : 'Marcado como não lido.');
  }

  todosLidos(): void {
    const itens = this.itens();
    const contagem = this.contagem();
    this.itens.update((lista) => lista?.map((a) => ({ ...a, lido: true, novo: false })) ?? null);
    this.contagem.set(ZERO);
    this.enviar(`${API}/lidos`, null, () => {
      this.itens.set(itens);
      this.contagem.set(contagem);
    });
    this.avisar('Todos os avisos marcados como lidos.');
  }

  /** Sai do sino e não volta; dá para desfazer enquanto a mensagem está na tela. */
  remover(aviso: Aviso): void {
    const lista = this.itens() ?? [];
    this.posicaoDoRemovido = Math.max(
      0,
      lista.findIndex((a) => a.id === aviso.id),
    );
    this.itens.set(lista.filter((a) => a.id !== aviso.id));
    this.enviar(`${API}/${aviso.id}/remover`, null, () => this.devolver(aviso));
    this.avisar('Aviso removido.', aviso);
  }

  /** Devolve o último removido ao lugar dele (e diz qual foi, para o foco voltar a ele). */
  desfazer(): Aviso | null {
    const aviso = this.removido();
    if (!aviso) return null;
    this.devolver(aviso);
    this.enviar(`${API}/${aviso.id}/restaurar`, null, () =>
      this.itens.update((l) => l?.filter((a) => a.id !== aviso.id) ?? null),
    );
    this.avisar('O aviso voltou para o sino.');
    return aviso;
  }

  /** Some agora e volta às 8h (de amanhã ou da próxima segunda) como novo. */
  adiar(aviso: Aviso, para: Adiamento): void {
    const lista = this.itens() ?? [];
    this.posicaoDoRemovido = Math.max(
      0,
      lista.findIndex((a) => a.id === aviso.id),
    );
    this.itens.set(lista.filter((a) => a.id !== aviso.id));
    this.enviar(`${API}/${aviso.id}/adiar`, { para }, () => this.devolver(aviso));
    this.avisar(
      para === 'AMANHA'
        ? 'Combinado: este aviso volta amanhã, às 8h.'
        : 'Combinado: este aviso volta na segunda, às 8h.',
    );
  }

  /** O foco (ou o mouse) está na mensagem: ela não some enquanto isso. */
  segurarMensagem(): void {
    clearTimeout(this.relogioDaMensagem);
  }

  soltarMensagem(): void {
    if (this.mensagem()) this.agendarFim();
  }

  preferencias(): Promise<Preferencias> {
    return firstValueFrom(this.http.get<Preferencias>(`${API}/preferencias`));
  }

  async salvar(resumoSemanal: boolean, sinoSem: Categoria[]): Promise<Preferencias> {
    const p = await firstValueFrom(
      this.http.put<Preferencias>(`${API}/preferencias`, { resumoSemanal, sinoSem }),
    );
    // O que aparece no sino mudou: o número, a lista e as outras abas acompanham.
    this.versao++;
    this.conferir(true);
    if (this.itens()) this.carregar();
    this.canal?.postMessage({ tipo: 'mudou' } satisfies Mensagem);
    return p;
  }

  /** O e-mail "Sua semana" de agora, como ele sairia (nada é enviado). */
  previa(): Promise<string> {
    return firstValueFrom(this.http.get(`${API}/resumo-semanal`, { responseType: 'text' }));
  }

  private ler(somar: boolean): void {
    const numero = ++this.pedido;
    const versao = this.versao;
    this.carregando.set(true);
    this.erro.set(false);
    const params = { pagina: this.pagina, naoLidos: this.filtro() === 'naoLidos' };
    this.http.get<Pagina>(API, { params }).subscribe({
      next: (p) => {
        if (numero !== this.pedido) return;
        this.itens.update((lista) =>
          somar && lista
            ? [...lista, ...p.avisos.filter((a) => !lista.some((b) => b.id === a.id))]
            : p.avisos,
        );
        this.mais.set(p.mais);
        if (versao === this.versao) this.contagem.set(p.contagem);
        this.carregando.set(false);
        // A lista está à vista: o que chegou foi visto (o "Novo" continua marcado até a próxima vez).
        if (this.abertas && (p.contagem.novos > 0 || p.avisos.some((a) => a.novo))) this.vistos();
      },
      error: () => {
        if (numero !== this.pedido) return;
        if (somar) this.pagina--;
        this.erro.set(true);
        this.carregando.set(false);
      },
    });
  }

  private vistos(): void {
    this.contagem.update((c) => ({ ...c, novos: 0 }));
    this.enviar(`${API}/vistos`, null);
  }

  /**
   * Manda uma ação; o servidor devolve o número novo, que vale se nenhuma outra ação saiu depois.
   * falhou: desfaz o que a tela já mostrou.
   */
  private enviar(url: string, corpo: unknown, falhou?: () => void): void {
    const versao = ++this.versao;
    this.http.post<Contagem>(url, corpo).subscribe({
      next: (c) => {
        if (versao !== this.versao) return;
        this.contagem.set(c);
        this.canal?.postMessage({ tipo: 'contagem', contagem: c } satisfies Mensagem);
      },
      error: () => {
        falhou?.();
        this.avisar('Não deu para salvar agora. Confira a conexão e tente de novo.');
        this.conferir(true);
      },
    });
  }

  private deOutraAba(m: Mensagem): void {
    if (m.tipo === 'contagem') this.contagem.set(m.contagem);
    else this.conferir(true);
    if (this.abertas) this.carregar();
  }

  private trocar(id: number, mudanca: Partial<Aviso>): void {
    this.itens.update(
      (lista) => lista?.map((a) => (a.id === id ? { ...a, ...mudanca } : a)) ?? null,
    );
  }

  private devolver(aviso: Aviso): void {
    this.itens.update((lista) => {
      if (!lista || lista.some((a) => a.id === aviso.id)) return lista;
      const nova = [...lista];
      nova.splice(Math.min(this.posicaoDoRemovido, nova.length), 0, aviso);
      return nova;
    });
  }

  private avisar(texto: string, removido: Aviso | null = null): void {
    this.removido.set(removido);
    this.alternada = !this.alternada;
    this.mensagem.set(this.alternada ? texto : `${texto} `);
    this.agendarFim();
  }

  private agendarFim(): void {
    clearTimeout(this.relogioDaMensagem);
    this.relogioDaMensagem = setTimeout(() => {
      this.mensagem.set('');
      this.removido.set(null);
    }, TEMPO_DA_MENSAGEM);
  }
}
