import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, input, resource, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { QrSvg } from '../../admin/qr/qr-svg';
import { geometriaCurva } from '../../compartilhado/curva-carreira';
import { modoDaLogo } from '../../compartilhado/logo-no-escuro';
import { variaveisDoTema } from '../../compartilhado/tema-marca';
import { esperar, semMovimento } from '../../compartilhado/util';
import { AoVivo, PalcoApi, Telao } from '../palco-api';
import {
  corDoNivel,
  desenharPontos,
  diagnosticoDaSala,
  FaixaNaSala,
  faixaQueDomina,
  percentuais,
  raioDoPonto,
  tituloDaSala,
  trechoDaFaixa,
} from './sala';

/** A cada quantos milissegundos o telão busca as respostas novas. */
const INTERVALO = 3000;
/** A curva em unidades do desenho (a largura do telão inteiro). */
const LARGURA = 1600;
const ALTURA = 350;
/** Quanto a nuvem de pontos se afasta do traço, para cima e para baixo. */
const BANDA = 30;
/** Os números redondos que a sala comemora no telão quando alcança. */
const MARCOS = [10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000];
/** As faíscas de cada chegada: o ângulo (graus) e até onde vão (unidades do desenho). */
const FAISCAS = Array.from({ length: 10 }, (_, i) => ({ ang: i * 36 + (i % 2) * 9, dist: i % 2 ? 44 : 66 }));

type TipoFase = 'coleta' | 'revelacao' | 'pergunta' | 'diagnostico';

const NOME_CURTO: Record<string, string> = { ASCENSAO: 'Em ascensão', PLATO: 'No platô', TRAVADA: 'Travada' };

const desacelerar = (p: number) => 1 - (1 - p) ** 3;

/** Um papel picado da comemoração: para onde voa (em --u), o giro, o atraso, a cor e o tamanho. */
interface Confete {
  x: number;
  y: number;
  giro: number;
  atraso: number;
  cor: string;
  largura: number;
  altura: number;
}

const CORES_DOS_CONFETES = ['var(--tl-acento)', 'var(--tl-tinta)', '#f6d27a', 'color-mix(in oklab, var(--tl-acento) 55%, #fff)'];

function confetes(): Confete[] {
  return Array.from({ length: 48 }, (_, i) => {
    const angulo = Math.random() * Math.PI * 2;
    const distancia = 14 + Math.random() * 30;
    return {
      x: +(Math.cos(angulo) * distancia).toFixed(2),
      y: +(Math.sin(angulo) * distancia * 0.6 - 5).toFixed(2),
      giro: Math.round((Math.random() - 0.5) * 900),
      atraso: Math.round(Math.random() * 220),
      cor: CORES_DOS_CONFETES[i % CORES_DOS_CONFETES.length],
      largura: +(0.45 + Math.random() * 0.6).toFixed(2),
      altura: +(0.8 + Math.random() * 1.1).toFixed(2),
    };
  });
}

/**
 * O telão do Modo Palco (/telao/{chave}): o que vai no projetor no meio da palestra. Os momentos
 * trocam pelo controle de slides (setas, Page Up/Down) ou pelo teclado: a coleta (QR Code,
 * contador e um ponto solto por pessoa, flutuando: ninguém está no seu lugar ainda), a revelação
 * (cada ponto voa até o seu lugar na curva, ganha a cor da faixa, e vêm os percentuais e a frase
 * sobre a sala), o resultado de cada pergunta e, no fecho, o diagnóstico da sala (o veredito em
 * 10 pessoas, uma constatação por pergunta e o recado para a empresa).
 * Busca as respostas a cada 3 segundos e mantém a tela acesa.
 */
@Component({
  selector: 'app-telao-pagina',
  imports: [DecimalPipe, QrSvg],
  templateUrl: './telao-pagina.html',
  styleUrls: ['./telao-base.css', './telao-cenas.css', './telao-curva.css', './telao-fecho.css', './telao-efeitos.css'],
  host: {
    class: 'tl',
    '[class.tl-revelado]': "tipoDaFase() !== 'coleta'",
    '[class.tl-revelando]': 'revelando()',
    '[class.tl-chegou]': 'chegou()',
    '[class.tl-sem-cursor]': '!controlesVisiveis()',
    '[style]': 'estilo()',
    '(document:keydown)': 'tecla($event)',
    '(document:pointermove)': 'mexeu()',
    '(document:pointerdown)': 'mexeu()',
  },
})
export class TelaoPagina {
  /** Do endereço /telao/{chave}. */
  readonly chave = input.required<string>();

  private readonly api = inject(PalcoApi);
  private readonly titulo = inject(Title);

