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
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { ateOndeDesce, ultimaNaTela } from '../../compartilhado/rolagem-da-conversa';
import { semMovimento, vibrar } from '../../compartilhado/util';
import { Icone } from '../icone';
import {
  diaDaConversa,
  mesmoDia,
  novasMensagens,
  tempoDoVideo,
} from '../mensagens/regras-das-mensagens';
import type { AtendimentoNaTela, Saindo } from './atendimento-na-tela';
import { AvaliacaoDoAtendimento } from './avaliacao-do-atendimento';
import { BolhaDoSuporte } from './bolha-do-suporte';
import { EsperaNaFila } from './espera-na-fila';
import { FaltaResponder } from './falta-responder';
import { JUNTAS_ATE } from './regras-do-suporte';
import { RostoDaEquipe } from './rosto-da-equipe';
import { SuporteDoPortal } from './suporte-do-portal';
import type { ImagemDaConversa, Mensagem, Situacao } from './tipos-do-suporte';

/** Mais longe do fim do que isto (px), a conversa não puxa a tela: avisa o que chegou. */
const PERTO_DO_FIM = 160;
/** Chegou a vez: por quanto tempo o cartão mostra isso antes de dar lugar à conversa (ms). */
const CHEGOU = 2_600;
const FECHA = 440;
/** O que o cartão do fim já diz enquanto espera a resposta. */
const NO_CARTAO = new Set(['perguntou', 'vai-encerrar']);

interface Linha {
  chave: string;
  em: string;
  m: Mensagem | null;
  s: Saindo | null;
  primeira: boolean;
  ultima: boolean;
  /** Chegou (ou saiu) com a conversa aberta. */
  nova: boolean;
  marca: string | null;
  /** O separador que vem antes dela: "2 mensagens novas". */
  marco: string | null;
}

interface Dia {
  chave: string;
  rotulo: string;
  linhas: Linha[];
}

/**
 * A conversa do atendimento, com tudo o que aconteceu nela e, no fim, o que a pessoa tem para fazer agora: esperar a vez,
 * responder se resolveu ou contar como foi. Acompanha o que chega só quando ela já está no fim.
 */
@Component({
  selector: 'app-fio-do-suporte',
  imports: [
    Icone,
    BolhaDoSuporte,
    RostoDaEquipe,
    EsperaNaFila,
    FaltaResponder,
    AvaliacaoDoAtendimento,
  ],
  templateUrl: './fio-do-suporte.html',
  styleUrls: ['../mensagens/mensagens-base.css', './fio-do-suporte.css'],
})
export class FioDoSuporte {
  protected readonly suporte = inject(SuporteDoPortal);
  private readonly injetor = inject(Injector);
  private readonly saida = inject(DestroyRef);
  private readonly caixa = viewChild.required<ElementRef<HTMLElement>>('caixa');
  private readonly conteudo = viewChild.required<ElementRef<HTMLElement>>('conteudo');

  readonly a = input.required<AtendimentoNaTela>();
  readonly podeContinuar = input(false);
  readonly verImagem = output<ImagemDaConversa>();

  protected readonly novasMensagens = novasMensagens;
  protected readonly estado = computed(() => this.a().estado());
  protected readonly digitando = computed(
    () => this.a().aberto() && this.suporte.digitando().has(this.a().id()),
  );
  /** O que a equipe recebeu junto com a primeira mensagem. */
  protected readonly foiJunto = computed(() => {
    const c = this.estado()?.contexto;
    if (!c) return '';
    const onde = c.onde && c.segundos ? `${c.onde}, em ${tempoDoVideo(c.segundos)}` : c.onde;
    return [onde, c.aparelho].filter(Boolean).join(' · ');
  });

  /** A vez é da pessoa: "Resolveu?" ou "Você ainda está aí?". */
  protected readonly faltaResponder = computed(() => {
    const e = this.estado();
    return e?.situacao === 'conversa' && (e.perguntou || !!e.encerraEm);
  });
  /** Os avisos do fim que o cartão já diz só aparecem na conversa quando ele sai: da primeira escondida até a última. */
  protected readonly noCartao = computed(() => {
    if (!this.faltaResponder()) return null;
    const mensagens = this.a().mensagens();
    let i = mensagens.length;
    while (i > 0 && NO_CARTAO.has(mensagens[i - 1].aviso ?? '')) i--;
    return i < mensagens.length ? { de: mensagens[i].seq, ate: mensagens.at(-1)!.seq } : null;
  });

  private readonly situacao = computed<Situacao | null>(() => this.estado()?.situacao ?? null);
  /** fila: esperando; chegou: alguém assumiu agora mesmo; indo: o cartão fecha. */
  protected readonly espera = signal<'fila' | 'chegou' | 'indo' | null>(null);
  private readonly prazos: ReturnType<typeof setTimeout>[] = [];

