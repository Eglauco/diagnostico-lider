import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';

import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { AvisosDoPortal } from '../avisos/avisos-do-portal';
import { PainelDeAvisos } from '../avisos/painel-de-avisos';
import { ContaPortal } from '../conta/conta-portal';
import { EtiquetaDeDemonstracao } from '../conta/demonstracao';
import { Icone } from '../icone';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { MentorDoPortal } from '../mentor/mentor-do-portal';
import { PlanosDoPortal } from '../planos/planos-do-portal';

interface ItemDoMenu {
  rotulo: string;
  link: string;
  exato: boolean;
}

/**
 * O menu do alto, nesta ordem. Comunidade, Ranking e Loja são dos líderes (quem fez o diagnóstico) e da equipe do
 * painel, que vê o mesmo que os líderes. O mentor vê as perguntas das aulas dele e a Comunidade (o ranking e a Loja são
 * dos líderes). As categorias (Trilhas, Palestras…) ficam no rodapé e nas fileiras do Início.
 */
const INICIO: ItemDoMenu = { rotulo: 'Início', link: '/portal-lider', exato: true };
const ANTES: ItemDoMenu[] = [
  { rotulo: 'Em alta', link: '/portal-lider/em-alta', exato: false },
  { rotulo: 'Temas', link: '/portal-lider/temas', exato: false },
  { rotulo: 'Mentores', link: '/portal-lider/mentores', exato: false },
];
const PERGUNTAS: ItemDoMenu = { rotulo: 'Perguntas', link: '/portal-lider/mentor', exato: true };
const COMUNIDADE: ItemDoMenu = {
  rotulo: 'Comunidade',
  link: '/portal-lider/comunidade',
  exato: false,
};
const DOS_LIDERES: ItemDoMenu[] = [
  { rotulo: 'Ranking', link: '/portal-lider/ranking', exato: false },
  { rotulo: 'Loja', link: '/portal-lider/loja', exato: false },
];
const JORNADA: ItemDoMenu = {
  rotulo: 'Minha jornada',
  link: '/portal-lider/minha-jornada',
  exato: false,
};

type Menu = 'navegar' | 'avisos' | 'perfil';

/**
 * O cabeçalho fixo: transparente sobre o destaque e escuro depois de rolar. A busca abre no próprio
 * cabeçalho e mostra os resultados enquanto a pessoa digita (/portal-lider/busca?q=).
 */
@Component({
  selector: 'app-portal-cabecalho',
  imports: [EtiquetaDeDemonstracao, MarcaDaLideranca, RouterLink, RouterLinkActive, Icone, PainelDeAvisos],
  templateUrl: './portal-cabecalho.html',
  styleUrl: './portal-cabecalho.css',
  host: {
    '[class.rolou]': 'rolou()',
    '(window:scroll)': 'aoRolar()',
    '(document:click)': 'cliqueFora($event)',
    '(document:keydown.escape)': 'fecharComEsc()',
  },
})
export class PortalCabecalho {
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  protected readonly conta = inject(ContaPortal);
  protected readonly planos = inject(PlanosDoPortal);
  /** O e-mail no menu do perfil: quando não cabe na linha, quebra depois do @, e não no meio de uma palavra. */
  protected readonly email = computed(() => {
    const [caixa = '', dominio = ''] = (this.conta.pessoa()?.email ?? '').split('@');
    return { caixa, dominio };
  });
  private readonly dosLideres = computed(
    () => this.conta.pessoa()?.papeis.some((p) => p === 'LIDER' || p === 'EQUIPE') ?? false,
  );
  protected readonly menu = computed<ItemDoMenu[]>(() => [
    INICIO,
    ...(this.conta.mentor() ? [PERGUNTAS] : []),
    // Mentor que também é líder (ou da equipe): Temas e Mentores ficam só no menu do perfil, para tudo caber na linha.
    ...(this.conta.mentor() && this.dosLideres() ? ANTES.slice(0, 1) : ANTES),
    ...(this.dosLideres() || this.conta.mentor() ? [COMUNIDADE] : []),
    ...(this.dosLideres() ? DOS_LIDERES : []),
    JORNADA,
  ]);
  /** Só dos mentores: quantas perguntas esperam a resposta (o número ao lado de "Perguntas"). */
  protected readonly mentor = inject(MentorDoPortal);
  protected readonly linkDoMentor = PERGUNTAS.link;
  protected readonly esperando = computed(() => {
    const n = this.mentor.esperando();
    return n > 99 ? '99+' : n ? String(n) : '';
  });
  /** O sino, lido do servidor: o número conta só os avisos para você que chegaram desde a última vez. */
  protected readonly avisos = inject(AvisosDoPortal);
  protected readonly contador = computed(() => {
    const n = this.avisos.contagem().novos;
    return n > 99 ? '99+' : n ? String(n) : '';
  });
  /** O número entra no nome do botão (o selo fica escondido do leitor de tela): "Avisos, 3 novos". */
  protected readonly rotuloDoSino = computed(() => {
    const n = this.avisos.contagem().novos;
    if (!n) return 'Avisos';
    return `Avisos, ${n > 99 ? 'mais de 99' : n} ${n === 1 ? 'novo' : 'novos'}`;
  });