  protected readonly telao = signal<Telao | null>(null);
  protected readonly falha = signal<'nao-existe' | null>(null);
  protected readonly aoVivo = signal<AoVivo | null>(null);
  protected readonly conexao = signal<'ok' | 'caiu'>('ok');

  protected readonly estilo = computed(() => {
    const tema = this.telao()?.empresa.tema;
    const energia = { '--energia': this.energia().toFixed(3) };
    return tema ? { ...variaveisDoTema(tema), '--tl-destaque': tema.destaqueSobreTinta, ...energia } : energia;
  });

  protected readonly modoEmpresa = resource({
    params: () => this.telao()?.empresa.logo?.url,
    loader: ({ params }) => modoDaLogo(params),
  });
  protected readonly modoApresentador = resource({
    params: () => this.telao()?.apresentador.logo?.url,
    loader: ({ params }) => modoDaLogo(params),
  });

  // Fases -------------------------------------------------------------------
  protected readonly fases = computed(() => [
    'coleta',
    'revelacao',
    ...(this.telao()?.perguntas ?? []).map((_, i) => `pergunta-${i}`),
    'diagnostico',
  ]);
  protected readonly indiceFase = signal(0);
  protected readonly fase = computed(() => this.fases()[Math.min(this.indiceFase(), this.fases().length - 1)]);
  protected readonly tipoDaFase = computed<TipoFase>(() => {
    const fase = this.fase();
    return fase === 'coleta' || fase === 'revelacao' || fase === 'diagnostico' ? fase : 'pergunta';
  });
  /** O fecho: o diagnóstico da sala, com o que chegou até agora. */
  protected readonly diagnostico = computed(() => {
    const telao = this.telao();
    const vivo = this.aoVivo();
    return telao ? diagnosticoDaSala(vivo?.porFaixa ?? {}, telao.perguntas, vivo?.porOpcao ?? {}) : null;
  });
  /**
   * Os primeiros segundos da revelação vindo da coleta: os pontos voam até a curva e ganham cor,
   * e só depois entra a frase (voltando das perguntas, a frase entra na hora).
   */
  protected readonly revelando = signal(false);
  private fimDaRevelacao: ReturnType<typeof setTimeout> | undefined;

  // Números -----------------------------------------------------------------
  protected readonly total = computed(() => this.aoVivo()?.total ?? 0);
  protected readonly aberto = computed(() => this.aoVivo()?.aberto ?? true);
  /** O contador sobe contando quando chega gente. */
  protected readonly totalExibido = signal(0);
  protected readonly ultimoMinuto = computed(() => this.aoVivo()?.ultimoMinuto ?? 0);

  // Os efeitos das chegadas ---------------------------------------------------
  /** Quem acabou de chegar: estoura em faíscas (o estouro sai do desenho depois, para não pesar). */
  protected readonly recentes = signal<ReadonlySet<string>>(new Set());
  /** O "+3" que sobe do contador a cada leva que chega. */
  protected readonly pulo = signal<{ n: number; chave: number } | null>(null);
  protected readonly chavePulo = computed(() => this.pulo()?.chave ?? 0);
  /** O marco redondo que a sala acabou de alcançar (10, 25, 50, 100…): comemoração com confetes. */
  protected readonly marco = signal<{ valor: number; chave: number; confetes: Confete[] } | null>(null);
  /** Um instante de brilho na curva quando chega gente. */
  protected readonly chegou = signal(false);
  /** A sala acende conforme enche: de 0 (vazia) a 1 (umas 300 pessoas). */
  protected readonly energia = computed(() => Math.min(1, Math.log10(this.total() + 1) / Math.log10(301)));
  protected readonly faiscas = FAISCAS;
  /** Todos os ids que o telão já viu (quem não está aqui é novo). */
  private vistos: Set<string> | null = null;
  private totalAnterior = 0;
  private fimDoPulo: ReturnType<typeof setTimeout> | undefined;
  private fimDoBrilho: ReturnType<typeof setTimeout> | undefined;
  private fimDoMarco: ReturnType<typeof setTimeout> | undefined;

  // A curva da sala ----------------------------------------------------------
  protected readonly g = geometriaCurva(LARGURA, ALTURA);
  protected readonly viewBox = `0 0 ${LARGURA} ${ALTURA}`;
  protected readonly raio = computed(() => raioDoPonto(this.total()));
  protected readonly pontos = computed(() => {
    const telao = this.telao();
    const vivo = this.aoVivo();
    return telao && vivo ? desenharPontos(vivo.pontos, telao.faixas, this.g, BANDA, this.raio()) : [];
  });
  /** Quem já estava na sala quando o telão abriu: cai em cascata; quem chega depois cai na hora, com uma onda. */
  private conhecidos: Set<string> | null = null;