  /** A primeira não lida quando a conversa abriu, e quantas eram. */
  private readonly marco = signal<{ seq: number; quantas: number } | null>(null);
  /** Até aqui a conversa desce sozinha: passou pela tela, ou a pessoa quis ir além. */
  private passou = 0;
  protected readonly longe = signal(false);
  protected readonly novas = signal(0);
  private colado = true;
  private pronto = false;
  private quadro = 0;
  /** O que já estava na conversa quando ela abriu (nulo: ainda não veio). */
  private aoAbrir: number | null = null;
  private ultimo = 0;
  private saiam = new Set<string>();

  protected readonly dias = computed<Dia[]>(() => {
    const a = this.a();
    const escondidas = this.noCartao()?.de ?? Infinity;
    const mensagens = a.mensagens().filter((m) => m.seq < escondidas);
    const linhas: Linha[] = [
      ...mensagens.map((m) => ({ ...VAZIA, chave: m.chave, em: m.em, m, s: null })),
      ...a.saindo().map((s) => ({ ...VAZIA, chave: s.chave, em: s.em, m: null, s, nova: true })),
    ];
    const agora = Date.now();
    const marco = this.marco();
    const dias: Dia[] = [];
    linhas.forEach((l, i) => {
      const antes = linhas[i - 1];
      const depois = linhas[i + 1];
      l.primeira = !antes || !juntas(antes, l);
      l.ultima = !depois || !juntas(l, depois);
      if (l.m) l.nova = this.aoAbrir !== null && l.m.seq > this.aoAbrir;
      if (marco && l.m?.seq === marco.seq) {
        l.marco = novasMensagens(marco.quantas);
        l.primeira = true;
      }
      if (antes && mesmoDia(antes.em, l.em)) dias[dias.length - 1].linhas.push(l);
      else dias.push({ chave: l.chave, rotulo: diaDaConversa(l.em, agora), linhas: [l] });
    });
    // "Enviada" e "Lida" só na última fala da conversa, se for da pessoa: nas outras, a resposta já contou.
    const fala = linhas.filter((l) => de(l) !== 'sistema').at(-1);
    if (fala?.m?.de === 'eu' && fala.ultima)
      fala.marca = (this.estado()?.lidaPelaEquipe ?? 0) >= fala.m.seq ? 'Lida' : 'Enviada';
    return dias;
  });

  constructor() {
    let antes: Situacao | null = null;
    effect(() => {
      const agora = this.situacao();
      untracked(() => {
        if (agora === 'conversa' && antes === 'fila') this.chegouAVez();
        else {
          for (const p of this.prazos.splice(0)) clearTimeout(p);
          this.espera.set(agora === 'fila' ? 'fila' : null);
        }
        antes = agora;
      });
    });
    effect(() => {
      const a = this.a();
      const mensagens = a.mensagens();
      const saindo = a.saindo();
      if (a.lido() || saindo.length) untracked(() => this.chegaram(mensagens, saindo));
    });
    effect(() => {
      this.digitando();
      this.espera();
      this.estado();
      untracked(() => this.depoisDeDesenhar(() => this.colado && this.acompanhar()));
    });
    // Voltou para a aba, ou fechou a janela que estava por cima: o que está na tela passa a contar como lido.
    effect(() => {
      if (this.suporte.vendo()) untracked(() => this.depoisDeDesenhar(() => this.contarLidas()));
    });

    afterNextRender(() => {
      this.acompanhar();
      // As imagens, o teclado e os cartões mudam o tamanho: quem estava no fim continua nele.
      const tamanho = new ResizeObserver(() => {
        if (this.colado) this.acompanhar();
        else this.verOndeEsta();
      });
      tamanho.observe(this.caixa().nativeElement);
      tamanho.observe(this.conteudo().nativeElement);
      this.saida.onDestroy(() => tamanho.disconnect());
      this.pronto = true;
      this.rolou();
    });
    this.saida.onDestroy(() => {
      cancelAnimationFrame(this.quadro);
      for (const p of this.prazos) clearTimeout(p);
    });
  }

  private chegouAVez(): void {
    vibrar(20);
    this.espera.set('chegou');
    this.prazos.push(
      setTimeout(() => this.espera.set('indo'), CHEGOU),
      setTimeout(() => this.espera.set(null), CHEGOU + FECHA),
    );
  }

