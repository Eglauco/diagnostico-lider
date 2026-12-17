import { NgOptimizedImage } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, DOCUMENT, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { armazenamento, telaQueCombina, vibrar } from '../../compartilhado/util';
import { Icone } from '../icone';
import { ImagemDoCatalogo, registrarImagens } from '../imagens';
import { ContaPortal, ConviteDoPortal } from './conta-portal';
import { FluxoDeAcesso, ModoDeAcesso, SENHA_MINIMA } from './fluxo-de-acesso';
import { destinoSeguro } from './guardas';

export const ULTIMO_EMAIL = 'portal:email';

/** As capas dos conteúdos publicados (na S3), que o portal entrega antes do login: só as imagens. */
interface CapasDaEntrada {
  capas: string[];
  imagens: ImagemDoCatalogo[];
}

/**
 * O fundo: capas em fileiras, cada uma começando num ponto. Cada fileira tem 11 capas (cobrem até uma
 * tela de 3.400 px; com menos conteúdos, elas se repetem) e aparece duas vezes: anda metade da largura
 * e volta ao mesmo desenho, sem emenda. Sem conteúdo publicado, fica só o fundo escuro.
 */
function montarMural(capas: readonly string[]): { fotos: string[]; segundos: number }[] {
  if (!capas.length) return [];
  return Array.from({ length: 7 }, (_, f) => {
    const inicio = (f * 7) % capas.length;
    const roda = [...capas.slice(inicio), ...capas.slice(0, inicio)];
    const fileira = Array.from({ length: 11 }, (_, i) => roda[i % roda.length]);
    return { fotos: [...fileira, ...fileira], segundos: 120 + f * 17 };
  });
}

/**
 * A entrada do Portal do Líder, em três modos (o da rota): entrar com e-mail e senha; criar o acesso
 * (nome, e-mail e senha, e o código de 6 números que chega no e-mail); e trocar a senha (o código e
 * a senha nova). O acesso é liberado para o e-mail de quem concluiu o diagnóstico e dos gestores que
 * acompanham a avaliação; a equipe do painel entra com o e-mail e a senha do painel, sem criar nada.
 * Pelo convite do resultado (?diagnostico=), o nome e o e-mail já chegam preenchidos. O fluxo
 * (campos, código, erros) é o mesmo do Portal do Gestor.
 */
@Component({
  selector: 'app-acesso-pagina',
  imports: [NgOptimizedImage, RouterLink, Icone],
  templateUrl: './acesso-pagina.html',
  styleUrls: ['./acesso-pagina.css', './acesso-extras.css', './acesso-mural.css'],
})
export class AcessoPagina {
  private readonly conta = inject(ContaPortal);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);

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
    entrou: (email) => {
      armazenamento.gravar(ULTIMO_EMAIL, email);
      vibrar();
      void this.router.navigateByUrl(destinoSeguro(this.volta()), { replaceUrl: true });
    },
  });

  /** No celular, a faixa do alto pede só cinco fileiras; no computador, o mural da tela toda, sete. */
  private readonly telaLarga = telaQueCombina('(min-width: 740px)');
  private readonly capas = signal<string[]>([]);
  private readonly muralInteiro = computed(() => montarMural(this.capas()));
  protected readonly mural = computed(() => (this.telaLarga() ? this.muralInteiro() : this.muralInteiro().slice(0, 5)));
  protected readonly casas = [0, 1, 2, 3, 4, 5];
  protected readonly senhaMinima = SENHA_MINIMA;

  protected readonly convite = signal<ConviteDoPortal | null>(null);
  /** Recado de quem mandou para cá (a conta que já existia, a sessão que terminou). */
  protected readonly aviso = signal<string | null>(
    (this.router.currentNavigation()?.extras.state?.['aviso'] as string | undefined) ?? null,
  );
  /** O e-mail veio do convite do diagnóstico e não mudou: o código vai mesmo para ele. */
  protected readonly liberado = computed(() => {
    const c = this.convite();
    return !!c && c.email === this.f.email().trim().toLowerCase();
  });
  protected readonly primeiroNome = computed(() => this.convite()?.nome.trim().split(/\s+/)[0] ?? '');
  /** Os links entre os modos levam o e-mail digitado e o destino de depois. */
  protected readonly parametros = computed(() => ({ email: this.f.email().trim() || null, volta: this.volta() ?? null }));

  constructor() {
    inject(HttpClient)
      .get<CapasDaEntrada>('/api/public/portal/capas')
      .subscribe({
        next: ({ capas, imagens }) => {
          registrarImagens(imagens, this.documento);
          this.capas.set(capas);
        },
        error: () => this.capas.set([]),
      });
    // O fundo escuro vale para a página toda (inclusive além da rolagem), como no portal.
    const raiz = this.documento.documentElement;
    raiz.classList.add('portal-escuro');
    inject(DestroyRef).onDestroy(() => raiz.classList.remove('portal-escuro'));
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
          state: { aviso: 'Você já tem acesso ao portal com este e-mail. Entre com a sua senha.' },
        });
      }
    } catch {
      // Link velho ou incompleto: segue o cadastro normal, com o e-mail digitado.
    }
  }
}
