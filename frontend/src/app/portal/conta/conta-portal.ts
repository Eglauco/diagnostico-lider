import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';

import type { Faixa } from '../catalogo';

export type Papel = 'LIDER' | 'EQUIPE';
export type Finalidade = 'CADASTRO' | 'SENHA';

/**
 * Quem está conectado ao portal. faixa e dimensaoFraca (o nome e o código, que liga aos temas) vêm do
 * diagnóstico individual mais recente (null para quem não fez; o da empresa não entra no portal). indicados: os conteúdos indicados à pessoa (os
 * endereços, o mais recente primeiro). foto: o endereço da foto de perfil pequena (null sem foto; só a
 * própria pessoa consegue abrir). A equipe do painel entra direto: o portal é um só para todos os líderes.
 */
export interface Pessoa {
  nome: string;
  email: string;
  inicial: string;
  papeis: Papel[];
  faixa: Faixa | null;
  faixaTitulo: string | null;
  dimensaoFraca: string | null;
  dimensaoFracaCodigo: string | null;
  indicados: string[];
  foto: string | null;
}

/** O convite do fim do diagnóstico: o e-mail e o nome já preenchidos, e se a conta já existe. */
export interface ConviteDoPortal {
  email: string;
  nome: string;
  temConta: boolean;
}

interface Sessao {
  pessoa: Pessoa | null;
}

const API = '/api/portal';

/**
 * A conta do Portal do Líder: quem está conectado, entrar, criar o acesso (com o código do e-mail),
 * trocar a senha e sair. O servidor guarda a sessão num cookie HttpOnly (30 dias desde o último uso);
 * perguntar quem está conectado também entrega o cookie do token CSRF, então as telas de entrada
 * chamam carregar() antes de mandar qualquer coisa.
 */
@Service()
export class ContaPortal {
  private readonly http = inject(HttpClient);
  private pedido: Promise<Pessoa | null> | null = null;

  /** undefined: ainda não perguntou ao servidor; null: ninguém conectado neste aparelho. */
  readonly pessoa = signal<Pessoa | null | undefined>(undefined);
  readonly primeiroNome = computed(() => this.pessoa()?.nome.split(' ')[0] ?? '');
  /** Da equipe do painel (fica fora do ranking e da comunidade dos líderes). */
  readonly equipe = computed(() => this.pessoa()?.papeis.includes('EQUIPE') ?? false);

  /** Quem está conectado. Pergunta ao servidor uma vez e depois usa o que já sabe (forcar: pergunta de novo). */
  carregar(forcar = false): Promise<Pessoa | null> {
    const atual = this.pessoa();
    if (!forcar && atual !== undefined) return Promise.resolve(atual);
    this.pedido ??= firstValueFrom(this.http.get<Sessao>(`${API}/sessao`))
      .then((s) => {
        this.pessoa.set(s.pessoa);
        return s.pessoa;
      })
      .catch(() => {
        this.pessoa.set(null);
        return null;
      })
      .finally(() => (this.pedido = null));
    return this.pedido;
  }

  async entrar(email: string, senha: string): Promise<Pessoa | null> {
    const s = await firstValueFrom(this.http.post<Sessao>(`${API}/entrar`, { email, senha }));
    this.pessoa.set(s.pessoa);
    return s.pessoa;
  }

  pedirCodigo(email: string, finalidade: Finalidade): Promise<unknown> {
    return firstValueFrom(this.http.post(`${API}/codigo`, { email, finalidade }));
  }

  async criar(dados: { email: string; codigo: string; senha: string; nome: string }): Promise<Pessoa | null> {
    const s = await firstValueFrom(this.http.post<Sessao>(`${API}/cadastro`, dados));
    this.pessoa.set(s.pessoa);
    return s.pessoa;
  }

  async redefinirSenha(dados: { email: string; codigo: string; senha: string }): Promise<Pessoa | null> {
    const s = await firstValueFrom(this.http.post<Sessao>(`${API}/senha`, dados));
    this.pessoa.set(s.pessoa);
    return s.pessoa;
  }

  async sair(): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/sair`, null)).catch(() => undefined);
    this.pessoa.set(null);
  }

  convite(diagnostico: string): Promise<ConviteDoPortal> {
    return firstValueFrom(this.http.get<ConviteDoPortal>(`${API}/convite/${diagnostico}`));
  }
}

const TELAS_DE_ENTRADA = /^\/portal-lider\/(entrar|criar-acesso|esqueci-a-senha)\b/;

/**
 * A sessão do portal caiu no meio do uso (saiu em outro aparelho, trocou a senha, venceu): quem
 * estava no portal volta para Entrar, e depois de entrar, para onde estava.
 */
export const contaEncerradaInterceptor: HttpInterceptorFn = (pedido, proximo) => {
  const conta = inject(ContaPortal);
  const router = inject(Router);
  return proximo(pedido).pipe(
    catchError((erro: unknown) => {
      // A avaliação terminada fica guardada na aba: depois de entrar, a página dela pede a nota de novo.
      if (erro instanceof HttpErrorResponse && erro.status === 401 && (pedido.url.startsWith(`${API}/estado`) || pedido.url.startsWith(`${API}/tentativas`))) {
        conta.pessoa.set(null);
        const url = router.url;
        if (url.startsWith('/portal-lider') && !TELAS_DE_ENTRADA.test(url)) {
          void router.navigate(['/portal-lider/entrar'], {
            queryParams: { volta: url },
            state: { aviso: 'A sua sessão terminou. Entre de novo para continuar de onde parou.' },
          });
        }
      }
      return throwError(() => erro);
    }),
  );
};
