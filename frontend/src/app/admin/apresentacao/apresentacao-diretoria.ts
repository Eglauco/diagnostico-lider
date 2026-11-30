import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';

import { TemaMarca, variaveisDoTema } from '../../compartilhado/tema-marca';
import { armazenamento } from '../../compartilhado/util';
import { abrirCanal, comandoDaTecla, manterTelaAcesa, MensagemApresentacao, temCanal } from './canal';
import { Roteiro } from './roteiro';
import { PosicaoTela, TelaApresentacao } from './tela-apresentacao';

/** A cor misturada com preto (0.5: metade), como o fundo das telas; volta a cor se não for #RRGGBB. */
function escurecer(hex: string, quanto: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const canal = (deslocamento: number) => Math.round(((n >> deslocamento) & 255) * (1 - quanto) + 6 * quanto);
  return '#' + [16, 8, 0].map((d) => canal(d).toString(16).padStart(2, '0')).join('');
}

/** Quantas vezes a dica dos comandos já apareceu (some depois da segunda apresentação). */
const CHAVE_DICA = 'apresentacao-diretoria:dica';

/**
 * A apresentação para a diretoria, feita pelo painel, em tela cheia: as telas do roteiro com a
 * marca da empresa e a de quem apresenta,
 * passando pelas setas, pelo passador de slides, pelo clique ou deslizando o dedo. B escurece a
 * tela, G mostra todas, F liga a tela cheia e as notas do apresentador abrem em outra janela
 * (andam juntas pelo BroadcastChannel). Os números são os da foto aberta ao começar: a página
 * continua atualizando por trás, mas a apresentação não muda no meio da reunião.
 */