  private chegaram(mensagens: readonly Mensagem[], saindo: readonly Saindo[]): void {
    const primeiraVez = this.aoAbrir === null;
    const mandou = saindo.some((s) => !this.saiam.has(s.chave));
    this.saiam = new Set(saindo.map((s) => s.chave));
    const chegadas = mensagens.filter((m) => m.seq > this.ultimo && m.de !== 'eu');
    this.ultimo = Math.max(this.ultimo, mensagens.at(-1)?.seq ?? 0);
    if (primeiraVez && this.a().lido()) {
      this.aoAbrir = this.ultimo;
      this.separarAsNaoLidas(mensagens);
    } else if (mandou) {
      // Quem escreve volta para o fim, e o separador já cumpriu o papel dele.
      this.marco.set(null);
      this.passou = this.ultimo;
      this.colado = true;
      this.novas.set(0);
    } else if (chegadas.length && !this.suporte.vendo()) {
      // A pessoa espera em outra aba, ou com uma janela por cima: ao voltar, ela vê onde começa o que chegou.
      this.separarAsNaoLidas(mensagens);
    }
    this.depoisDeDesenhar(() => {
      if (this.colado) this.acompanhar();
      this.verOndeEsta();
      this.contarLidas();
    });
  }

  private separarAsNaoLidas(mensagens: readonly Mensagem[]): void {
    const lidas = this.estado()?.lidaPorMim ?? 0;
    const novas = mensagens.filter((m) => m.de === 'equipe' && m.seq > lidas);
    // Uma só já aparece no fim: o separador só ajuda quando há mais.
    this.marco.set(novas.length > 1 ? { seq: novas[0].seq, quantas: novas.length } : null);
  }

  focar(): void {
    this.caixa().nativeElement.focus({ preventScroll: true });
  }

  // ——— A rolagem ———

  protected rolou(): void {
    if (this.quadro) return;
    this.quadro = requestAnimationFrame(() => {
      this.quadro = 0;
      this.verOndeEsta();
      this.contarLidas();
    });
  }

  private verOndeEsta(): void {
    // Parada no começo do que é novo, a conversa continua embaixo: ela não está no fim, e o botão de ir até ele aparece.
    const caixa = this.caixa().nativeElement;
    const falta = ateOndeDesce(caixa, null) - caixa.scrollTop;
    this.colado = falta < 60;
    // Longe do fim, ou com alguma mensagem nova ainda embaixo do que está na tela: o botão diz quantas são.
    const embaixo = this.semVer(ultimaNaTela(caixa)).length;
    this.novas.set(embaixo);
    this.longe.set(falta > PERTO_DO_FIM || embaixo > 0);
  }

  /** Só desce: quem já passou do começo de um cartão (para comentar a nota, por exemplo) fica onde está. */
  private acompanhar(): void {
    const caixa = this.caixa().nativeElement;
    const ate = ateOndeDesce(caixa, this.semVer()[0]?.seq ?? null);
    if (ate > caixa.scrollTop) caixa.scrollTop = ate;
  }

  protected irAoFim(e: MouseEvent): void {
    this.passou = this.ultimo;
    const caixa = this.caixa().nativeElement;
    // Pelo teclado (detail 0): o botão some ao chegar no fim, e o foco segue para a conversa.
    if (!e.detail) this.focar();
    caixa.scrollTo({
      top: ateOndeDesce(caixa, null),
      behavior: semMovimento() ? 'auto' : 'smooth',
    });
  }

  private depoisDeDesenhar(f: () => void): void {
    afterNextRender({ read: f }, { injector: this.injetor });
  }

  // ——— Lidas ———

  /** Conta como lida só a que passou pela tela, com a aba à vista e nada por cima. */
  private contarLidas(): void {
    if (!this.pronto || !this.a().lido() || !this.suporte.vendo()) return;
    const seq = ultimaNaTela(this.caixa().nativeElement);
    if (!seq) return;
    this.passou = Math.max(this.passou, seq);
    this.suporte.leu(this.a(), seq);
  }

  /** As que a equipe mandou e ainda não passaram pela tela. */
  private semVer(ate = 0): Mensagem[] {
    const vista = Math.max(this.estado()?.lidaPorMim ?? 0, this.passou, ate);
    return this.a()
      .mensagens()
      .filter((m) => m.de === 'equipe' && m.seq > vista);
  }
}

const VAZIA = { primeira: true, ultima: true, nova: false, marca: null, marco: null };

const de = (l: Linha): Mensagem['de'] => l.m?.de ?? 'eu';

/** Duas seguidas da mesma pessoa, perto no tempo: ficam juntas, com o nome na primeira e a hora na última. */
function juntas(x: Linha, y: Linha): boolean {
  return (
    de(x) !== 'sistema' &&
    de(x) === de(y) &&
    (de(x) === 'eu' || x.m?.nome === y.m?.nome) &&
    !x.s?.falha &&
    mesmoDia(x.em, y.em) &&
    Math.abs(Date.parse(y.em) - Date.parse(x.em)) < JUNTAS_ATE
  );
}
