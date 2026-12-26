import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { ateOndeDesce, ultimaNaTela } from '../../compartilhado/rolagem-da-conversa';
import { Icone } from '../icone';
import { Bolha, type EstadoDaMensagem } from './bolha';
import { ComecoDaConversa } from './comeco-da-conversa';
import { type ConversaNaTela, MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import {
  dataDoDia,
  diaDaConversa,
  diaLocal,
  JUNTAS_ATE,
  mesmoDia,
  novasMensagens,
} from './regras-das-mensagens';
import type { NaTela } from './tipos-das-mensagens';

/** Até aqui do fim (px), a conversa acompanha o que chega; mais longe, ela fica parada e avisa. */
const PERTO_DO_FIM = 200;
/** Com menos que isto de conversa para cima (px), as mensagens de antes já começam a vir. */
const PERTO_DO_COMECO = 900;
/** Quanto de conversa aparece acima da mensagem procurada (px). */
const RESPIRO = 84;
const TEMPO_DO_DESTAQUE = 2_600;
/** Por quanto tempo (ms) o dia continua no alto depois que a rolagem para, para não tapar a mensagem de baixo. */
const TEMPO_DO_DIA = 1_300;

interface LinhaDoFio {
  m: NaTela;
  primeira: boolean;
  ultima: boolean;
  estado: EstadoDaMensagem;
  /** O separador das não lidas vem antes dela. */
  marco: boolean;
  /** Chegou (ou saiu) com a conversa aberta. */
  chegou: boolean;
}

interface DiaDoFio {
  chave: string;
  rotulo: string;
  linhas: LinhaDoFio[];
}

/**
 * As mensagens da conversa, a mais antiga em cima. Abre na primeira não lida, com o separador; acompanha o que chega só
 * quando a pessoa já está no fim; e, com ela lendo o que ficou para trás, avisa sem puxar a tela. As de antes chegam
 * enquanto ela sobe, sem pular. As setas andam de mensagem em mensagem.
 */
@Component({
  selector: 'app-fio-da-conversa',
  imports: [RouterLink, Icone, Bolha, ComecoDaConversa],
  templateUrl: './fio-da-conversa.html',
  styleUrls: ['./mensagens-base.css', './fio-da-conversa.css'],
})
export class FioDaConversa {
  /** Com quem é a conversa, no alto dela: só quando a coluna da pessoa não está à vista. */
  readonly apresentar = input(false);
  /** A leitura da abertura ainda está no caminho: a conversa aparece com o que já havia na memória. */
  readonly abrindo = input(false);

  protected readonly mesa = inject(MesaDaConversa);
  protected readonly mensagens = inject(MensagensDoPortal);
  private readonly injector = inject(Injector);
  private readonly saida = inject(DestroyRef);
  private readonly caixa = viewChild.required<ElementRef<HTMLElement>>('caixa');
  private readonly conteudo = viewChild.required<ElementRef<HTMLElement>>('conteudo');

  protected readonly novasMensagens = novasMensagens;
  protected readonly conversa = this.mesa.conversa;
  private readonly todas = computed<NaTela[]>(() => {
    const c = this.conversa();
    return c ? [...c.mensagens, ...c.saindo] : [];
  });

  /** A primeira não lida, com quantas eram quando a conversa abriu. */
  protected readonly marco = signal<{ seq: number; quantas: number } | null>(null);
  /** Até aqui a conversa desce sozinha: passou pela tela, ou a pessoa quis ir além. */
  private passou = 0;
  protected readonly longe = signal(false);
  protected readonly novas = signal(0);
  protected readonly lendoAntes = signal(false);
  protected readonly falhaDeAntes = signal(false);
  protected readonly destacada = signal<number | null>(null);
  /** O dia que está grudado no alto, por cima das mensagens: só aparece enquanto a pessoa rola. */
  protected readonly preso = signal<string | null>(null);
  protected readonly rolando = signal(false);
  /** A mensagem que recebe o Tab (as setas mudam). */
  private readonly escolhida = signal<string | null>(null);
  protected readonly comTab = computed(() => {
    const lista = this.todas();
    const e = this.escolhida();
    return e && lista.some((m) => m.chave === e) ? e : (lista[lista.length - 1]?.chave ?? null);
  });
  protected readonly digitando = computed(() => this.mensagens.digitando().has(this.mesa.codigo()));
  /** A aba está em foco, e nada tapa as mensagens. */
  private readonly vendo = computed(() => this.mensagens.emFoco() && !this.mesa.coberta());

  private colado = true;
  /** A caminho de uma mensagem: o que passa pela tela até lá não foi lido, e a conversa não acompanha o que chega. */
  private indo = false;
  private pronto = false;
  private quadro = 0;
  private relogioDoDestaque: ReturnType<typeof setTimeout> | undefined;
  private relogioDoDia: ReturnType<typeof setTimeout> | undefined;
  /** O que já estava na conversa quando ela abriu, e o que já foi contado. */
  private readonly aoAbrir: number;
  private ultimo: number;
  /** As que chegarem agora vieram na leitura da abertura: já esperavam pela pessoa. */
  private esperavam = false;
  /** Quando a pessoa escreveu a última daqui. As que não saíram da outra vez voltam com a hora de antes. */
  private escreveuEm = Date.now();
  /** As que estão saindo: a conversa já foi ao fim quando elas foram escritas. */
  private saindo = new Set<string>();

  private readonly hoje = computed(() => diaLocal(this.mensagens.agora()));

  protected readonly dias = computed<DiaDoFio[]>(() => {
    const lista = this.todas();
    const agora = dataDoDia(this.hoje()).getTime();
    const marco = this.marco()?.seq;
    const estados = this.estados(lista);
    const dias: DiaDoFio[] = [];
    // O dia é a chave do grupo: as mensagens mais antigas entram nele sem refazer o que já está na tela.
    const usados = new Set<string>();
    lista.forEach((m, i) => {
      const antes = lista[i - 1];
      const depois = lista[i + 1];
      const comAntes = !!antes && this.juntas(antes, m, marco);
      const comDepois = !!depois && this.juntas(m, depois, marco);
      const linha: LinhaDoFio = {
        m,
        primeira: !comAntes,
        ultima: !comDepois,
        estado: estados.get(m.chave) ?? null,
        marco: m.seq === marco,
        chegou: m.seq > this.aoAbrir,
      };
      // Uma que ainda não saiu pode ser mais velha do que a última que chegou: fica no último dia, onde está na tela.
      const noMesmoDia = !!antes && (mesmoDia(antes.em, m.em) || (!!m.envio && m.em < antes.em));
      if (noMesmoDia) dias[dias.length - 1].linhas.push(linha);
      else {
        const dia = diaLocal(Date.parse(m.em));
        dias.push({
          chave: usados.has(dia) ? dia + m.chave : dia,
          rotulo: diaDaConversa(m.em, agora),
          linhas: [linha],
        });
        usados.add(dia);
      }
    });
    return dias;
  });

  constructor() {
    const c = this.conversa()!;
    this.aoAbrir = this.ultimo = c.mensagens[c.mensagens.length - 1]?.seq ?? 0;
    const naoLidas =
      c.situacao === 'aceita'
        ? c.mensagens.filter((m) => !m.minha && !m.apagada && m.seq > c.lidaAte)
        : [];
    if (naoLidas.length) this.marco.set({ seq: naoLidas[0].seq, quantas: naoLidas.length });

    effect(() => {
      const atual = this.conversa();
      const abrindo = this.abrindo();
      untracked(() => {
        if (atual) this.chegaram(atual);
        this.esperavam = abrindo;
      });
    });
    effect(() => {
      this.digitando();
      untracked(() => this.depoisDeDesenhar(() => this.colado && this.acompanhar()));
    });
    // Voltou para a aba, ou o que tapava a conversa fechou: o que está na tela passa a contar como lido.
    effect(() => {
      if (this.vendo()) untracked(() => this.depoisDeDesenhar(() => this.marcarLidas()));
    });
    effect(() => {
      const d = this.mesa.destino();
      if (d) untracked(() => void this.pular(d.seq, d.focar));
    });

    afterNextRender(() => {
      const caixa = this.caixa().nativeElement;
      this.acompanhar();
      // As imagens, o teclado e a janela mudam o tamanho: quem estava no fim continua nele.
      const tamanho = new ResizeObserver(() => this.colado && this.acompanhar());
      tamanho.observe(caixa);
      tamanho.observe(this.conteudo().nativeElement);
      this.saida.onDestroy(() => tamanho.disconnect());
      this.pronto = true;
      this.rolou();
    });
    this.saida.onDestroy(() => {
      cancelAnimationFrame(this.quadro);
      clearTimeout(this.relogioDoDestaque);
      clearTimeout(this.relogioDoDia);
    });
  }

  // ——— Os grupos e o que a hora conta ———

  /** Duas seguidas da mesma pessoa, perto no tempo: ficam juntas, com a hora só na última. */
  private juntas(a: NaTela, b: NaTela, marco: number | undefined): boolean {
    return (
      a.minha === b.minha &&
      a.envio !== 'falhou' &&
      b.seq !== marco &&
      !a.alerta &&
      mesmoDia(a.em, b.em) &&
      Date.parse(b.em) - Date.parse(a.em) < JUNTAS_ATE
    );
  }

  /** "Enviada" e "Lida" só na última da conversa, se for sua: nas outras, a resposta já contou. */
  private estados(lista: NaTela[]): Map<string, EstadoDaMensagem> {
    const estados = new Map<string, EstadoDaMensagem>();
    for (const m of lista) if (m.envio) estados.set(m.chave, m.envio);
    const ultima = lista[lista.length - 1];
    if (ultima?.minha && !ultima.envio && !ultima.apagada) {
      const lida = this.conversa()?.lidaPelaOutra;
      estados.set(ultima.chave, lida && ultima.seq <= lida ? 'lida' : 'enviada');
    }
    return estados;
  }

  // ——— O que chega ———

  private chegaram({ mensagens, saindo, lidaAte }: ConversaNaTela): void {
    const escrita = Math.max(0, ...saindo.map((m) => Date.parse(m.em)));
    const mandou = escrita > this.escreveuEm;
    if (mandou) {
      this.escreveuEm = escrita;
      this.desistirDeIr();
    }
    const chegadas = mensagens.filter((m) => m.seq > this.ultimo);
    this.ultimo = Math.max(this.ultimo, mensagens[mensagens.length - 1]?.seq ?? 0);
    const dela = chegadas.filter((m) => !m.minha && !m.apagada);
    const deOutroAparelho = chegadas.some((m) => m.minha && !this.saindo.has(m.chave));
    this.saindo = new Set(saindo.map((m) => m.chave));
    const parada = this.esperavam || this.indo || this.longe();
    if (mandou || (deOutroAparelho && !parada)) {
      // Quem escreve volta para o fim, e o separador já cumpriu o papel dele.
      this.marco.set(null);
      this.passou = this.ultimo;
      this.colado = true;
      this.novas.set(0);
      this.depoisDeDesenhar(() => this.acompanhar());
      return;
    }
    if (!dela.length) return;
    const porLer = dela.filter((m) => m.seq > lidaAte);
    const marco = this.marco();
    // O separador ainda não passou pela tela: ele conta também as que chegaram agora.
    if (marco && marco.seq > this.passou)
      this.marco.set({ ...marco, quantas: marco.quantas + dela.length });
    else if (porLer.length && (this.esperavam || !this.vendo()))
      this.marco.set({ seq: porLer[0].seq, quantas: porLer.length });
    const ultima = dela[dela.length - 1];
    this.mensagens.anunciar(
      this.mesa.vista(ultima)
        ? `${this.mesa.nome()}: ${this.mesa.descricaoDe(ultima)}`
        : `${this.mesa.nome()} mandou uma mensagem que pode ofender.`,
    );
    this.depoisDeDesenhar(() => {
      if (this.colado) this.acompanhar();
      // Parada no começo do que é novo, a conversa continua embaixo: ela não está no fim, e o botão de ir até ele aparece.
      const falta = this.faltaParaOFim();
      this.colado &&= falta < 80;
      this.contarNovas(falta);
      this.marcarLidas();
    });
  }

  // ——— A rolagem ———

  protected rolou(): void {
    if (this.quadro) return;
    this.quadro = requestAnimationFrame(() => {
      this.quadro = 0;
      const falta = this.faltaParaOFim();
      this.colado = falta < 80 && !this.indo;
      this.contarNovas(falta);
      if (this.caixa().nativeElement.scrollTop < PERTO_DO_COMECO) void this.lerAntes();
      this.verODia();
      this.marcarLidas();
    });
  }

  private verODia(): void {
    const caixa = this.caixa().nativeElement;
    const alto = caixa.getBoundingClientRect().top;
    const secoes = [...caixa.querySelectorAll<HTMLElement>('section')];
    const onde = secoes.findIndex((s) => {
      const r = s.getBoundingClientRect();
      return r.top < alto && r.bottom > alto;
    });
    this.preso.set(this.dias()[onde]?.chave ?? null);
    this.rolando.set(true);
    clearTimeout(this.relogioDoDia);
    this.relogioDoDia = setTimeout(() => this.rolando.set(false), TEMPO_DO_DIA);
  }

  protected irAoFim(): void {
    this.desistirDeIr();
    this.passou = this.ultimo;
    const caixa = this.caixa().nativeElement;
    // De muito longe, o passeio seria longo demais: chega perto e termina rolando.
    const perto = caixa.scrollHeight - caixa.clientHeight * 2.5;
    if (caixa.scrollTop < perto) caixa.scrollTop = perto;
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    caixa.scrollTo({ top: caixa.scrollHeight, behavior: parado ? 'auto' : 'smooth' });
  }

  private faltaParaOFim(): number {
    const c = this.caixa().nativeElement;
    return c.scrollHeight - c.scrollTop - c.clientHeight;
  }

  private acompanhar(): void {
    const caixa = this.caixa().nativeElement;
    caixa.scrollTop = ateOndeDesce(caixa, this.semVer()[0]?.seq ?? null);
  }

  private depoisDeDesenhar(f: () => void): void {
    afterNextRender({ read: f }, { injector: this.injector });
  }

  /** As mensagens de antes entram em cima, e a que a pessoa estava lendo não sai do lugar. */
  protected async lerAntes(): Promise<void> {
    if (this.lendoAntes() || !this.pronto || !this.conversa()?.temAntes || this.falhaDeAntes())
      return;
    this.lendoAntes.set(true);
    const falha = await this.mensagens.lerAntes(this.mesa.codigo());
    // Saiu da conversa enquanto as de antes vinham.
    if (this.saida.destroyed) return;
    this.falhaDeAntes.set(!!falha);
    this.semSairDoLugar();
    this.lendoAntes.set(false);
    // Mensagens curtas: a página que veio pode não encher a tela.
    this.depoisDeDesenhar(() => this.rolou());
  }

  protected tentarAntes(): void {
    this.falhaDeAntes.set(false);
    void this.lerAntes();
  }

  private semSairDoLugar(): void {
    const caixa = this.caixa().nativeElement;
    const doFim = caixa.scrollHeight - caixa.scrollTop;
    this.depoisDeDesenhar(() => (caixa.scrollTop = caixa.scrollHeight - doFim));
  }

  // ——— Lidas ———

  /** Conta como lida só a que passou pela tela, com a aba à vista e em foco. */
  private marcarLidas(): void {
    const c = this.conversa();
    if (!this.pronto || this.indo || !c || c.situacao !== 'aceita' || !this.vendo()) return;
    const ate = ultimaNaTela(this.caixa().nativeElement);
    if (!ate) return;
    this.passou = Math.max(this.passou, ate);
    void this.mensagens.ler(this.mesa.codigo(), ate);
  }

  /** O botão de ir ao fim: longe dele, ou com alguma mensagem nova ainda embaixo do que está na tela. Ele diz quantas são. */
  private contarNovas(falta: number): void {
    const embaixo = this.semVer(ultimaNaTela(this.caixa().nativeElement)).length;
    this.novas.set(embaixo);
    this.longe.set(falta > PERTO_DO_FIM || embaixo > 0);
  }

  /** As que a outra pessoa mandou e ainda não passaram pela tela. */
  private semVer(ate = 0): NaTela[] {
    const c = this.conversa();
    if (c?.situacao !== 'aceita') return [];
    const vista = Math.max(c.lidaAte, this.passou, ate);
    return c.mensagens.filter((m) => !m.minha && !m.apagada && m.seq > vista);
  }

  // ——— Ir até uma mensagem ———

  /** A pessoa foi para outro lugar enquanto a mensagem pedida ainda vinha. */
  private desistirDeIr(): void {
    this.indo = false;
    this.mesa.destino.set(null);
  }

  private async pular(seq: number, focar: boolean): Promise<void> {
    this.colado = false;
    this.indo = true;
    let falha: string | null = null;
    if (!this.conversa()?.mensagens.some((m) => m.seq === seq)) {
      this.lendoAntes.set(true);
      falha = await this.mensagens.lerAte(this.mesa.codigo(), seq);
      if (this.saida.destroyed) return;
      this.lendoAntes.set(false);
      if (!falha) this.falhaDeAntes.set(false);
      // Enquanto as de antes vinham, a pessoa pediu para ir a outro lugar.
      if (this.mesa.destino()?.seq !== seq) return;
    }
    const c = this.conversa();
    const chave = c?.mensagens.find((m) => m.seq === seq)?.chave;
    if (!c || !chave) {
      // Fica onde estava, e a conversa volta a acompanhar o que chega.
      this.indo = false;
      this.rolou();
      this.mensagens.dizer(falha ?? 'Esta mensagem não está mais aqui.');
      return;
    }
    this.escolhida.set(chave);
    this.destacada.set(null);
    this.depoisDeDesenhar(() => {
      this.colado = this.indo = false;
      const caixa = this.caixa().nativeElement;
      const linha = caixa.querySelector<HTMLElement>(`[data-seq="${seq}"]`);
      if (!linha) return;
      const r = linha.getBoundingClientRect();
      const folga = Math.max(RESPIRO, (caixa.clientHeight - r.height) / 2);
      caixa.scrollTop += r.top - caixa.getBoundingClientRect().top - folga;
      if (focar) linha.focus({ preventScroll: true });
      this.destacada.set(seq);
      clearTimeout(this.relogioDoDestaque);
      this.relogioDoDestaque = setTimeout(() => this.destacada.set(null), TEMPO_DO_DESTAQUE);
      this.rolou();
    });
  }

  // ——— O teclado ———

  protected tecla(e: KeyboardEvent): void {
    const alvo = e.target as HTMLElement;
    const linha = alvo.closest<HTMLElement>('app-bolha');
    if (!linha) return;
    if (alvo !== linha) {
      // De dentro de uma mensagem (um link, um botão), o Esc volta para ela.
      if (e.key === 'Escape') {
        e.preventDefault();
        linha.focus();
      }
      return;
    }
    const linhas = [...this.caixa().nativeElement.querySelectorAll<HTMLElement>('app-bolha')];
    const onde = linhas.indexOf(linha);
    const para: Record<string, number> = {
      ArrowUp: onde - 1,
      ArrowDown: onde + 1,
      Home: 0,
      End: linhas.length - 1,
    };
    if (e.key in para) {
      e.preventDefault();
      const outra = linhas[para[e.key]];
      if (outra) this.focar(outra);
      else if (e.key === 'ArrowDown') this.mesa.escrever();
    } else if (e.key === 'Enter' || e.key === ' ' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      const m = this.todas().find((x) => x.chave === linha.dataset['chave']);
      if (m && !m.envio && !m.apagada)
        this.mesa.menu.set({
          mensagem: m,
          ancora: linha.querySelector<HTMLElement>('.corpo') ?? linha,
        });
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.mesa.escrever();
    }
  }

  private focar(linha: HTMLElement): void {
    this.escolhida.set(linha.dataset['chave'] ?? null);
    linha.focus({ preventScroll: true });
    linha.scrollIntoView({ block: 'nearest' });
  }

  protected entrou(chave: string): void {
    this.escolhida.set(chave);
  }
}
