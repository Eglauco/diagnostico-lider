import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';

import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { DUAS_COLUNAS } from '../mensagens/mensagens-pagina';
import { cuidarDoTeclado } from '../mensagens/teclado';
import { TelaDoPortal } from '../tela';
import type { AtendimentoNaTela } from './atendimento-na-tela';
import { aulaDoEndereco, comAAula } from './aula-do-endereco';
import { ConversaDoSuporte } from './conversa-do-suporte';
import { HorarioDeAgora } from './horario-de-agora';
import { InicioDoSuporte } from './inicio-do-suporte';
import { MeusAtendimentos } from './meus-atendimentos';
import { SobreOSuporte } from './sobre-o-suporte';
import { CAMINHO, SuporteDoPortal } from './suporte-do-portal';

/** Sem resposta neste tempo, a tela mostra que está carregando (ms). */
const DEMORA = 400;

/** Um atendimento (o número), a lista deles ou o começo. */
type Onde = number | 'lista' | 'inicio';

/**
 * /portal-lider/suporte: pedir ajuda para a equipe e acompanhar a conversa. Com um atendimento aberto, a tela já abre nele. No
 * computador, os atendimentos ficam à esquerda; no celular, uma tela de cada vez. Trocar de atendimento não refaz a página: a
 * primeira mensagem sai de "começar" para a conversa sem piscar.
 */
@Component({
  selector: 'app-suporte-pagina',
  imports: [
    Icone,
    RouterLink,
    InicioDoSuporte,
    ConversaDoSuporte,
    MeusAtendimentos,
    HorarioDeAgora,
    SobreOSuporte,
  ],
  host: {
    '[class.uma]': 'uma()',
    '(dragover)': 'segurar($event)',
    '(drop)': 'segurar($event)',
  },
  template: `
    <div class="quadro" [class.uma]="uma()">
      @if (!uma()) {
        <aside class="lado" aria-label="Suporte">
          <h1>Suporte</h1>
          <app-horario-de-agora (abrir)="sobre.set(true)" />
          <h2>Meus atendimentos</h2>
          <div class="rolagem">
            <app-meus-atendimentos [aberto]="suporte.naTela()?.id() ?? null" />
          </div>
          @if (podeComecarOutro()) {
            <p class="nova">
              <a class="m-botao m-cinza" [routerLink]="caminho">Novo atendimento</a>
            </p>
          }
        </aside>
      }
      <section class="centro" aria-label="Atendimento">
        @if (suporte.naTela(); as aberto) {
          @if (aberto.sumiu()) {
            <div class="nada">
              <h2 [attr.aria-level]="uma() ? 1 : 2">Não encontramos este atendimento</h2>
              <p>Ele pode ser de outra conta, ou o prazo de guarda acabou.</p>
              <a class="m-botao m-claro" [routerLink]="caminho">Ir para o Suporte</a>
            </div>
          } @else {
            @for (a of [aberto]; track a) {
              <app-conversa-do-suporte
                [a]="a"
                [uma]="uma()"
                (voltar)="voltar()"
                (sobre)="sobre.set(true)"
              />
            }
          }
        } @else if (uma() && onde() === 'lista') {
          <div class="tela">
            <header class="topo">
              <a class="m-icone" aria-label="Voltar para o Suporte" [routerLink]="caminho">
                <app-icone nome="voltar" [tamanho]="24" [espessura]="1.8" />
              </a>
              <h1>Meus atendimentos</h1>
            </header>
            <div class="rolagem"><app-meus-atendimentos /></div>
            @if (nenhumAberto()) {
              <p class="nova">
                <a class="m-botao m-cinza" [routerLink]="caminho">Novo atendimento</a>
              </p>
            }
          </div>
        } @else {
          <div class="tela">
            @if (uma()) {
              <header class="topo">
                <button type="button" class="m-icone" aria-label="Voltar" (click)="voltar()">
                  <app-icone nome="voltar" [tamanho]="24" [espessura]="1.8" />
                </button>
                <h1>Suporte</h1>
                @if (suporte.inicio()?.total) {
                  <a class="m-texto" [routerLink]="[caminho, 'atendimentos']">Meus atendimentos</a>
                }
              </header>
            }
            @if (podeMostrarOInicio()) {
              <app-inicio-do-suporte [uma]="uma()" (sobre)="sobre.set(true)" />
            }
          </div>
        }
      </section>
    </div>
    @if (sobre()) {
      <app-sobre-o-suporte (fechou)="sobre.set(false)" />
    }
  `,
  styleUrls: ['../mensagens/mensagens-base.css', './suporte-pagina.css'],
})
export class SuportePagina {
  protected readonly suporte = inject(SuporteDoPortal);
  private readonly tela = inject(TelaDoPortal);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly catalogo = inject(CatalogoDoPortal);

