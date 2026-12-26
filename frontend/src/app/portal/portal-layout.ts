import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

import { AvisoDoUso } from './aviso-do-uso/aviso-do-uso';
import { PortalCabecalho } from './cabecalho/portal-cabecalho';
import { CatalogoDoPortal } from './catalogo-do-portal';
import { AceiteDosTermos } from './conta/aceite-dos-termos';
import { ContaPortal } from './conta/conta-portal';
import { JanelaDetalhes } from './detalhes/janela-detalhes';
import { RecadoDasMensagens } from './mensagens/recado-das-mensagens';
import { PortalPrevia } from './previa/portal-previa';
import { PortalRodape } from './rodape/portal-rodape';
import { Sobreposicoes } from './sobreposicoes';
import { BarraDoSuporte } from './suporte/barra-do-suporte';
import { SuporteDoPortal } from './suporte/suporte-do-portal';
import { TelaDoPortal } from './tela';
import { UsoDoPortal } from './uso-do-portal';

/**
 * O Portal do Líder: o cabeçalho fixo, a página da vez, o rodapé e as camadas de cima (a prévia do
 * cartão e a janela de detalhes). Se os conteúdos não vieram (sem internet, por exemplo), a página dá
 * lugar ao aviso com o "Tentar de novo", em vez de dizer que não há conteúdos. As cores ficam em
 * variáveis (--pl-…), para o white label trocar depois. As Mensagens ocupam a altura da tela, sem o rodapé
 * (data.telaCheia na rota) e, numa coluna só, sem o cabeçalho quando há uma conversa aberta (data.semCabecalho). O Suporte
 * também, e ele abre mesmo sem os conteúdos (data.semCatalogo): é justo quando a pessoa precisa de ajuda. Ali o aviso do ranking
 * espera: ele ficaria por cima do campo de escrever e do "Ativar mensagens".
 *
 * Enquanto a pessoa não aceita os Termos de uso, a tela do aceite ocupa o lugar de tudo, menos nas páginas que são dela de qualquer
 * jeito (data.semAceite): os certificados e o Suporte.
 */
