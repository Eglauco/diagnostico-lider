import { HttpClient } from '@angular/common/http';
import { computed, DOCUMENT, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type {
  EstadoDaAssinatura,
  EstadoDaCobranca,
  MotivoDoPlano,
  Periodo,
  SituacaoDaVenda,
} from '../../compartilhado/planos';
import { MARCA } from '../../compartilhado/nomes';
import { palavraDoSelo } from '../../compartilhado/planos';
import { Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { LinhaDoPortal } from '../linha-do-portal';

/** A tela dos planos inteira (GET /api/portal/planos). */
export interface PaginaDosPlanos {
  situacao: SituacaoDaVenda;
  gratuito: Plano;
  pago: Plano;
  /** Vazia: ainda não dá para assinar. */
  precos: Preco[];
  conteudos: { abertos: number; exclusivos: number };
  meu: MeuPlano;
  /** Pediu para saber quando der para assinar. */
  querSaber: boolean;
  /** Quem recebe o pagamento, para a pessoa saber para onde vai. */
  provedor: string | null;
  /** As lojas de aplicativos em que já dá para assinar, pelo app. */
  noApp: string[];
  /** O conteúdo que ela tentou abrir na última meia hora, aqui ou no app (nulo: nenhum, ou já abre tudo). */
  queria: string | null;
}

export interface Plano {
  codigo: string;
  nome: string;
  frase: string;
  beneficios: string[];
}

export interface Preco {
  id: number;
  periodo: Periodo;
  centavos: number;
  /** "R$ 49,90 por mês". */
  texto: string;
  /** Quanto o anual dá por mês (nulo no mensal). */
  porMes: string | null;
  /** A frase da caixa que a pessoa marca: volta igual no pedido. */
  autorizacao: string;
}

export interface MeuPlano {
  nome: string;
  completo: boolean;
  motivo: MotivoDoPlano;
  ate: string | null;
  podeAssinar: boolean;
  /** Ela já pagou, e o provedor segura o pagamento para conferir: não precisa pagar de novo. */
  emAnalise: boolean;
  assinatura: MinhaAssinatura | null;
}

export interface MinhaAssinatura {
  codigo: string;
  estado: EstadoDaAssinatura;
  periodo: Periodo;
  preco: string;
  /** "Visa, final 1234" (nulo: o provedor não disse). */
  pagamento: string | null;
  comecouEm: string | null;
  valeAte: string | null;
  /** Até quando os conteúdos ficam abertos numa assinatura em atraso ou cancelada. */
  abreAte: string | null;
  renova: boolean;
  /** O último instante para desistir com o dinheiro de volta (nulo: passou). */
  desisteAte: string | null;
  /** Quanto volta se ela desistir agora, "R$ 49,90" (nulo: passou). Soma o mês que ela já pagou e que ainda não começou. */
  devolucao: string | null;
  podeCancelar: boolean;
  podeVoltar: boolean;
  trocaPagamento: boolean;
  /** Trocar o cartão é pagar já a próxima cobrança com o novo. */
  trocaPagando: boolean;
  /** Enquanto ela não abriu, o dia em que dá para trocar: "amanhã", "20 de janeiro" (nulo: já dá). */
  trocaDesde: string | null;
  /** Muda quando o provedor passa a cobrar de outro jeito, mesmo que o cartão novo termine nos mesmos números. */
  marcaDoPagamento: string;
  cobrancas: Cobranca[];
  /** Assinou pelo app: quem cobra é a loja do celular (nulo: assinou no site). */
  loja: NaLoja | null;
}

export interface NaLoja {
  codigo: 'apple' | 'google';
  nome: string;
  /** "na App Store", "no Google Play". */
  onde: string;
  /** A página em que a pessoa troca a forma de pagamento, cancela e volta a renovar. */
  gerenciar: string;
  /** Onde ela pede o dinheiro de volta (nulo: por aqui mesmo, em até 7 dias). */
  pedirDeVolta: string | null;
}

export interface Cobranca {
  em: string;
  /** O dia em que ela venceria, quando foi paga antes dele (nulo: paga no dia). */
  venceria: string | null;
  valor: string;
  estado: EstadoDaCobranca;
  pagamento: string | null;
  recibo: string | null;
}

/** A volta da página do pagamento. */
export interface Volta {
  estado: EstadoDaAssinatura;
  /** Já tinha uma assinatura: o dinheiro desta volta. */
  emDobro: boolean;
  /** A análise do provedor recusou este pagamento: dá para tentar com outro cartão. */
  naoAprovado: boolean;
  /** O conteúdo que levou a pessoa a assinar. */
  conteudo: string | null;
  meu: MeuPlano;
}

/** O pedido foi feito. protocolo: o número que comprova. */
export interface Feito {
  protocolo: string;
  meu: MeuPlano;
}

/** O selo de um cartão. */
export interface Sinal {
  palavra: string;
  /** A palavra aparece no cartão (senão, só o cadeado). */
  escrita: boolean;
  /** O que o leitor de tela ouve. */
  falado: string;
  gratis: boolean;
}

/** O que dizer a quem quer assinar enquanto o site não vende: se o app já vende, o caminho é ele. */
export function semVendaNoSite(p: PaginaDosPlanos): { frase: string; botao: string } {
  const celulares = p.noApp.map((loja) => (loja === 'App Store' ? 'iPhone' : 'Android'));
  return celulares.length
    ? {
        frase: `Por enquanto, a assinatura é feita no app ${MARCA}, no ${celulares.join(' e no ')}. Entre com esta mesma conta: tudo o que o ${p.pago.nome} abre no app abre aqui também.`,
        botao: 'Avise-me quando der por aqui',
      }
    : {
        frase: `As assinaturas do ${p.pago.nome} ainda não começaram. A gente avisa você no dia.`,
        botao: 'Avise-me quando começarem',
      };
}

const API = '/api/portal/planos';
const GRATIS: Sinal = { palavra: 'Grátis', escrita: true, falado: 'Grátis', gratis: true };
const nada = () => undefined;
/** Numa troca de página, uma sai e a outra ainda não começou a acompanhar (ms). */
const FOLGA_AO_SAIR = 3_000;
/** O que foi lido há menos que isso ainda vale para quem volta para a aba (ms). */
const RECENTE = 5_000;
/** Nesta aba, o cartão de quem saiu para trocá-lo. */
const TROCA = 'pl-troca-do-cartao';
/** Nesta aba, a assinatura de quem saiu para pagá-la. */
const PAGAMENTO = 'pl-pagamento-aberto';

/**
 * O plano de quem está no portal: o que ele abre, o selo de cada cartão, a tela para onde vai todo "Desbloquear", e assinar, cancelar e
 * voltar atrás. Um conteúdo pago fecha inteiro. Quem tranca é o servidor (as aulas chegam sem o vídeo): aqui só se conta bem.
 *
 * O plano muda também por outro lado: a pessoa paga no celular, com o computador aberto. O servidor avisa pela linha do portal
 * (t: 'plano') e ele é lido de novo na hora.
 */
@Service()
export class PlanosDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly linha = inject(LinhaDoPortal);
  private readonly documento = inject(DOCUMENT);
  private pedidos = 0;
  /** O plano mais novo que o servidor contou, e de qual pedido ele veio. */
  private ultimo: { pedido: number; meu: MeuPlano } | null = null;
  private lidoEm = Date.now();
  private acompanham = 0;
  private parada: ReturnType<typeof setTimeout> | undefined;
  private deixarDeOuvir: (() => void) | null = null;

  /** O plano dela (nulo: ainda não há conteúdos só para assinantes, e nenhuma tela fala disso). */
  readonly plano = computed(() => this.conta.pessoa()?.plano ?? null);
  /** Está no gratuito: é ela quem vê os cadeados e os convites. */
  readonly gratuito = computed(() => this.plano()?.completo === false);
  /** Tem um plano que é dela, e não o da equipe ou o dos mentores: é quem vê "Meu plano" no menu. */
  readonly temMeuPlano = computed(() => {
    const motivo = this.plano()?.motivo;
    return !!motivo && motivo !== 'EQUIPE' && motivo !== 'MENTOR';
  });
  /** A assinatura espera um pagamento que não passou. */
  readonly pagamentoPendente = computed(() => {
    const situacao = this.plano()?.situacao;
    return situacao === 'ATRASADA' || situacao === 'SUSPENSA';
  });
  /** A assinatura existe e parou no pagamento: o caminho é resolver, e não assinar de novo. */
  readonly pausada = computed(
    () => this.plano()?.situacao === 'SUSPENSA' && this.plano()?.completo === false,
  );
  /**
   * Para onde vai todo "Desbloquear", com ?conteudo= dizendo o que a pessoa tocou: a tela que mostra tudo o que o plano abre, e nunca um
   * conteúdo só. Com a assinatura parada no pagamento, é em Meu plano que se resolve.
   */
  readonly tela = computed(() =>
    this.pausada() ? '/portal-lider/meu-plano' : '/portal-lider/planos',
  );

  /** O que os botões grandes dizem: "Seja Premium" (com um nome comprido, "Assinar"). */
  readonly convite = computed(() => {
    const pago = this.plano()?.pago ?? '';
    return palavraDoSelo(pago) === pago ? `Seja ${pago}` : 'Assinar';
  });

  /** A tela dos planos, lida quando alguém precisa dela. */
  readonly pagina = signal<PaginaDosPlanos | null>(null);
  readonly erro = signal(false);
  /** Quantas vezes o servidor disse que o plano mudou: quem espera por um pagamento confere na hora. */
  readonly avisos = signal(0);

  /** Mais da metade do catálogo é do plano pago: quem ganha a palavra é o gratuito, e o cadeado fica sozinho nos outros. */
  readonly quaseTudoFechado = computed(() => {
    const todos = this.catalogo.titulos();
    return todos.filter((t) => t.bloqueado).length * 2 > todos.length;
  });

  /** O selo de um título para esta pessoa (nulo: nenhum). Marca-se o que é raro: com muitos fechados, a palavra vai nos gratuitos. */
  sinalDe(t: Titulo): Sinal | null {
    const plano = this.plano();
    if (!plano || plano.completo) return null;
    if (t.bloqueado) {
      const palavra = palavraDoSelo(plano.pago);
      return {
        palavra,
        escrita: !this.quaseTudoFechado(),
        falado: palavra === 'Assinantes' ? 'para assinantes' : palavra,
        gratis: false,
      };
    }
    return !t.exclusivo && this.quaseTudoFechado() ? GRATIS : null;
  }

  /** Quis assistir a este e não podia: a equipe vê no painel o que dá mais vontade. */
  procurado(conteudo: string): void {
    this.http.post(`${API}/procurado`, { conteudo }).subscribe({ error: nada });
  }

  async ler(): Promise<void> {
    try {
      await this.buscar();
    } catch {
      this.erro.set(true);
    }
  }

  private async buscar(): Promise<void> {
    const pedido = ++this.pedidos;
    this.guardar(pedido, await firstValueFrom(this.http.get<PaginaDosPlanos>(API)));
  }

  /** Acompanha o plano enquanto o portal está aberto. A função devolvida diz que a página saiu. */
  acompanhar(): () => void {
    clearTimeout(this.parada);
    this.acompanham++;
    if (!this.deixarDeOuvir) this.comecarAOuvir();
    let saiu = false;
    return () => {
      if (saiu) return;
      saiu = true;
      if (--this.acompanham === 0)
        this.parada = setTimeout(() => this.pararDeOuvir(), FOLGA_AO_SAIR);
    };
  }

  private comecarAOuvir(): void {
    this.deixarDeOuvir = this.linha.ouvir({
      recebeu: (aviso) => {
        if (aviso.t !== 'plano') return;
        this.avisos.update((n) => n + 1);
        void this.buscar().catch(nada);
      },
      abriu: () => this.conferirPorTras(),
    });
    this.documento.addEventListener('visibilitychange', this.voltouParaAAba);
  }

  private pararDeOuvir(): void {
    this.deixarDeOuvir?.();
    this.deixarDeOuvir = null;
    this.documento.removeEventListener('visibilitychange', this.voltouParaAAba);
  }

  /** Quem pagou em outra janela e voltou para esta. */
  private readonly voltouParaAAba = () => {
    if (this.documento.visibilityState === 'visible') this.conferirPorTras();
  };

  /** O que aconteceu enquanto esta aba não ouvia. Sem resposta, fica o que já se sabia. */
  private conferirPorTras(): void {
    if (this.temMeuPlano() && Date.now() - this.lidoEm > RECENTE) void this.buscar().catch(nada);
  }

  /** Abre o pagamento: devolve o endereço da página do provedor. */
  async assinar(preco: Preco, conteudo: string | null): Promise<string> {
    const { endereco, codigo } = await firstValueFrom(
      this.http.post<{ endereco: string; codigo: string }>(`${API}/assinar`, {
        preco: preco.id,
        aceite: preco.autorizacao,
        conteudo,
      }),
    );
    this.naAba(PAGAMENTO, codigo);
    return endereco;
  }

  /**
   * Voltou sozinha, pelo botão do navegador, sem esperar a página do pagamento trazer de volta: ele passou? Devolve a assinatura, para a tela
   * mostrar o que se abriu (nulo: ainda não passou, ou não havia pagamento aberto nesta aba).
   */
  async pagouEVoltou(): Promise<string | null> {
    const codigo = this.daAba(PAGAMENTO);
    if (!codigo) return null;
    try {
      const volta = await this.conferir(codigo);
      return volta.estado === 'ATIVA' || volta.emDobro ? codigo : null;
    } catch {
      return null;
    }
  }

  /** Voltou da página do pagamento: já deu certo? Quando deu, o portal inteiro se atualiza. */
  async conferir(codigo: string): Promise<Volta> {
    const volta = await firstValueFrom(
      this.http.post<Volta>(`${API}/assinaturas/${encodeURIComponent(codigo)}/conferir`, null),
    );
    if (volta.estado !== 'PENDENTE') this.naAba(PAGAMENTO, null);
    await this.mudou(volta.meu);
    return volta;
  }

  async cancelar(motivo: string | null): Promise<Feito> {
    return this.feito('cancelar', { motivo });
  }

  async desistir(): Promise<Feito> {
    return this.feito('desistir', null);
  }

  async voltarARenovar(): Promise<void> {
    await this.mudou(
      await firstValueFrom(this.http.post<MeuPlano>(`${API}/assinatura/voltar`, null)),
    );
  }

  /** A página do provedor em que se troca o cartão ou se paga o que falta. */
  async trocarPagamento(): Promise<string> {
    const { endereco } = await firstValueFrom(
      this.http.post<{ endereco: string }>(`${API}/assinatura/pagamento`, null),
    );
    const a = this.pagina()?.meu.assinatura;
    this.naAba(
      TROCA,
      a?.estado === 'ATIVA' ? JSON.stringify([a.codigo, a.marcaDoPagamento]) : null,
    );
    return endereco;
  }

  /** A marca do cartão que esta pessoa tinha ao sair para trocá-lo (indefinido: não foi trocar). Conta uma vez só. */
  cartaoDeAntes(codigo: string): string | undefined {
    const antes = this.saiuParaTrocar(codigo);
    this.naAba(TROCA, null);
    return antes;
  }

  /** O mesmo, sem gastar: quem fechou a página do pagamento e voltou sozinha a Meu plano ainda espera o cartão novo. */
  saiuParaTrocar(codigo: string): string | undefined {
    const guardado = this.daAba(TROCA);
    const [de, antes] = guardado ? (JSON.parse(guardado) as [string, string]) : [];
    return de === codigo ? antes : undefined;
  }

  // Sem armazenamento (aba privada, bloqueado), a volta mostra o que o servidor já souber.
  private daAba(chave: string): string | null {
    try {
      return this.documento.defaultView?.sessionStorage.getItem(chave) ?? null;
    } catch {
      return null;
    }
  }

  private naAba(chave: string, valor: string | null): void {
    try {
      const aba = this.documento.defaultView?.sessionStorage;
      if (valor) aba?.setItem(chave, valor);
      else aba?.removeItem(chave);
    } catch {
      return;
    }
  }

  /** Avisar (ou não) quando as assinaturas começarem. */
  async querSaber(ligado: boolean, conteudo: string | null): Promise<void> {
    await firstValueFrom(this.http.put(`${API}/interesse`, { ligado, conteudo }));
    this.pagina.update((p) => p && { ...p, querSaber: ligado });
  }

  private async feito(acao: string, corpo: unknown): Promise<Feito> {
    const f = await firstValueFrom(this.http.post<Feito>(`${API}/assinatura/${acao}`, corpo));
    await this.mudou(f.meu);
    return f;
  }

  /** O plano dela mudou: a tela, os cadeados do catálogo e o que a sessão diz mudam juntos. */
  private async mudou(meu: MeuPlano): Promise<void> {
    this.ultimo = { pedido: ++this.pedidos, meu };
    this.lidoEm = Date.now();
    this.pagina.update((p) => p && { ...p, meu });
    if (this.igualASessao(meu)) return;
    await Promise.all([this.catalogo.ler(), this.conta.atualizar()]);
    // O catálogo já estava a caminho quando o plano se abriu, e ainda trouxe os cadeados.
    if (meu.completo && this.catalogo.titulos().some((t) => t.bloqueado)) await this.catalogo.ler();
  }

  /**
   * Quem lê a tela dos planos descobre se o plano mudou por outro lado (outro aparelho, um pagamento, a equipe). A leitura que demorou no
   * caminho não traz de volta o plano de antes: dela, só valem os preços e o resto da página.
   */
  private guardar(pedido: number, lida: PaginaDosPlanos): void {
    const passou = this.ultimo && this.ultimo.pedido > pedido ? this.ultimo.meu : null;
    this.pagina.set(passou ? { ...lida, meu: passou } : lida);
    this.erro.set(false);
    if (passou) return;
    this.ultimo = { pedido, meu: lida.meu };
    this.lidoEm = Date.now();
    if (!this.igualASessao(lida.meu)) void this.mudou(lida.meu);
  }

  private igualASessao(meu: MeuPlano): boolean {
    const s = this.plano();
    if (!s) return meu.motivo === 'GRATUITO' || meu.motivo === 'ASSINATURA';
    return (
      s.completo === meu.completo &&
      s.motivo === meu.motivo &&
      s.ate === meu.ate &&
      s.situacao === (meu.assinatura?.estado ?? null)
    );
  }
}