@Component({
  selector: 'app-apresentacao-diretoria',
  imports: [TelaApresentacao],
  encapsulation: ViewEncapsulation.None,
  styleUrl: './apresentacao-diretoria.css',
  host: {
    // A paleta da empresa só na apresentação (o painel em volta continua com a dele).
    '[style]': 'tema()',
    '(document:fullscreenchange)': 'telaCheiaMudou()',
    '(document:visibilitychange)': 'visibilidade()',
  },
  template: `
    <dialog
      #dialogo
      class="ap-dialogo"
      [class.ap-ocioso]="ocioso()"
      [attr.aria-label]="'Apresentação do resultado · ' + roteiro().empresa.nome"
      aria-roledescription="apresentação"
      (keydown)="tecla($event)"
      (cancel)="cancelar($event)"
      (close)="fechouSozinho()"
      (pointermove)="acordar($event)"
    >
      <div #area class="ap-area" tabindex="-1" (pointerdown)="apertou($event)" (pointerup)="soltou($event)" (pointercancel)="soltouFora()">
        <div class="ap-palco ap-palco-principal">
          @for (t of telas(); track t.id) {
            <app-tela-apresentacao [tela]="t" [roteiro]="roteiro()" [numero]="$index + 1" [total]="telas().length" [pos]="posicao($index)" [retrato]="retrato()" />
          }
        </div>
      </div>

      <div class="ap-topo">
        <div class="ap-progresso" aria-hidden="true">
          @for (t of telas(); track t.id) {
            <i [class.ap-feito]="$index <= indice()"></i>
          }
        </div>
        <div class="ap-topo-botoes">
          <button type="button" class="ap-botao" aria-label="Ver todas as telas" (click)="abrirTodas()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
          </button>
          <button type="button" class="ap-botao" aria-label="Sair da apresentação" (click)="sair()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      </div>

      <div class="ap-controles" role="toolbar" aria-label="Comandos da apresentação" (pointerenter)="sobreComandos = true" (pointerleave)="sobreComandos = false">
        <button type="button" class="ap-botao" aria-label="Tela anterior" title="Tela anterior (←)" [disabled]="indice() === 0" (click)="anterior(); focarPalco()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <span class="ap-contador" aria-hidden="true">{{ indice() + 1 }}<span> / {{ telas().length }}</span></span>
        <button type="button" class="ap-botao" aria-label="Próxima tela" title="Próxima tela (→)" [disabled]="ultima()" (click)="proxima(); focarPalco()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
        <i class="ap-sep" aria-hidden="true"></i>
        <button type="button" class="ap-botao" aria-label="Todas as telas" title="Todas as telas (G)" (click)="abrirTodas()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>
        </button>
        @if (podeNotas) {
          <button type="button" class="ap-botao" aria-label="Notas do apresentador, em outra janela" title="As notas do que dizer, em outra janela: deixe esta na TV e aquela no notebook" (click)="abrirNotas()">
            <span class="ap-botao-texto">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M9 8h6M9 12h6M9 16h3.5" /></svg>
              Notas
            </span>
          </button>
        }
        <button type="button" class="ap-botao" [attr.aria-pressed]="escuro()" aria-label="Escurecer a tela" title="Escurecer a tela (B)" (click)="alternarEscuro(); focarPalco()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.2 6.2 0 0 0 10.1 10.1z" /></svg>
        </button>
        @if (podeTelaCheia) {
          <button
            type="button"
            class="ap-botao"
            [attr.aria-pressed]="telaCheia()"
            [attr.aria-label]="telaCheia() ? 'Sair da tela cheia' : 'Tela cheia'"
            [title]="telaCheia() ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'"
            (click)="alternarTelaCheia(); focarPalco()"
          >
            @if (telaCheia()) {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>
            } @else {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
            }
          </button>
        }
        <i class="ap-sep" aria-hidden="true"></i>
        <button type="button" class="ap-botao" title="Sair (Esc)" (click)="sair()">
          <span class="ap-botao-texto">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            Sair
          </span>
        </button>
      </div>

      @if (aviso(); as a) {
        <p class="ap-dica" role="status">{{ a }}</p>
      } @else if (dica() === 'teclado') {
        <p class="ap-dica" role="status">
          <kbd>←</kbd> <kbd>→</kbd> ou o passador para trocar de tela · <kbd>B</kbd> escurece · <kbd>Esc</kbd> sai
        </p>
      } @else if (dica() === 'toque') {
        <p class="ap-dica" role="status">Toque à direita para avançar e à esquerda para voltar</p>
      }

      @if (escuro()) {
        <div class="ap-escuro" (click)="alternarEscuro()">
          <p>Tela escura. Aperte B ou clique para voltar.</p>
        </div>
      }

      @if (todas()) {
        <div class="ap-visao" role="dialog" aria-modal="true" aria-labelledby="ap-visao-titulo">
          <div class="ap-visao-topo">
            <h2 id="ap-visao-titulo">Todas as telas</h2>
            <button type="button" class="ap-botao" (click)="fecharTodas()">Voltar à apresentação</button>
          </div>
          <ul class="ap-visao-grade">
            @for (t of telas(); track t.id) {
              <li>
                <button type="button" class="ap-visao-item" [attr.aria-current]="$index === indice() ? 'true' : null" (click)="escolher($index)">
                  <span class="ap-visao-quadro">
                    <span class="ap-palco ap-miniatura">
                      <app-tela-apresentacao [tela]="t" [roteiro]="roteiro()" [numero]="$index + 1" [total]="telas().length" pos="agora" [estatico]="true" />
                    </span>
                  </span>
                  <span class="ap-visao-legenda"><b>{{ $index + 1 }}</b>{{ t.titulo }}</span>
                </button>
              </li>
            }
          </ul>
        </div>
      }

      <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>
    </dialog>
  `,
})
export class ApresentacaoDiretoria {
  readonly roteiro = input.required<Roteiro>();
  /** A tela do endereço (?apresentar=3), contando de 1. */
  readonly inicio = input(1);
  readonly empresaId = input.required<number>();
  /** Abriu agora, por um clique: dá para pedir a tela cheia (o navegador só deixa logo depois de um clique). */
  readonly pedirTelaCheia = input(false);
  /** A tela mudou (contando de 1): o endereço acompanha. */
  readonly mudou = output<number>();
  readonly fechar = output<void>();

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly tema = computed(() => variaveisDoTema(this.roteiro().empresa.tema));
  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');

