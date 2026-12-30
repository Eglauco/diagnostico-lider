import { Location } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SITE } from '../../compartilhado/enderecos';
import { numero } from '../../compartilhado/formatos';
import { NaTela } from '../../compartilhado/na-tela';
import { economiaDoAno, palavraDoSelo, reais } from '../../compartilhado/planos';
import { RESPONSAVEL } from '../../privacidade/responsavel';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { AssinarDialogo } from './assinar-dialogo';
import { CadeadoDeLuz } from './cadeado-de-luz';
import { DuvidasDosPlanos } from './duvidas-dos-planos';
import { espalhados } from './o-que-abre';
import { ParedeDeLuz } from './parede-de-luz';
import { ParedeDoCatalogo } from './parede-do-catalogo';
import { PlanosDoPortal, Preco, semVendaNoSite } from './planos-do-portal';
import { PorDentroDoPlano } from './por-dentro-do-plano';
import { VantagensDoPlano } from './vantagens-do-plano';

/**
 * A tela do plano pago: uma só, para onde vai todo "Desbloquear" do portal. Ela fala do plano inteiro, nunca de um conteúdo: na primeira
 * vista estão todas as vantagens, o preço e o botão. O conteúdo que a pessoa tocou (?conteudo=) entra numa frase, "inclusive X", para ela
 * saber que ele também abre. Embaixo, cada vantagem mostrada com o que é dela, o catálogo que se acende, os dois planos e as dúvidas.
 * Assinar abre a revisão (o que vai ser cobrado, quando, como cancelar) e só dela se vai para o pagamento. "Continuar no gratuito" tem o
 * mesmo tamanho: a porta de saída não se esconde.
 */
@Component({
  selector: 'app-planos-pagina',
  imports: [
    AssinarDialogo,
    CadeadoDeLuz,
    DuvidasDosPlanos,
    Icone,
    NaTela,
    ParedeDeLuz,
    ParedeDoCatalogo,
    PorDentroDoPlano,
    RouterLink,
    VantagensDoPlano,
  ],
  templateUrl: './planos-pagina.html',
  styleUrls: ['../mensagens/mensagens-base.css', './planos-pagina.css'],
})
export class PlanosPagina {
  /** O conteúdo que a pessoa queria assistir. */
  readonly conteudo = input<string>();

  protected readonly planos = inject(PlanosDoPortal);
  protected readonly conta = inject(ContaPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly router = inject(Router);
  private readonly local = inject(Location);

  protected readonly pagina = this.planos.pagina;
  protected readonly erro = this.planos.erro;
  protected readonly site = SITE;
  protected readonly responsavel = RESPONSAVEL;
  protected readonly numero = numero;
  protected readonly reais = reais;
  protected readonly palavraDoSelo = palavraDoSelo;
  protected readonly semVendaNoSite = semVendaNoSite;

  /** Dá para assinar agora. */
  protected readonly vendendo = computed(() => {
    const p = this.pagina();
    return p?.situacao === 'VENDENDO' && !!p.precos.length && p.meu.podeAssinar;
  });
  /** O conteúdo de onde ela veio, enquanto ele ainda não abre. */
  protected readonly titulo = computed(() => {
    const t = this.catalogo.titulo(this.conteudo() ?? null);
    return t?.bloqueado ? t : null;
  });
  protected readonly todos = computed(() => {
    const c = this.pagina()?.conteudos;
    return c ? c.abertos + c.exclusivos : 0;
  });
  protected readonly mural = computed(() => espalhados(this.catalogo.disponiveis()));

  /** O preço escolhido: começa no mensal. */
  protected readonly preco = linkedSignal<Preco[], Preco | null>({
    source: () => this.pagina()?.precos ?? [],
    computation: (precos, antes) =>
      precos.find((p) => p.id === antes?.value?.id) ??
      precos.find((p) => p.periodo === 'MENSAL') ??
      precos[0] ??
      null,
  });
  protected readonly economia = computed(() => {
    const de = (periodo: string) => this.pagina()?.precos.find((p) => p.periodo === periodo);
    return economiaDoAno(de('MENSAL')?.centavos, de('ANUAL')?.centavos);
  });

  /** A revisão antes de pagar. Quando já não se vende para ela (o pagamento passou), a janela se fecha sozinha. */
  protected readonly revisando = linkedSignal({ source: this.vendendo, computation: () => false });
  /** Perguntando se passou o pagamento que ela deixou aberto. */
  protected readonly conferindo = signal(false);
  protected readonly jaAssino = signal(false);
  protected readonly mandando = signal(false);
  protected readonly naoFoi = signal(false);

  /** O botão do cartão está à vista: o do pé da tela sai. */
  protected readonly botaoNaTela = signal(true);
  /** O que o botão do pé da tela faz (nulo: não há o que fazer aqui). */
  protected readonly naBarra = computed(() => {
    const p = this.pagina();
    if (p?.meu.emAnalise) return null;
    if (this.vendendo()) return 'assinar';
    const espera = p?.situacao !== 'DESLIGADO' && !p?.meu.completo && !p?.meu.assinatura;
    return p && espera && !p.querSaber ? 'avisar' : null;
  });

  /** A navegação que a trouxe até aqui (num link direto, ela já terminou quando esta tela nasce) e a página em que ela estava. */
  private readonly chegada =
    this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation();
  private readonly origem = this.chegada?.previousNavigation?.finalUrl ?? null;

  constructor() {
    void this.planos.ler();
    void this.conferirOPagamento();
    // A equipe vê no painel o que dá mais vontade de assistir.
    let contado: string | null = null;
    effect(() => {
      const id = this.titulo()?.id ?? null;
      if (!id || id === contado) return;
      contado = id;
      untracked(() => this.planos.procurado(id));
    });
  }

  /**
   * Volta para onde a pessoa estava (os detalhes do conteúdo, por exemplo), mesmo que ela tenha aberto outros conteúdos daqui; num link
   * direto, para o início.
   */
  protected ficar(): void {
    if (this.origem && this.router.lastSuccessfulNavigation()?.id === this.chegada?.id)
      this.local.back();
    else if (this.origem) void this.router.navigateByUrl(this.origem);
    else
      void this.router.navigate(['/portal-lider'], {
        queryParams: { t: this.titulo()?.id ?? null },
      });
  }

  /**
   * Voltou sem esperar a página do pagamento trazer de volta. Se ele passou, a tela é a mesma de quem ela traz: o que se abriu, e o botão para
   * o conteúdo que a pessoa queria.
   */
  protected async conferirOPagamento(): Promise<void> {
    this.conferindo.set(true);
    const assinatura = await this.planos.pagouEVoltou();
    if (assinatura)
      await this.router.navigate(['/portal-lider/meu-plano'], {
        queryParams: { assinatura },
        replaceUrl: true,
      });
    this.conferindo.set(false);
  }

  protected async alternarAviso(ligar: boolean): Promise<void> {
    this.mandando.set(true);
    this.naoFoi.set(false);
    try {
      await this.planos.querSaber(ligar, this.titulo()?.id ?? null);
    } catch {
      this.naoFoi.set(true);
    } finally {
      this.mandando.set(false);
    }
  }
}