  protected readonly caminho = CAMINHO;
  protected readonly uma = computed(() => this.tela.largura() < DUAS_COLUNAS);
  protected readonly sobre = signal(false);
  protected readonly onde = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => lerOnde(this.router.url)),
    ),
    { initialValue: lerOnde(this.router.url) },
  );
  /** Abriu este atendimento pela lista: a volta é para ela. */
  private daLista = false;

  /** O atendimento que esta tela mostra: o do endereço ou, no começo, o que já está aberto. */
  private readonly mostrar = computed<AtendimentoNaTela | null>(() => {
    const onde = this.onde();
    if (typeof onde === 'number') return this.suporte.atendimento(onde);
    if (onde === 'lista' && this.uma()) return null;
    const atual = this.suporte.atual();
    return atual?.aberto() ? atual : null;
  });
  /** Sem saber ainda se há um aberto, a tela espera: o começo não pisca antes da conversa. Numa internet lenta, ele mostra que está vindo. */
  private readonly demorou = signal(false);
  protected readonly podeMostrarOInicio = computed(
    () => !!this.suporte.inicio() || !!this.suporte.erroDoInicio() || this.demorou(),
  );
  protected readonly nenhumAberto = computed(
    () => !this.suporte.atual()?.aberto() && !!this.suporte.inicio()?.ligado,
  );
  protected readonly podeComecarOutro = computed(
    () => !!this.suporte.naTela() && this.nenhumAberto(),
  );

  constructor() {
    const destruir = inject(DestroyRef);
    destruir.onDestroy(this.suporte.comTelaAberta());
    destruir.onDestroy(cuidarDoTeclado(inject(DOCUMENT)));
    destruir.onDestroy(() => this.suporte.naTela.set(null));
    const espera = setTimeout(() => this.demorou.set(true), DEMORA);
    destruir.onDestroy(() => clearTimeout(espera));

    void this.suporte.lerInicio();
    effect(() => {
      if (!this.uma() || this.onde() === 'lista') untracked(() => void this.suporte.lerLista());
    });
    effect(() => {
      const a = this.mostrar();
      untracked(() => {
        if (a) this.levarAAula(a);
        this.suporte.naTela.set(a);
        if (a?.id() && !a.lido()) void this.suporte.buscar(a);
      });
    });
    // O começo com um atendimento aberto é a conversa dele: o endereço acompanha, sem uma volta a mais no histórico. Se a pessoa já
    // pediu outra tela, é para lá que ela vai.
    effect(() => {
      const id = this.mostrar()?.id();
      const onde = this.onde();
      if (id && typeof onde !== 'number' && !this.router.currentNavigation())
        untracked(() => void this.router.navigate([CAMINHO, id], { replaceUrl: true }));
    });
    let antes: Onde = this.onde();
    effect(() => {
      const agora = this.onde();
      if (agora !== antes) this.daLista = antes === 'lista' && typeof agora === 'number';
      antes = agora;
    });
  }

  /** Veio de uma aula com um atendimento já aberto: o campo começa dizendo qual é. */
  private levarAAula(a: AtendimentoNaTela): void {
    const aula = aulaDoEndereco(this.rota.snapshot.queryParamMap, this.catalogo);
    if (!aula || typeof this.onde() === 'number') return;
    this.suporte.guardarRascunho(a, comAAula(aula, this.suporte.rascunho(a), this.catalogo));
  }

  /** Um arquivo solto fora do lugar abriria no navegador, no lugar do portal. */
  protected segurar(e: DragEvent): void {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  }

  /** De um atendimento da lista, para ela; do Suporte, para a tela do portal em que a pessoa estava. */
  protected voltar(): void {
    void this.router.navigateByUrl(
      this.daLista ? `${CAMINHO}/atendimentos` : (this.suporte.vimDe ?? '/portal-lider'),
    );
  }
}

function lerOnde(url: string): Onde {
  const [, parte] = /\/suporte\/([^/?#]+)/.exec(url) ?? [];
  if (parte === 'atendimentos') return 'lista';
  return /^\d{1,15}$/.test(parte ?? '') ? Number(parte) : 'inicio';
}