  protected readonly telas = computed(() => this.roteiro().telas);
  protected readonly indice = signal(0);
  protected readonly atual = computed(() => this.telas()[this.indice()] ?? this.telas()[0]);
  protected readonly ultima = computed(() => this.indice() >= this.telas().length - 1);
  protected readonly anuncio = computed(() => `Tela ${this.indice() + 1} de ${this.telas().length}: ${this.atual().titulo}`);

  protected readonly escuro = signal(false);
  protected readonly todas = signal(false);
  protected readonly ocioso = signal(false);
  protected readonly telaCheia = signal(false);
  protected readonly dica = signal<'teclado' | 'toque' | null>(null);
  protected readonly aviso = signal<string | null>(null);

  private readonly toque = matchMedia('(hover: none), (pointer: coarse)').matches;
  protected readonly podeTelaCheia = !!document.fullscreenEnabled;
  protected readonly podeNotas = temCanal() && !this.toque;

  private readonly consultaRetrato = matchMedia('(orientation: portrait)');
  protected readonly retrato = signal(this.consultaRetrato.matches);

  protected sobreComandos = false;
  private iniciado = false;
  private readonly aberta = Date.now();
  private toqueInicio: { x: number; y: number; id: number } | null = null;
  private digitos = '';
  private timerDigitos: ReturnType<typeof setTimeout> | undefined;
  private timerOcioso: ReturnType<typeof setTimeout> | undefined;
  private timerAviso: ReturnType<typeof setTimeout> | undefined;
  private timerDica: ReturnType<typeof setTimeout> | undefined;
  private telaAcesa: { soltar: () => void } | null = null;
  private fechando = false;
  private escTratadoEm = 0;
  private readonly canal = { enviar: (_m: MensagemApresentacao) => undefined as void, fechar: () => undefined as void };

  constructor() {
    const destroy = inject(DestroyRef);
    const raiz = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const corAntes = meta?.getAttribute('content') ?? null;
    const rolagemAntes = raiz.style.overflow;

    // A tela do endereço, só na abertura: depois, quem manda é a própria apresentação.
    effect(() => {
      const n = this.inicio();
      untracked(() => {
        if (this.iniciado) return;
        this.iniciado = true;
        this.indice.set(this.limitar(n - 1));
      });
    });

    // O endereço acompanha a tela (recarregar a página volta para ela).
    effect(() => {
      const i = this.indice();
      untracked(() => this.mudou.emit(i + 1));
    });

    // A barra do navegador do celular na cor da tela.
    effect(() => {
      // Todas as telas são escuras: a barra fica no tom do fundo (a tinta da empresa, mais funda).
      const t: TemaMarca | null = this.roteiro().empresa.tema;
      const tinta = (t?.tinta ?? getComputedStyle(raiz).getPropertyValue('--color-abeto')).trim() || '#0F2B26';
      meta?.setAttribute('content', escurecer(tinta, 0.5));
    });

    const mudouOrientacao = (e: MediaQueryListEvent) => this.retrato.set(e.matches);
    this.consultaRetrato.addEventListener('change', mudouOrientacao);

    afterNextRender(() => {
      const canal = abrirCanal(this.empresaId(), (m) => this.recebeu(m));
      this.canal.enviar = canal.enviar;
      this.canal.fechar = canal.fechar;
      // Se as notas já estavam abertas, elas ficam sabendo que a apresentação começou.
      this.canal.enviar({ tipo: 'estado', indice: this.indice(), escuro: false, inicio: this.aberta });

      raiz.style.overflow = 'hidden';
      const dialogo = this.dialogo().nativeElement;
      if (!dialogo.open) dialogo.showModal();
      this.focarPalco();
      if (this.pedirTelaCheia() && this.podeTelaCheia && !this.toque) void this.entrarEmTelaCheia();
      void this.acenderTela();

      // Os comandos aparecem um instante e somem; a dica, nas duas primeiras vezes.
      this.acordar();
      const vezes = armazenamento.ler<number>(CHAVE_DICA) ?? 0;
      if (vezes < 2) {
        armazenamento.gravar(CHAVE_DICA, vezes + 1);
        this.dica.set(this.toque ? 'toque' : 'teclado');
        this.timerDica = setTimeout(() => this.dica.set(null), 6200);
      }
    });

    destroy.onDestroy(() => {
      this.fechando = true;
      this.canal.enviar({ tipo: 'fim' });
      this.canal.fechar();
      this.consultaRetrato.removeEventListener('change', mudouOrientacao);
      [this.timerDigitos, this.timerOcioso, this.timerAviso, this.timerDica].forEach(clearTimeout);
      this.telaAcesa?.soltar();
      raiz.style.overflow = rolagemAntes;
      if (corAntes !== null) meta?.setAttribute('content', corAntes);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      const dialogo = this.dialogo().nativeElement;
      if (dialogo.open) dialogo.close();
    });
  }