  /** As conversas com outros líderes: o número junta as não lidas e os pedidos que esperam a sua resposta. */
  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly mensagensNovas = computed(() => {
    const n = this.mensagens.contador().total;
    return n > 99 ? '99+' : n ? String(n) : '';
  });
  /** "Mensagens, 3 conversas não lidas e 1 pedido". */
  protected readonly rotuloDasMensagens = computed(() => {
    const { conversas, pedidos } = this.mensagens.contador();
    const novas = [
      conversas ? `${conversas} ${conversas === 1 ? 'conversa não lida' : 'conversas não lidas'}` : '',
      pedidos ? `${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'}` : '',
    ].filter(Boolean);
    return ['Mensagens', novas.join(' e ')].filter(Boolean).join(', ');
  });

  protected readonly rolou = signal(false);
  protected readonly aberto = signal<Menu | null>(null);
  protected readonly saindo = signal(false);
  /** O servidor não respondeu ao Sair: a conta continua aberta neste navegador. */
  protected readonly naoSaiu = signal(false);
  protected readonly buscando = signal(false);
  protected readonly termo = signal('');
  /** A página de onde a busca saiu, para voltar a ela quando o campo ficar vazio. */
  private origem: string | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(this.avisos.ligar());
    inject(DestroyRef).onDestroy(this.mensagens.ligar());
    // O número das perguntas acompanha o sino: um aviso novo pode ser uma pergunta nova.
    effect(() => {
      this.avisos.contagem();
      untracked(() => void this.mentor.contar());
    });
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.aberto.set(null);
        // Chegou à busca por um link ou pelo voltar: o campo acompanha a URL.
        if (this.naBusca()) {
          this.termo.set(this.router.parseUrl(this.router.url).queryParams['q'] ?? '');
          this.buscando.set(true);
        } else if (!this.termo()) {
          this.buscando.set(false);
        }
      });
  }

  protected aoRolar(): void {
    this.rolou.set(window.scrollY > 4);
  }

  protected alternar(qual: Menu): void {
    this.naoSaiu.set(false);
    this.aberto.update((atual) => (atual === qual ? null : qual));
  }

  /** Esc fecha o menu aberto; se o foco estava dentro dele, volta para o botão que o abriu. */
  protected fecharComEsc(): void {
    if (!this.aberto()) return;
    const menu = this.documento.activeElement?.closest('[data-menu]');
    this.aberto.set(null);
    menu?.querySelector<HTMLElement>('button[aria-expanded]')?.focus();
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (this.aberto() && !(evento.target as Element).closest('[data-menu]')) this.aberto.set(null);
  }

  protected abrirBusca(): void {
    this.buscando.set(true);
    afterNextRender(() => this.campo().nativeElement.focus(), { injector: this.injector });
  }

  protected digitou(valor: string): void {
    this.termo.set(valor);
    const naBusca = this.naBusca();
    if (!valor.trim()) {
      if (naBusca) this.sairDaBusca();
      return;
    }
    if (!naBusca) this.origem = this.router.url;
    void this.router.navigate(['/portal-lider/busca'], {
      queryParams: { q: valor },
      replaceUrl: naBusca,
      state: naBusca ? MANTER_ROLAGEM : undefined,
    });
  }

  protected limpar(): void {
    this.termo.set('');
    this.campo().nativeElement.focus();
    if (this.naBusca()) this.sairDaBusca();
  }

  protected saiuDoCampo(): void {
    if (!this.termo()) this.buscando.set(false);
  }

  /** Sai do portal: a tela de entrar abre quando o servidor confirma. */
  protected async sair(): Promise<void> {
    this.saindo.set(true);
    this.naoSaiu.set(false);
    try {
      await this.conta.sair();
    } catch {
      this.saindo.set(false);
      this.naoSaiu.set(true);
    }
  }

  private naBusca(): boolean {
    return this.router.url.startsWith('/portal-lider/busca');
  }

  private sairDaBusca(): void {
    void this.router.navigateByUrl(this.origem ?? '/portal-lider');
    this.origem = null;
  }
}
