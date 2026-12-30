import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';

import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { armazenamento, vibrar } from '../../compartilhado/util';
import { Icone } from '../icone';
import type { PaginaDosPlanos } from '../planos/planos-do-portal';
import { CaixaDosTermos } from './caixa-dos-termos';
import { ContaPortal, ConviteDoPortal } from './conta-portal';
import { FluxoDeAcesso, ModoDeAcesso, SENHA_MINIMA } from './fluxo-de-acesso';
import { destinoSeguro } from './guardas';
import { MuralDaEntrada } from './mural-da-entrada';

export const ULTIMO_EMAIL = 'portal:email';
/** O começo do portal: quem entra pela página inicial chega com ele como destino. */
const COMECO = destinoSeguro(null);
/** Quanto a entrada espera para saber o que a pessoa queria assistir (ms). */
const ESPERA = 1_500;

/**
 * A entrada do Portal do Líder, em três modos (o da rota): entrar com e-mail e senha; criar a conta
 * (nome, e-mail e senha, e o código de 6 números que chega no e-mail); e trocar a senha (o código e
 * a senha nova). Qualquer pessoa cria a sua, como no app. Com o diagnóstico individual no ar (DIAGNOSTICO_INDIVIDUAL),
 * só o e-mail de quem o concluiu. A equipe do painel entra com o e-mail e a senha do painel, sem criar nada. Pelo
 * convite do resultado (?diagnostico=, que os e-mails de antes levam), o nome e o e-mail já chegam preenchidos.
 */
@Component({
  selector: 'app-acesso-pagina',
  imports: [CaixaDosTermos, MarcaDaLideranca, RouterLink, Icone, MuralDaEntrada],
  templateUrl: './acesso-pagina.html',
  styleUrls: ['./acesso-pagina.css', './acesso-extras.css'],
})
export class AcessoPagina {
  private readonly conta = inject(ContaPortal);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  /** Da rota (data.modo) e do endereço (?email=, ?nome=, ?diagnostico=, ?volta=). */
  readonly modo = input<ModoDeAcesso>('entrar');
  readonly emailDoLink = input<string | undefined>(undefined, { alias: 'email' });
  readonly nomeDoLink = input<string | undefined>(undefined, { alias: 'nome' });
  readonly diagnostico = input<string | undefined>();
  readonly volta = input<string | undefined>();

  private readonly campoCodigo = viewChild<ElementRef<HTMLInputElement>>('campoCodigo');

  protected readonly f = new FluxoDeAcesso({
    modo: this.modo,
    emailInicial: () => this.emailDoLink() ?? armazenamento.ler<string>(ULTIMO_EMAIL) ?? '',
    nomeInicial: () => this.nomeDoLink() ?? '',
    prefixo: 'pa',
    campoCodigo: () => this.campoCodigo()?.nativeElement,
    entrar: (email, senha) => this.conta.entrar(email, senha),
    entrou: async (email) => {
      armazenamento.gravar(ULTIMO_EMAIL, email);
      vibrar();
      const para = destinoSeguro(this.volta());
      await this.conta.seguir(para === COMECO ? ((await this.oQueQueria()) ?? para) : para);
    },
  });

  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly casas = [0, 1, 2, 3, 4, 5];
  protected readonly senhaMinima = SENHA_MINIMA;

  protected readonly convite = signal<ConviteDoPortal | null>(null);
  /** Recado de quem mandou para cá (a conta que já existia, a sessão que terminou). */
  protected readonly aviso = signal<string | null>(
    (this.router.currentNavigation()?.extras.state?.['aviso'] as string | undefined) ?? null,
  );
  /** Ao criar a conta, o código vai mesmo para o e-mail digitado: todos podem, ou ele veio do convite do diagnóstico e não mudou. */
  protected readonly liberado = computed(() => {
    if (this.modo() !== 'criar') return false;
    if (!DIAGNOSTICO_INDIVIDUAL) return true;
    const c = this.convite();
    return !!c && c.email === this.f.email().trim().toLowerCase();
  });
  protected readonly primeiroNome = computed(() => this.convite()?.nome.trim().split(/\s+/)[0] ?? '');
  /** Os links entre os modos levam o e-mail digitado e o destino de depois. */
  protected readonly parametros = computed(() => ({ email: this.f.email().trim() || null, volta: this.volta() ?? null }));

  constructor() {
    // Perguntar quem está conectado também entrega o cookie do token CSRF, que os envios precisam.
    void this.conta.carregar();

    effect(() => {
      const id = this.diagnostico();
      if (id && this.modo() === 'criar') untracked(() => void this.carregarConvite(id));
    });
    // Enviar apaga o recado de quem mandou para cá.
    effect(() => {
      if (this.f.enviando()) untracked(() => this.aviso.set(null));
    });
  }

  protected entrarComEsteEmail(): void {
    void this.router.navigate(['/portal-lider/entrar'], { queryParams: this.parametros() });
  }

  /**
   * Quem há pouco tentou abrir um conteúdo pago vai direto para a tela do plano, já com ele. É o caminho de quem estava no app do Android,
   * que não vende e só diz que a assinatura é feita aqui. Com a assinatura parada no pagamento, é em Meu plano que se resolve. Sem
   * resposta logo, o começo do portal.
   */
  private async oQueQueria(): Promise<string | null> {
    const plano = this.conta.pessoa()?.plano;
    if (plano?.completo !== false) return null;
    const planos = this.http.get<PaginaDosPlanos>('/api/portal/planos').pipe(
      timeout(ESPERA),
      catchError(() => of(null)),
    );
    const p = await firstValueFrom(planos);
    if (!p?.queria) return null;
    if (plano.situacao === 'SUSPENSA') return '/portal-lider/meu-plano';
    return p.situacao === 'VENDENDO' ? `/portal-lider/planos?conteudo=${encodeURIComponent(p.queria)}` : null;
  }

  private async carregarConvite(id: string): Promise<void> {
    try {
      const convite = await this.conta.convite(id);
      this.convite.set(convite);
      this.f.email.set(convite.email);
      if (!this.f.nome().trim()) this.f.nome.set(convite.nome);
      if (convite.temConta) {
        void this.router.navigate(['/portal-lider/entrar'], {
          queryParams: { email: convite.email, volta: this.volta() ?? null },
          replaceUrl: true,
          state: { aviso: 'Você já tem uma conta com este e-mail. Entre com a sua senha.' },
        });
      }
    } catch {
      // Link velho ou incompleto: segue o cadastro normal, com o e-mail digitado.
    }
  }
}