  protected posicao(i: number): PosicaoTela {
    const atual = this.indice();
    return i < atual ? 'antes' : i > atual ? 'depois' : 'agora';
  }

  // Trocar de tela ---------------------------------------------------------------------------------

  protected proxima() {
    if (this.ultima()) {
      this.avisar('Esta é a última tela. Aperte Esc para sair.');
      return;
    }
    this.ir(this.indice() + 1);
  }

  protected anterior() {
    if (this.indice() > 0) this.ir(this.indice() - 1);
  }

  protected escolher(i: number) {
    this.ir(i);
    this.fecharTodas();
  }

  private ir(i: number) {
    const alvo = this.limitar(i);
    if (alvo === this.indice()) return;
    this.indice.set(alvo);
    this.canal.enviar({ tipo: 'ir', indice: alvo });
  }

  private limitar(i: number): number {
    return Math.max(0, Math.min(this.telas().length - 1, Number.isFinite(i) ? Math.trunc(i) : 0));
  }

  // Teclado, clique e toque -------------------------------------------------------------------------

  protected tecla(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.escTratadoEm = performance.now();
      this.voltarUmPasso();
      return;
    }
    // Número e Enter vão direto para a tela (como no PowerPoint): 5 Enter.
    if (/^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      this.digitos = (this.digitos + e.key).slice(-3);
      clearTimeout(this.timerDigitos);
      this.timerDigitos = setTimeout(() => (this.digitos = ''), 1600);
      return;
    }
    if (e.key === 'Enter' && this.digitos) {
      e.preventDefault();
      this.ir(Number(this.digitos) - 1);
      this.digitos = '';
      return;
    }
    const comando = comandoDaTecla(e);
    if (!comando) return;
    if (this.todas() && comando !== 'todas') return;
    e.preventDefault();
    switch (comando) {
      case 'proxima':
        if (this.escuro()) this.alternarEscuro();
        else this.proxima();
        break;
      case 'anterior':
        if (this.escuro()) this.alternarEscuro();
        else this.anterior();
        break;
      case 'primeira':
        this.ir(0);
        break;
      case 'ultima':
        this.ir(this.telas().length - 1);
        break;
      case 'escuro':
        this.alternarEscuro();
        break;
      case 'tela-cheia':
        void this.alternarTelaCheia();
        break;
      case 'todas':
        if (this.todas()) this.fecharTodas();
        else this.abrirTodas();
        break;
    }
  }

  /** Esc: fecha o que estiver por cima; sem nada por cima, sai da apresentação. */
  private voltarUmPasso() {
    if (this.todas()) this.fecharTodas();
    else if (this.escuro()) this.alternarEscuro();
    else this.sair();
  }

  /** O Esc também chega como "cancel" da janela: se a tecla já foi tratada, não volta dois passos. */
  protected cancelar(e: Event) {
    e.preventDefault();
    if (performance.now() - this.escTratadoEm < 400) return;
    this.voltarUmPasso();
  }

  /** O navegador fechou a janela por conta própria (Esc repetido): sai de verdade. */
  protected fechouSozinho() {
    if (!this.fechando) this.sair();
  }

  protected apertou(e: PointerEvent) {
    if (e.button !== 0) return;
    this.toqueInicio = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }

  protected soltouFora() {
    this.toqueInicio = null;
  }

  /** Deslizar troca de tela; um toque (ou clique) à direita avança e à esquerda volta. */
  protected soltou(e: PointerEvent) {
    const inicio = this.toqueInicio;
    this.toqueInicio = null;
    if (!inicio || inicio.id !== e.pointerId) return;
    if ((e.target as HTMLElement | null)?.closest('button, a')) return;
    const dx = e.clientX - inicio.x;
    const dy = e.clientY - inicio.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) this.proxima();
      else this.anterior();
      return;
    }
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) return;
    if (e.clientX < window.innerWidth * 0.3) this.anterior();
    else this.proxima();
  }

  /** O mouse mexeu: os comandos voltam e somem de novo depois de um tempo parado. */
  protected acordar(e?: PointerEvent) {
    if (e && e.pointerType !== 'mouse') return;
    this.ocioso.set(false);
    clearTimeout(this.timerOcioso);
    this.timerOcioso = setTimeout(() => {
      if (!this.sobreComandos && !this.todas()) this.ocioso.set(true);
    }, 2600);
  }

  protected focarPalco() {
    this.area().nativeElement.focus({ preventScroll: true });
  }

  // Tela escura, todas as telas, tela cheia e notas ---------------------------------------------------

  protected alternarEscuro() {
    this.escuro.update((v) => !v);
    this.canal.enviar({ tipo: 'escuro', ativo: this.escuro() });
    this.focarPalco();
  }

  protected abrirTodas() {
    this.todas.set(true);
    this.ocioso.set(false);
    setTimeout(() => this.dialogo().nativeElement.querySelector<HTMLElement>('.ap-visao-item[aria-current="true"]')?.focus(), 40);
  }

  protected fecharTodas() {
    this.todas.set(false);
    this.focarPalco();
  }

  protected telaCheiaMudou() {
    this.telaCheia.set(!!document.fullscreenElement);
  }

  protected async alternarTelaCheia() {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    const ok = await this.entrarEmTelaCheia();
    if (!ok) this.avisar('O navegador não deixou abrir a tela cheia. Aperte F de novo.');
  }

  private async entrarEmTelaCheia(): Promise<boolean> {
    try {
      await this.dialogo().nativeElement.requestFullscreen({ navigationUI: 'hide' });
      return true;
    } catch {
      return false;
    }
  }

  protected abrirNotas() {
    // As notas têm a página delas no painel, sem o cabeçalho e as abas em volta.
    const url = new URL(`/administrador/empresas/${this.empresaId()}/notas`, location.origin);
    url.searchParams.set('apresentar', String(this.indice() + 1));
    const janela = window.open(url.toString(), `notas-apresentacao-${this.empresaId()}`, 'popup=yes,width=1180,height=780');
    if (!janela) {
      this.avisar('O navegador bloqueou a janela das notas. Permita janelas deste site e tente de novo.');
      return;
    }
    this.avisar('As notas abriram em outra janela. Deixe esta na TV e aperte F para a tela cheia.');
  }

  private recebeu(m: MensagemApresentacao) {
    switch (m.tipo) {
      case 'ir':
        this.indice.set(this.limitar(m.indice));
        break;
      case 'escuro':
        this.escuro.set(m.ativo);
        break;
      case 'oi':
        this.canal.enviar({ tipo: 'estado', indice: this.indice(), escuro: this.escuro(), inicio: this.aberta });
        break;
      default:
        break;
    }
  }

  private avisar(texto: string) {
    this.dica.set(null);
    this.aviso.set(texto);
    clearTimeout(this.timerAviso);
    this.timerAviso = setTimeout(() => this.aviso.set(null), 4200);
  }

  protected sair() {
    if (this.fechando) return;
    this.fechando = true;
    this.fechar.emit();
  }

  /** De volta à aba: a tela do notebook volta a ficar acesa. */
  protected visibilidade() {
    if (document.visibilityState === 'visible') void this.acenderTela();
  }

  private async acenderTela() {
    this.telaAcesa?.soltar();
    this.telaAcesa = await manterTelaAcesa();
  }
}