@Component({
  selector: 'app-portal-layout',
  imports: [
    AceiteDosTermos,
    RouterOutlet,
    PortalCabecalho,
    PortalRodape,
    PortalPrevia,
    JanelaDetalhes,
    AvisoDoUso,
    RecadoDasMensagens,
    BarraDoSuporte,
  ],
  template: `
    @if (parado()) {
      <app-aceite-dos-termos />
    } @else {
      <a class="pl-pular" href="#pl-conteudo">Pular para o conteúdo</a>
      <app-portal-cabecalho />
      <main id="pl-conteudo" tabindex="-1">
        @if (catalogo.erro() && !semCatalogo()) {
          <div class="pl-sem-catalogo" role="alert">
            <p>Não deu para carregar os conteúdos. Confira a sua conexão e tente de novo.</p>
            <button type="button" class="pl-botao pl-botao-claro" (click)="catalogo.ler()">Tentar de novo</button>
          </div>
        } @else {
          <router-outlet />
        }
      </main>
      <app-portal-rodape />
      <app-portal-previa />
      <app-janela-detalhes />
      @if (!cheia() && !suporte.barra()) {
        <app-aviso-do-uso />
      }
    }
    <app-barra-do-suporte [soQuandoChama]="soQuandoChama()" />
    @if (!parado() && !sobreposicoes.janelaAberta()) {
      <app-recado-das-mensagens />
    }
  `,
  styleUrls: ['./portal-layout.css', './portal-base.css'],
  host: {
    '[style.--pl-margem.px]': 'tela.margem()',
    '[style.--pl-por-pagina]': 'tela.porPagina()',
    '[style.--m-recado-em]': 'recadoEm()',
    '[style.--pl-embaixo]': "barraEmbaixo() ? '64px' : null",
    '[style.--pl-no-alto]': "barraNoAlto() ? '64px' : null",
    '[class.cheia]': 'cheia() && !parado()',
    '[class.sem-cabecalho]': 'semCabecalho()',
  },
})
export class PortalLayout {
  protected readonly tela = inject(TelaDoPortal);
  protected readonly catalogo = inject(CatalogoDoPortal);
  protected readonly sobreposicoes = inject(Sobreposicoes);
  protected readonly suporte = inject(SuporteDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly router = inject(Router);
  protected readonly cheia = signal(false);
  protected readonly semCabecalho = signal(false);
  protected readonly semCatalogo = signal(false);
  private readonly semAceite = signal(false);
  /** Falta aceitar os Termos de uso, e a página da vez não abre sem isso. */
  protected readonly parado = computed(() => this.conta.faltaAceitar() && !this.semAceite());
  /** Quando a página tem algo preso embaixo (data.presoEmbaixo): sempre, ou só numa coluna, sem o lado da direita. */
  private readonly presoEmbaixo = signal<'sempre' | 'numa-coluna' | null>(null);
  /** Ali, a barra do Suporte sai do caminho: aparece no alto, e só quando é a vez da pessoa. */
  protected readonly soQuandoChama = computed(
    () =>
      this.cheia() ||
      this.presoEmbaixo() === 'sempre' ||
      (this.presoEmbaixo() === 'numa-coluna' && this.tela.largura() < 1024),
  );
  /** Com ela embaixo, o que flutua ali (--pl-embaixo) e o fim da página sobem. */
  protected readonly barraEmbaixo = computed(
    () => !!this.suporte.barraFlutuando() && !this.soQuandoChama(),
  );
  /** Com ela no alto, a página começa mais embaixo (--pl-no-alto): nada fica coberto. */
  protected readonly barraNoAlto = computed(() => this.soQuandoChama() && this.suporte.chamando());
  /** Onde aparecem os avisos rápidos: acima do que está embaixo no Suporte e da barra que acompanha o atendimento. */
  protected readonly recadoEm = computed(() => {
    const pe = this.suporte.pe();
    if (pe) return `calc(${pe + 12}px - env(safe-area-inset-bottom))`;
    return this.barraEmbaixo() ? '80px' : null;
  });

  constructor() {
    const documento = inject(DOCUMENT);
    // O fundo escuro vale para a página toda (inclusive além da rolagem) enquanto o portal está aberto.
    const raiz = documento.documentElement;
    raiz.classList.add('portal-escuro');
    inject(DestroyRef).onDestroy(() => raiz.classList.remove('portal-escuro', 'portal-janela'));
    // Cada página aberta mantém a visita ao portal (o painel vê as visitas na aba Desenvolvimento).
    const uso = inject(UsoDoPortal);
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        uso.presente();
        this.lerARota();
      });
    // Aceitou: a página da vez entra no lugar da tela do aceite, desde o começo, e o foco vai para ela.
    const injector = inject(Injector);
    let estavaParado = false;
    effect(() => {
      const parado = this.parado();
      if (estavaParado && !parado) {
        afterNextRender(
          () => {
            documento.defaultView?.scrollTo({ top: 0, behavior: 'instant' });
            documento.getElementById('pl-conteudo')?.focus({ preventScroll: true });
          },
          { injector },
        );
      }
      estavaParado = parado;
    });
  }

  /** O que a rota de dentro pede do layout. */
  private lerARota(): void {
    let rota = this.router.routerState.snapshot.root;
    while (rota.firstChild) rota = rota.firstChild;
    this.cheia.set(rota.data['telaCheia'] === true);
    this.semCabecalho.set(rota.data['semCabecalho'] === true);
    this.semCatalogo.set(rota.data['semCatalogo'] === true);
    this.semAceite.set(rota.data['semAceite'] === true);
    this.presoEmbaixo.set(rota.data['presoEmbaixo'] ?? null);
  }
}
