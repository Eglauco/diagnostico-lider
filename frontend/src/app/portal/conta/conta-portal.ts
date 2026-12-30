import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { computed, DOCUMENT, inject, Service, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, throwError, timeout } from 'rxjs';

import type { PlanoDaPessoa } from '../../compartilhado/planos';
import { VERSAO_DOS_TERMOS } from '../../compartilhado/termos';
import type { Faixa } from '../catalogo';

export type Papel = 'LIDER' | 'EQUIPE' | 'MENTOR';
export type Finalidade = 'CADASTRO' | 'SENHA';

/**
 * Quem está conectado ao portal. faixa e dimensaoFraca (o nome e o código, que liga aos temas) vêm do
 * diagnóstico individual mais recente (null para quem não fez, e para todos enquanto ele está desligado; o da empresa não entra no portal). indicados: os conteúdos indicados à pessoa (os
 * endereços, o mais recente primeiro). foto: o endereço da foto de perfil pequena (null sem foto; só a
 * própria pessoa consegue abrir). A equipe do painel entra direto: o portal é um só para todos os líderes. O mentor
 * entra com o e-mail e a senha que a equipe definiu e responde as perguntas das aulas dele (/portal-lider/mentor).
 */
export interface Pessoa {
  nome: string;
  email: string;
  inicial: string;
  papeis: Papel[];
  /** O cadastro público de quem é mentor (o id da página dele); nulo para os outros. */
  mentor: { id: string; nome: string } | null;
  faixa: Faixa | null;
  faixaTitulo: string | null;
  dimensaoFraca: string | null;
  dimensaoFracaCodigo: string | null;
  indicados: string[];
  foto: string | null;
  /** A marca desta conta, que vai em todo pedido do portal: o servidor recusa a página que ficou de outra (MarcaDaConta.java). */
  conta: string;
  /** Ainda não aceitou a versão atual dos Termos de uso (a equipe do painel não precisa). */
  aceitarTermos?: boolean;
  /** Uma conta de demonstração, com pessoas e conversas fictícias. */
  demonstracao?: boolean;
  /** O plano dela (ausente: os conteúdos para assinantes ainda não valem, e nenhuma tela fala de plano). */
  plano?: PlanoDaPessoa | null;
}

/** O convite do fim do diagnóstico individual, que os e-mails de antes ainda levam: o e-mail e o nome já preenchidos, e se a conta já existe. */
export interface ConviteDoPortal {
  email: string;
  nome: string;
  temConta: boolean;
}

interface Sessao {
  pessoa: Pessoa | null;
}

/** O que uma parte do portal faz quando a pessoa sai da conta. */
export interface AoSair {
  /** Com a sessão ainda valendo: manda o que falta. Nada se apaga aqui: se o servidor não responder, ela continua na conta. */
  antes?: () => Promise<unknown>;
  /** Saiu: nada fica nesta aba (o computador pode ser de outros). */
  saiu?: () => void;
}

const API = '/api/portal';
const ENTRAR = '/portal-lider/entrar';
/** Quanto a saída espera o que ainda está indo para o servidor, numa internet ruim (ms). */
const ESPERA_AO_SAIR = 1_500;
/** Quanto o Sair espera o servidor antes de contar que não deu (ms). */
const DEMORA_AO_SAIR = 10_000;

/**
 * A conta do Portal do Líder: quem está conectado, entrar, criar a conta (com o código do e-mail),
 * trocar a senha e sair. O servidor guarda a sessão num cookie HttpOnly (30 dias desde o último uso);
 * perguntar quem está conectado também entrega o cookie do token CSRF, então as telas de entrada
 * chamam carregar() antes de mandar qualquer coisa. Quando a conta muda, a página recomeça: assim, nada do
 * que uma pessoa viu ou escreveu (em nenhuma parte do portal) fica na memória para a próxima.
 */
@Service()
export class ContaPortal {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly janela = inject(DOCUMENT).defaultView!;
  private pedido: Promise<Pessoa | null> | null = null;
  private readonly partes: AoSair[] = [];
  /** A última conta que esta página mostrou. */
  private daPagina: string | null = null;
  /** Quem entrou não é quem estava nesta página. */
  private entrouOutra = false;
  /** A pessoa está saindo: um pedido recusado no meio disso não é uma sessão que acabou. */
  saindo = false;
  /** Outra conta entrou neste navegador, e a página já vai recarregar com ela. */
  trocando = false;

