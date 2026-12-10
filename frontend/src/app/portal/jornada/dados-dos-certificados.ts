import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { ContaPortal } from '../conta/conta-portal';
import { PortalEstado } from '../portal-estado';
import { textoDaNota } from './contas-da-jornada';

/** Um certificado ganho. Sem código, ainda não foi aberto: ele nasce na primeira vez que a pessoa abre. */
export interface CertificadoDaPessoa {
  /** O endereço do conteúdo no portal. */
  conteudo: string;
  nome: string;
  categoria: string;
  codigo: string | null;
  /** Quando cumpriu tudo (concluiu e passou nas avaliações). */
  concluidoEm: string;
  /** A carga horária em minutos (0: o conteúdo não tinha a duração). */
  minutos: number;
  avaliado: boolean;
}

/** Um módulo em que falta a nota 7,0. */
export interface FaltaDoCertificado {
  modulo: number;
  nome: string;
  /** A melhor nota em décimos (75: 7,5). Nula: ainda não fez a avaliação. */
  melhorEmDecimos: number | null;
}

/** Um conteúdo concluído que ainda não deu o certificado. */
export interface CertificadoPendente {
  conteudo: string;
  nome: string;
  categoria: string;
  faltam: FaltaDoCertificado[];
}

/** O que GET /api/portal/certificados entrega. */
export interface CertificadosDaPessoa {
  /** O nome que sai nos certificados (a pessoa pode corrigir). */
  nome: string;
  /** Do mais recente para o mais antigo. */
  certificados: CertificadoDaPessoa[];
  pendentes: CertificadoPendente[];
}

/**
 * O que falta, numa frase: "Falta a avaliação do módulo 2.", "Falta a nota 7,0 no módulo 3 (a sua
 * melhor é 6,5)." ou "Falta a nota 7,0 nas avaliações dos módulos 2 e 3.".
 */
export function oQueFalta(p: CertificadoPendente): string {
  const [f, ...resto] = p.faltam;
  if (!f) return 'Falta concluir as aulas.';
  if (resto.length) {
    const numeros = p.faltam.map((x) => x.modulo);
    return `Falta a nota 7,0 nas avaliações dos módulos ${numeros.slice(0, -1).join(', ')} e ${numeros[numeros.length - 1]}.`;
  }
  if (f.melhorEmDecimos === null) return `Falta a avaliação do módulo ${f.modulo}.`;
  return `Falta a nota 7,0 no módulo ${f.modulo} (a sua melhor é ${textoDaNota(f.melhorEmDecimos / 10)}).`;
}

/** Quem vê os certificados: a pessoa, quem tiver o link de cada um e a empresa (só quais ganhou). */
export function quemVeOsCertificados(empresas: string[]): string {
  const empresa = empresas[0];
  return empresa
    ? `Você e quem tiver o link de cada certificado (ele não mostra o seu e-mail). ${empresa} vê quais conteúdos deram certificado.`
    : 'Você e quem tiver o link de cada certificado. O link não mostra o seu e-mail.';
}

/** A mensagem que o servidor mandou no erro (o "detail"), ou a de sempre. */
export function mensagemDoErro(erro: unknown, padrao: string): string {
  if (erro instanceof HttpErrorResponse && erro.status !== 0 && erro.status < 500) {
    const detalhe = (erro.error as { detail?: unknown } | null)?.detail;
    if (typeof detalhe === 'string' && detalhe) return detalhe;
  }
  return padrao;
}

/** Lê de novo quando a pessoa volta depois deste tempo (concluiu ou fez uma avaliação no meio). */
const VALIDADE = 15_000;

/**
 * Os certificados de quem está conectado: os ganhos, os que faltam pouco e o nome que sai neles. Antes
 * de ler, manda o que o portal ainda não salvou: quem acabou de concluir já vê o certificado.
 */
@Service()
export class DadosDosCertificados {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly estado = inject(PortalEstado);
  private readonly roteador = inject(Router);
  private readonly lido = signal<{ email: string; dados: CertificadosDaPessoa } | null>(null);
  private lidoEm = 0;
  private pedido = 0;