  protected readonly faixasNaSala = computed(() => {
    const telao = this.telao();
    if (!telao) return [];
    const quantidades = telao.faixas.map((f) => this.aoVivo()?.porFaixa[f.codigo] ?? 0);
    const pct = percentuais(quantidades);
    return telao.faixas
      .map((f, i) => {
        const trecho = trechoDaFaixa(f);
        const x = this.g.x(trecho.de);
        const largura = this.g.x(trecho.ate) - x;
        const naSala: FaixaNaSala = {
          codigo: f.codigo,
          titulo: f.titulo,
          leitura: f.leitura,
          quantidade: quantidades[i],
          percentual: pct[i],
        };
        return { ...naSala, x, largura, esquerda: (x / LARGURA) * 100, porcento: (largura / LARGURA) * 100 };
      })
      .sort((a, b) => a.x - b.x);
  });
  protected readonly tituloDaSala = computed(() =>
    this.total() === 0 ? 'Ninguém respondeu ainda' : tituloDaSala(this.faixasNaSala()),
  );
  protected readonly legenda = computed(
    () =>
      faixaQueDomina(this.faixasNaSala())?.leitura ??
      'Cada ponto é uma pessoa desta sala, no lugar da curva em que a carreira dela está hoje.',
  );

  protected readonly perguntaAtual = computed(() => {
    const fase = this.fase();
    if (!fase.startsWith('pergunta-')) return null;
    const telao = this.telao();
    const indice = Number(fase.slice('pergunta-'.length));
    const pergunta = telao?.perguntas[indice];
    if (!telao || !pergunta) return null;
    const contagens = pergunta.opcoes.map((o) => this.aoVivo()?.porOpcao[o.id] ?? 0);
    const pct = percentuais(contagens);
    return {
      numero: indice + 1,
      de: telao.perguntas.length,
      dimensao: pergunta.dimensao,
      enunciado: pergunta.enunciado,
      respostas: contagens.reduce((a, b) => a + b, 0),
      opcoes: pergunta.opcoes.map((o, k) => ({
        id: o.id,
        texto: o.texto,
        quantidade: contagens[k],
        percentual: pct[k],
        cor: corDoNivel(o.nivel),
      })),
    };
  });

  // Controles ---------------------------------------------------------------
  protected readonly controlesVisiveis = signal(true);
  private esconder: ReturnType<typeof setTimeout> | undefined;
  private relogio: ReturnType<typeof setInterval> | undefined;
  private buscando = false;
  private quadro = 0;
  private trava: WakeLockSentinel | null = null;
  private ativo = true;

  constructor() {
    effect(() => {
      const chave = this.chave();
      untracked(() => void this.iniciar(chave));
    });
    effect(() => {
      const alvo = this.total();
      untracked(() => this.contar(alvo));
    });

    const reacender = () => {
      if (document.visibilityState === 'visible') void this.manterTelaAcesa();
    };
    document.addEventListener('visibilitychange', reacender);
    inject(DestroyRef).onDestroy(() => {
      this.ativo = false;
      clearInterval(this.relogio);
      clearTimeout(this.fimDaRevelacao);
      clearTimeout(this.fimDoPulo);
      clearTimeout(this.fimDoBrilho);
      clearTimeout(this.fimDoMarco);
      clearTimeout(this.esconder);
      cancelAnimationFrame(this.quadro);
      document.removeEventListener('visibilitychange', reacender);
      void this.trava?.release().catch(() => undefined);
    });
    this.mexeu();
  }

  /** Em cima de cada trecho da curva, o nome curto da faixa. */
  protected nomeCurto(codigo: string, titulo: string): string {
    return NOME_CURTO[codigo] ?? titulo;
  }

  protected entrada(id: string, indice: number): number {
    return this.conhecidos?.has(id) ? Math.min(indice * 7, 1600) : 0;
  }

  protected chegouAgora(id: string): boolean {
    return !!this.conhecidos && !this.conhecidos.has(id);
  }

  protected recente(id: string): boolean {
    return this.recentes().has(id);
  }

  protected proxima() {
    this.irPara(this.indiceFase() + 1);
  }

  protected anterior() {
    this.irPara(this.indiceFase() - 1);
  }

  /** Troca de momento. Da coleta para a revelação, liga a coreografia (a frase espera os pontos). */
  protected irPara(indice: number) {
    const de = this.tipoDaFase();
    this.indiceFase.set(Math.min(Math.max(indice, 0), this.fases().length - 1));
    const daColeta = de === 'coleta' && this.tipoDaFase() === 'revelacao' && !semMovimento();
    clearTimeout(this.fimDaRevelacao);
    this.revelando.set(daColeta);
    if (daColeta) this.fimDaRevelacao = setTimeout(() => this.revelando.set(false), 4200);
  }