  /** undefined: ainda não perguntou ao servidor; null: ninguém conectado neste aparelho. */
  readonly pessoa = signal<Pessoa | null | undefined>(undefined);
  readonly primeiroNome = computed(() => this.pessoa()?.nome.split(' ')[0] ?? '');
  /** Da equipe do painel (fica fora do ranking e da comunidade dos líderes). */
  readonly equipe = computed(() => this.pessoa()?.papeis.includes('EQUIPE') ?? false);
  readonly lider = computed(() => this.pessoa()?.papeis.includes('LIDER') ?? false);
  /** O mentor desta conta (nulo para quem não é). */
  readonly mentor = computed(() => this.pessoa()?.mentor ?? null);
  /** A conta nasceu agora, nesta página: o cadastro já disse que o nome aparece no ranking (aviso-do-uso.ts). */
  readonly criouAgora = signal(false);
  /** Falta aceitar os Termos: o portal mostra a tela do aceite no lugar das páginas (portal-layout.ts). */
  readonly faltaAceitar = computed(() => this.pessoa()?.aceitarTermos === true);
  /** Para onde a pessoa ia quando a tela do aceite apareceu, se era fora do layout: uma aula ou uma avaliação (guardas.ts). */
  depoisDoAceite: string | null = null;
  /** Uma conta de demonstração: as telas dizem isso (demonstracao.ts), e de resto ela é igual às outras. */
  readonly demonstracao = computed(() => this.pessoa()?.demonstracao === true);
  /**
   * O cadastro de mentor que aparece no lugar do perfil da pessoa, nas respostas e na comunidade. O da conta de demonstração não tem
   * página: nela, o que os outros veem é o perfil.
   */
  readonly cadastroDeMentor = computed(() => (this.demonstracao() ? null : this.mentor()));
  /** Só mentor: fica fora do ranking e da Loja (os créditos são dos líderes). */
  readonly soMentor = computed(() => !!this.mentor() && !this.lider() && !this.equipe());

  /** Quem está conectado. Pergunta ao servidor uma vez e depois usa o que já sabe (forcar: pergunta de novo). */
  carregar(forcar = false): Promise<Pessoa | null> {
    const atual = this.pessoa();
    if (!forcar && atual !== undefined) return Promise.resolve(atual);
    this.pedido ??= firstValueFrom(this.http.get<Sessao>(`${API}/sessao`))
      .then((s) => this.reconhecer(s.pessoa))
      .catch(() => {
        this.pessoa.set(null);
        return null;
      })
      .finally(() => (this.pedido = null));
    return this.pedido;
  }

  /** Lê de novo quem está conectado (o plano mudou). Sem resposta, fica como estava: ninguém é desconectado por isso. */
  async atualizar(): Promise<void> {
    const s = await firstValueFrom(this.http.get<Sessao>(`${API}/sessao`)).catch(() => null);
    if (s) this.reconhecer(s.pessoa);
  }

  async entrar(email: string, senha: string): Promise<Pessoa | null> {
    const s = await firstValueFrom(this.http.post<Sessao>(`${API}/entrar`, { email, senha }));
    return this.reconhecer(s.pessoa);
  }

  pedirCodigo(email: string, finalidade: Finalidade): Promise<unknown> {
    return firstValueFrom(this.http.post(`${API}/codigo`, { email, finalidade }));
  }

  /** Cria a conta. Quem chega aqui marcou a caixa dos Termos (fluxo-de-acesso.ts): a versão aceita vai junto. */
  async criar(dados: { email: string; codigo: string; senha: string; nome: string }): Promise<Pessoa | null> {
    const s = await firstValueFrom(this.http.post<Sessao>(`${API}/cadastro`, { ...dados, termos: VERSAO_DOS_TERMOS }));
    this.criouAgora.set(true);
    return this.reconhecer(s.pessoa);
  }

  /** Quem já tem conta aceita os Termos de uso. */
  async aceitarTermos(): Promise<Pessoa | null> {
    const s = await firstValueFrom(this.http.post<Sessao>(`${API}/termos`, { versao: VERSAO_DOS_TERMOS }));
    return this.reconhecer(s.pessoa);
  }

  async redefinirSenha(dados: { email: string; codigo: string; senha: string }): Promise<Pessoa | null> {
    const s = await firstValueFrom(this.http.post<Sessao>(`${API}/senha`, dados));
    return this.reconhecer(s.pessoa);
  }

  private reconhecer(pessoa: Pessoa | null): Pessoa | null {
    if (pessoa) {
      this.entrouOutra ||= this.daPagina !== null && this.daPagina !== pessoa.conta;
      this.daPagina = pessoa.conta;
    }
    this.pessoa.set(pessoa);
    return pessoa;
  }

