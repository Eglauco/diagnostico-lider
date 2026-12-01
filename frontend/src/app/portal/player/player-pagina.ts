import { Location } from '@angular/common';
import { Component, computed, DestroyRef, DOCUMENT, effect, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { aulasDe, Titulo, titulo, urlDoVideo, videoDaAula } from '../catalogo';
import { Icone, NomeDoIcone } from '../icone';
import { PortalEstado } from '../portal-estado';

type Painel = 'aulas' | 'legendas' | 'velocidade' | 'volume';

const VELOCIDADES = [0.5, 0.75, 1, 1.25, 1.5];
/** Sem mexer o mouse por este tempo (com o vídeo rodando), os controles somem. */
const CALMA = 3000;

function relogio(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const resto = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${resto}` : `${m}:${resto}`;
}

/**
 * O player em tela cheia: o vídeo, os controles que somem com o mouse parado e voltam ao mexer,
 * a linha do tempo, o volume, as aulas da trilha, legendas, velocidade e a próxima aula. Atalhos:
 * espaço ou K (play/pausa), ← e → (10 s), ↑ e ↓ (volume), M (som) e F (tela cheia).
 */
@Component({
  selector: 'app-player-pagina',
  imports: [RouterLink, Icone],
  templateUrl: './player-pagina.html',
  styleUrls: ['./player-pagina.css', './player-paineis.css'],
  host: {
    '[class.calmo]': '!controlesVisiveis()',
    '(mousemove)': 'mexeu()',
    '(document:keydown)': 'tecla($event)',
    '(document:fullscreenchange)': 'telaCheia.set(!!documento.fullscreenElement)',
  },
})
export class PlayerPagina {
  readonly id = input.required<string>();
  readonly aula = input<string>();

  private readonly router = inject(Router);
  private readonly local = inject(Location);
  private readonly estado = inject(PortalEstado);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly documento = inject(DOCUMENT);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');

  protected readonly titulo = computed(() => titulo(this.id()));
  protected readonly aulas = computed(() => {
    const t = this.titulo();
    return t ? aulasDe(t) : [];
  });
  protected readonly aulaAtual = computed(() => {
    const t = this.titulo();
    const aulas = this.aulas();
    if (!t || !aulas.length) return null;
    const pedida = this.aula() ?? this.estado.progressoDe(t.id)?.aula;
    return aulas.find((a) => a.id === pedida) ?? aulas[0];
  });
  protected readonly proximaAula = computed(() => {
    const atual = this.aulaAtual();
    const aulas = this.aulas();
    return atual ? (aulas[aulas.indexOf(atual) + 1] ?? null) : null;
  });
  protected readonly rotuloDaAula = computed(() => {
    const t = this.titulo();
    const aula = this.aulaAtual();
    if (!t || !aula) return '';
    const modulo = t.modulos?.find((m) => m.aulas.includes(aula));
    return `M${modulo?.numero ?? 1}:A${aula.numero}`;
  });
  protected readonly fonte = computed(() => {
    const t = this.titulo();
    const caminho = t ? videoDaAula(t, this.aulaAtual()) : null;
    return caminho ? urlDoVideo(caminho) : null;
  });

  protected readonly tocando = signal(false);
  protected readonly tempo = signal(0);
  protected readonly duracao = signal(0);
  protected readonly carregado = signal(0);
  protected readonly volume = signal(1);
  protected readonly mudo = signal(false);
  protected readonly velocidade = signal(1);
  protected readonly telaCheia = signal(false);
  protected readonly legendas = signal(false);
  protected readonly painel = signal<Painel | null>(null);
  protected readonly mostrarControles = signal(true);
  protected readonly relatado = signal(false);
  protected readonly fim = signal(false);
  protected readonly contagem = signal(0);
  /** O ícone que pisca no meio da tela ao pausar, voltar ou avançar. */
  protected readonly aceno = signal<{ nome: NomeDoIcone; chave: number } | null>(null);

  protected readonly velocidades = VELOCIDADES;
  protected readonly controlesVisiveis = computed(() => this.mostrarControles() || !this.tocando() || !!this.painel() || this.fim());
  protected readonly restante = computed(() => relogio(this.duracao() - this.tempo()));
  protected readonly feito = computed(() => (this.duracao() ? (this.tempo() / this.duracao()) * 100 : 0));
  protected readonly textoDoTempo = computed(() => `${relogio(this.tempo())} de ${relogio(this.duracao())}`);

  private calma: ReturnType<typeof setTimeout> | undefined;
  private relogioDaContagem: ReturnType<typeof setInterval> | undefined;
  private ultimoSalvo = 0;
  private navegou = false;

  constructor() {
    // Enquanto a navegação até o player acontece, a última concluída é a de antes: se existe, a
    // pessoa veio de dentro do portal e o voltar do histórico a leva de volta para lá.
    this.navegou = !!this.router.lastSuccessfulNavigation();
    // Trocou de aula: tudo volta ao começo (o vídeo novo carrega pela fonte).
    effect(() => {
      this.fonte();
      this.fim.set(false);
      this.tempo.set(0);
      this.duracao.set(0);
      clearInterval(this.relogioDaContagem);
    });
    this.mexeu();
    inject(DestroyRef).onDestroy(() => {
      this.salvar();
      clearTimeout(this.calma);
      clearInterval(this.relogioDaContagem);
      if (this.documento.fullscreenElement) void this.documento.exitFullscreen().catch(() => undefined);
    });
  }

  protected carregou(): void {
    const v = this.video()?.nativeElement;
    const t = this.titulo();
    if (!v || !t) return;
    this.duracao.set(v.duration);
    v.playbackRate = this.velocidade();
    const p = this.estado.progressoDe(t.id);
    const mesmaAula = (p?.aula ?? null) === (this.aulaAtual()?.id ?? null);
    if (p && mesmaAula && !p.concluido && p.segundos > 1 && p.segundos < v.duration - 2) v.currentTime = p.segundos;
    v.play().catch(() => {
      // Sem um toque antes, o navegador só deixa o vídeo começar sem som.
      v.muted = true;
      this.mudo.set(true);
      void v.play().catch(() => undefined);
    });
  }

  protected andou(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    this.tempo.set(v.currentTime);
    if (v.buffered.length) this.carregado.set((v.buffered.end(v.buffered.length - 1) / (v.duration || 1)) * 100);
    if (Math.abs(v.currentTime - this.ultimoSalvo) >= 5) this.salvar();
  }

  protected alternar(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    if (v.paused) {
      void v.play();
      this.acenar('play');
    } else {
      v.pause();
      this.acenar('pausa');
    }
  }

  protected pular(segundos: number): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    v.currentTime = Math.min(Math.max(0, v.currentTime + segundos), v.duration || 0);
    this.acenar(segundos < 0 ? 'recuar' : 'avancar');
  }

  protected buscar(segundos: number): void {
    const v = this.video()?.nativeElement;
    if (v) v.currentTime = segundos;
  }

  protected mudarVolume(valor: number): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    v.volume = valor;
    v.muted = valor === 0;
    this.volume.set(valor);
    this.mudo.set(valor === 0);
  }

  protected alternarMudo(): void {
    const v = this.video()?.nativeElement;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.6;
    this.mudo.set(v.muted);
    this.volume.set(v.volume);
  }

  protected mudarVelocidade(valor: number): void {
    const v = this.video()?.nativeElement;
    if (v) v.playbackRate = valor;
    this.velocidade.set(valor);
  }

  protected alternarPainel(qual: Painel): void {
    this.painel.update((atual) => (atual === qual ? null : qual));
  }

  protected alternarTelaCheia(): void {
    if (this.documento.fullscreenElement) void this.documento.exitFullscreen();
    else void (this.host.nativeElement as HTMLElement).requestFullscreen().catch(() => undefined);
  }

  protected relatar(): void {
    this.relatado.set(true);
    setTimeout(() => this.relatado.set(false), 3500);
  }

  /** Voltar: para a página de onde a pessoa veio, ou para os detalhes do título. */
  protected sair(): void {
    if (this.navegou) this.local.back();
    else void this.router.navigate(['/portal-lider'], { queryParams: { t: this.id() } });
  }

  protected acabou(): void {
    this.salvar(true);
    this.fim.set(true);
    if (!this.proximaAula()) return;
    this.contagem.set(8);
    this.relogioDaContagem = setInterval(() => {
      this.contagem.update((n) => n - 1);
      if (this.contagem() <= 0) this.irParaProxima();
    }, 1000);
  }

  protected irParaProxima(): void {
    clearInterval(this.relogioDaContagem);
    const proxima = this.proximaAula();
    if (proxima) void this.router.navigate(['/portal-lider/assistir', this.id()], { queryParams: { aula: proxima.id }, replaceUrl: true });
  }

  protected ficar(): void {
    clearInterval(this.relogioDaContagem);
    this.contagem.set(0);
  }

  protected mexeu(): void {
    this.mostrarControles.set(true);
    clearTimeout(this.calma);
    this.calma = setTimeout(() => this.mostrarControles.set(false), CALMA);
  }

  protected tecla(evento: KeyboardEvent): void {
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    const alvo = evento.target as HTMLElement;
    if (alvo.tagName === 'INPUT' && (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight' || evento.key === 'ArrowUp' || evento.key === 'ArrowDown')) return;
    const v = this.video()?.nativeElement;
    switch (evento.key) {
      case ' ':
      case 'k':
      case 'K':
        if (alvo.tagName === 'BUTTON' || alvo.tagName === 'A') return;
        this.alternar();
        break;
      case 'ArrowLeft':
        this.pular(-10);
        break;
      case 'ArrowRight':
        this.pular(10);
        break;
      case 'ArrowUp':
        if (v) this.mudarVolume(Math.min(1, v.volume + 0.1));
        break;
      case 'ArrowDown':
        if (v) this.mudarVolume(Math.max(0, v.volume - 0.1));
        break;
      case 'm':
      case 'M':
        this.alternarMudo();
        break;
      case 'f':
      case 'F':
        this.alternarTelaCheia();
        break;
      case 'Escape':
        if (this.painel()) this.painel.set(null);
        break;
      default:
        return;
    }
    evento.preventDefault();
    this.mexeu();
  }

  protected nomeDoTitulo(t: Titulo): string {
    return t.nome;
  }

  private acenar(nome: NomeDoIcone): void {
    this.aceno.set({ nome, chave: Date.now() });
  }

  private salvar(acabou = false): void {
    const v = this.video()?.nativeElement;
    const t = this.titulo();
    if (!v || !t || !Number.isFinite(v.duration)) return;
    this.ultimoSalvo = v.currentTime;
    this.estado.salvarProgresso(t.id, this.aulaAtual()?.id ?? null, acabou ? v.duration : v.currentTime, v.duration);
  }
}