  protected telaCheia() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  /** O controle de slides manda setas ou Page Up/Down; o teclado tem atalhos. */
  protected tecla(evento: KeyboardEvent) {
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    switch (evento.key) {
      case 'ArrowRight':
      case 'ArrowDown':
      case 'PageDown':
      case ' ':
      case 'Enter':
        this.proxima();
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
      case 'PageUp':
      case 'Backspace':
        this.anterior();
        break;
      case 'Home':
      case 'c':
      case 'C':
        this.irPara(0);
        break;
      case 'r':
      case 'R':
        this.irPara(1);
        break;
      case 'd':
      case 'D':
      case 'End':
        this.irPara(this.fases().length - 1);
        break;
      case 'f':
      case 'F':
        this.telaCheia();
        break;
      default:
        return;
    }
    evento.preventDefault();
  }

  /** O mouse mexeu: os controles aparecem e somem sozinhos depois de um tempo parado. */
  protected mexeu() {
    this.controlesVisiveis.set(true);
    clearTimeout(this.esconder);
    this.esconder = setTimeout(() => this.controlesVisiveis.set(false), 2800);
  }

  private async iniciar(chave: string) {
    // Sem internet na hora de abrir, tenta de novo até conseguir (o telão fica esperando).
    while (this.ativo) {
      try {
        const telao = await this.api.telao(chave);
        this.telao.set(telao);
        this.titulo.setTitle(`Telão · ${telao.titulo}`);
        break;
      } catch (e) {
        if (e instanceof HttpErrorResponse && e.status === 404) {
          this.falha.set('nao-existe');
          return;
        }
        this.conexao.set('caiu');
        await esperar(4000);
      }
    }
    await this.buscar();
    clearInterval(this.relogio);
    this.relogio = setInterval(() => void this.buscar(), INTERVALO);
    void this.manterTelaAcesa();
  }

  private async buscar() {
    if (this.buscando) return;
    this.buscando = true;
    try {
      const dados = await this.api.aoVivo(this.chave());
      const ids = dados.pontos.map((p) => p.id);
      if (!this.vistos) {
        // Quem já estava na sala quando o telão abriu não é comemorado de novo.
        this.vistos = new Set(ids);
        this.conhecidos = new Set(ids);
      } else {
        const novos = ids.filter((id) => !this.vistos!.has(id));
        novos.forEach((id) => this.vistos!.add(id));
        if (novos.length) this.celebrar(novos, dados.total);
      }
      this.totalAnterior = dados.total;
      this.aoVivo.set(dados);
      this.conexao.set('ok');
    } catch {
      this.conexao.set('caiu');
    } finally {
      this.buscando = false;
    }
  }

  /**
   * Chegou gente: cada ponto novo cai e estoura em faíscas, o contador pula com um "+N", a curva
   * brilha e, ao passar de um número redondo, a sala ganha uma comemoração com confetes.
   */
  private celebrar(novos: string[], total: number) {
    if (semMovimento()) return;
    this.recentes.update((atuais) => new Set([...atuais, ...novos]));
    setTimeout(() => {
      this.recentes.update((atuais) => {
        const restantes = new Set(atuais);
        novos.forEach((id) => restantes.delete(id));
        return restantes;
      });
    }, 2800);

    clearTimeout(this.fimDoPulo);
    this.pulo.set({ n: novos.length, chave: Date.now() });
    this.fimDoPulo = setTimeout(() => this.pulo.set(null), 2400);

    clearTimeout(this.fimDoBrilho);
    this.chegou.set(true);
    this.fimDoBrilho = setTimeout(() => this.chegou.set(false), 1400);

    const marco = [...MARCOS].reverse().find((m) => this.totalAnterior < m && total >= m);
    if (marco && this.tipoDaFase() === 'coleta') {
      clearTimeout(this.fimDoMarco);
      this.marco.set({ valor: marco, chave: Date.now(), confetes: confetes() });
      this.fimDoMarco = setTimeout(() => this.marco.set(null), 5200);
    }
  }

  private contar(alvo: number) {
    const de = this.totalExibido();
    cancelAnimationFrame(this.quadro);
    if (de === alvo || semMovimento()) {
      this.totalExibido.set(alvo);
      return;
    }
    const inicio = performance.now();
    const duracao = 900;
    const passo = (agora: number) => {
      const p = Math.min(1, (agora - inicio) / duracao);
      this.totalExibido.set(Math.round(de + (alvo - de) * desacelerar(p)));
      if (p < 1) this.quadro = requestAnimationFrame(passo);
    };
    this.quadro = requestAnimationFrame(passo);
  }

  /** O computador do evento não apaga a tela no meio da palestra (onde o navegador deixa). */
  private async manterTelaAcesa() {
    try {
      if (this.trava && !this.trava.released) return;
      this.trava = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      /* sem permissão ou sem suporte: segue sem */
    }
  }
}