  readonly erro = signal(false);
  readonly carregando = signal(false);
  /** O conteúdo que está abrindo agora (o botão espera, para não emitir duas vezes). */
  readonly abrindo = signal<string | null>(null);
  /** O que deu errado na última vez que tentou abrir um certificado (as páginas mostram). */
  readonly erroAoAbrir = signal<string | null>(null);
  /** Os certificados de quem está no aparelho agora (null: ainda não leu). */
  readonly dados = computed(() => {
    const l = this.lido();
    return l && l.email === this.conta.pessoa()?.email ? l.dados : null;
  });

  /** Lê de novo (forçar: mesmo que tenha lido há pouco, como no fim de um conteúdo). */
  async atualizar(forcar = false): Promise<void> {
    const email = this.conta.pessoa()?.email;
    if (!email) return;
    if (!forcar && this.lido()?.email === email && Date.now() - this.lidoEm < VALIDADE) return;
    const numero = ++this.pedido;
    this.carregando.set(true);
    this.erro.set(false);
    try {
      await this.estado.salvarAgora();
      const dados = await firstValueFrom(this.http.get<CertificadosDaPessoa>('/api/portal/certificados'));
      if (numero !== this.pedido || this.conta.pessoa()?.email !== email) return;
      this.lido.set({ email, dados });
      this.lidoEm = Date.now();
    } catch {
      if (numero === this.pedido) this.erro.set(true);
    } finally {
      if (numero === this.pedido) this.carregando.set(false);
    }
  }

  /** O certificado ganho do conteúdo (null: não ganhou, ou ainda não leu). */
  doConteudo(conteudo: string): CertificadoDaPessoa | null {
    return this.dados()?.certificados.find((c) => c.conteudo === conteudo) ?? null;
  }

  /** O que falta para o certificado do conteúdo (null: não falta nada, ou não concluiu). */
  pendenteDe(conteudo: string): CertificadoPendente | null {
    return this.dados()?.pendentes.find((p) => p.conteudo === conteudo) ?? null;
  }

  /**
   * Abre o certificado: na primeira vez ele nasce (o servidor confere tudo e dá o código), depois é o
   * mesmo. Devolve a mensagem do que deu errado (null: abriu).
   */
  async abrir(conteudo: string): Promise<string | null> {
    if (this.abrindo()) return null;
    this.erroAoAbrir.set(null);
    let codigo = this.doConteudo(conteudo)?.codigo ?? null;
    if (!codigo) {
      this.abrindo.set(conteudo);
      try {
        await this.estado.salvarAgora();
        const emitido = await firstValueFrom(
          this.http.post<{ codigo: string }>(`/api/portal/certificados/${encodeURIComponent(conteudo)}`, null),
        );
        codigo = emitido.codigo;
        this.guardarCodigo(conteudo, codigo);
      } catch (e) {
        this.abrindo.set(null);
        const mensagem = mensagemDoErro(e, 'Não deu para abrir o certificado agora. Confira a conexão e tente de novo.');
        this.erroAoAbrir.set(mensagem);
        return mensagem;
      }
    }
    await this.roteador.navigate(['/certificado', codigo]);
    this.abrindo.set(null);
    return null;
  }

  /** Corrige o nome em todos os certificados da pessoa. Devolve a mensagem do erro (null: corrigiu). */
  async corrigirNome(nome: string): Promise<string | null> {
    try {
      await firstValueFrom(this.http.put('/api/portal/certificados/nome', { nome }));
    } catch (e) {
      return mensagemDoErro(e, 'Não deu para salvar o nome agora. Confira a conexão e tente de novo.');
    }
    const l = this.lido();
    if (l) this.lido.set({ ...l, dados: { ...l.dados, nome: nome.trim().replace(/\s+/g, ' ') } });
    return null;
  }

  private guardarCodigo(conteudo: string, codigo: string): void {
    const l = this.lido();
    if (!l) return;
    const certificados = l.dados.certificados.map((c) => (c.conteudo === conteudo ? { ...c, codigo } : c));
    this.lido.set({ ...l, dados: { ...l.dados, certificados } });
  }
}