  /**
   * Entrou: segue para dentro do portal, e só termina quando a tela de lá abriu (até lá, o botão de entrar continua ocupado: um
   * segundo toque mandaria de novo o código já usado). Se é outra conta, numa página nova; se a tela não veio, também.
   */
  async seguir(url: string): Promise<void> {
    if (this.entrouOutra) {
      this.janela.location.replace(paraOutraConta(url));
      return new Promise(() => {});
    }
    await this.router.navigateByUrl(url, { replaceUrl: true }).catch(() => this.janela.location.replace(url));
  }

  /** Cada parte do portal diz o que faz quando a pessoa sai. */
  aoSair(parte: AoSair): void {
    this.partes.push(parte);
  }

  /**
   * Encerra a sessão e abre Entrar numa página nova. Sem a resposta do servidor, a sessão continua valendo neste navegador: a
   * exceção sobe, e quem chamou conta que a conta segue aberta.
   */
  async sair(): Promise<void> {
    this.saindo = true;
    const demorou = new Promise((fim) => setTimeout(fim, ESPERA_AO_SAIR));
    await Promise.race([Promise.allSettled(this.partes.map((p) => p.antes?.())), demorou]);
    try {
      await firstValueFrom(this.http.post(`${API}/sair`, null).pipe(timeout(DEMORA_AO_SAIR)));
    } catch (e) {
      this.saindo = false;
      throw e;
    }
    for (const p of this.partes) p.saiu?.();
    // O voltar do navegador pode trazer esta página como ela estava: sem a conta, ela recarrega e cai em Entrar.
    this.janela.addEventListener('pageshow', (e) => e.persisted && this.janela.location.reload());
    this.janela.location.assign(ENTRAR);
  }

  convite(diagnostico: string): Promise<ConviteDoPortal> {
    return firstValueFrom(this.http.get<ConviteDoPortal>(`${API}/convite/${diagnostico}`));
  }
}

/** A conversa que estava aberta é da outra pessoa: o começo das Mensagens (ou do Suporte) serve para as duas. */
const paraOutraConta = (url: string) => url.replace(/^(\/portal-lider\/(mensagens|suporte))\/.*/, '$1');

const TELAS_DE_ENTRADA = /^\/portal-lider\/(entrar|criar-acesso|esqueci-a-senha)\b/;
/** O que a pessoa escreveu nestas partes fica guardado na aba: depois de entrar, continua de onde parou. */
const GUARDAM_NA_ABA = ['/estado', '/tentativas', '/mensagens', '/suporte'];
/** De que conta é esta página: vai em todo pedido do portal (MarcaDaConta.java). */
const MARCA_DA_CONTA = 'X-Conta';
const OUTRA_CONTA = 412;

/**
 * A sessão do portal caiu no meio do uso (saiu em outro aparelho, trocou a senha, venceu): quem
 * estava no portal volta para Entrar, e depois de entrar, para onde estava. E quem ficou com a página
 * aberta depois que outra conta entrou neste navegador, em outra aba, não lê nem escreve como ela: o
 * servidor confere a marca de cada pedido, e a página recarrega já com a conta nova.
 */
export const contaEncerradaInterceptor: HttpInterceptorFn = (pedido, proximo) => {
  const conta = inject(ContaPortal);
  const router = inject(Router);
  const janela = inject(DOCUMENT).defaultView!;
  const marca = pedido.url.startsWith(`${API}/`) ? untracked(conta.pessoa)?.conta : undefined;
  return proximo(marca ? pedido.clone({ setHeaders: { [MARCA_DA_CONTA]: marca } }) : pedido).pipe(
    catchError((erro: unknown) => {
      const situacao = erro instanceof HttpErrorResponse ? erro.status : 0;
      if (situacao === OUTRA_CONTA && marca && !conta.trocando) {
        conta.trocando = true;
        const url = paraOutraConta(router.url);
        if (url !== router.url) janela.history.replaceState(null, '', url);
        janela.location.reload();
      }
      const aqui = GUARDAM_NA_ABA.some((parte) => pedido.url.startsWith(API + parte));
      if (situacao === 401 && aqui && !conta.saindo && untracked(conta.pessoa) !== null) {
        conta.pessoa.set(null);
        const url = router.url;
        if (url.startsWith('/portal-lider') && !TELAS_DE_ENTRADA.test(url)) {
          void router.navigate([ENTRAR], {
            queryParams: { volta: url },
            state: { aviso: 'A sua sessão terminou. Entre de novo para continuar de onde parou.' },
          });
        }
      }
      return throwError(() => erro);
    }),
  );
};
