import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { telaQueCombina } from '../../compartilhado/util';
import {
  type Aula,
  aulasDe,
  disponivel,
  duracao,
  fotoDaAula,
  qualAula,
  type Titulo,
  umVideoSo,
} from '../catalogo';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { Janela } from '../mensagens/janela';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import {
  comPonto,
  juntarNomes,
  LIMITE_DA_MENSAGEM,
  nomesCurtos,
  PESSOAS_POR_VEZ,
  tempoDoVideo,
} from '../mensagens/regras-das-mensagens';
import type { Item } from '../mensagens/tipos-das-mensagens';
import { paraFora } from './para-fora';
import { ParaQuem } from './para-quem';

const MENSAGENS = '/portal-lider/mensagens';
/** Antes disto, o ponto em que a pessoa está é o começo da aula (segundos). */
const NO_COMECO = 5;
/** Quanto tempo o botão diz "Link copiado" (ms). */
const TEMPO_DO_COPIADO = 2_500;

/**
 * Compartilhar um conteúdo (na janela dele) ou a aula que está na tela (no player): os rostos de quem já conversa com a
 * pessoa e, para o resto do mundo, o link e os outros apps do aparelho. O primeiro contato não leva aula: aqui só aparecem
 * as conversas que já existem. A mesma folha do app (app/src/ui/folha-de-compartilhar.tsx), com os mesmos textos e limites.
 */
@Component({
  selector: 'app-janela-de-compartilhar',
  imports: [NgOptimizedImage, RouterLink, FocoDaFoto, Icone, Janela, ParaQuem],
  templateUrl: './janela-de-compartilhar.html',
  styleUrls: [
    '../mensagens/mensagens-base.css',
    '../mensagens/campos-das-janelas.css',
    './janela-de-compartilhar.css',
  ],
})
export class JanelaDeCompartilhar {
  readonly titulo = input.required<Titulo>();
  /** A aula que está na tela (nula: vai o conteúdo) e o segundo em que ela está (nulo: não há um ponto para mostrar). */
  readonly aula = input<Aula | null>(null);
  readonly segundos = input<number | null>(null);
  /** Verdadeiro: a pessoa foi para outro app, e o vídeo de trás não volta a tocar sozinho. */
  readonly fechou = output<boolean>();

  private readonly mensagens = inject(MensagensDoPortal);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly navegador = this.documento.defaultView!.navigator;
  private readonly janela = viewChild.required(Janela);
  protected readonly limite = LIMITE_DA_MENSAGEM;
  protected saiu = false;

  // ——— O que vai ———

  /** Num conteúdo de um vídeo só, a aula é o próprio conteúdo. */
  protected readonly ehAula = computed(() => !!this.aula() && !umVideoSo(this.titulo()));
  protected readonly temPonto = computed(
    () => !!this.aula() && (this.segundos() ?? 0) >= NO_COMECO,
  );
  protected readonly doPonto = signal(false);
  private readonly desde = computed(() => (this.doPonto() ? this.segundos() : null));
  protected readonly tempo = computed(() => tempoDoVideo(this.segundos() ?? 0));
  protected readonly nome = computed(() =>
    this.ehAula() ? this.aula()!.nome : this.titulo().nome,
  );
  protected readonly foto = computed(() => {
    const [t, aula] = [this.titulo(), this.aula()];
    return aula ? fotoDaAula(t, aula) : `${t.foto}?ar=16:9`;
  });
  protected readonly deOnde = computed(() => {
    const t = this.titulo();
    return this.ehAula() ? `${t.nome}\u00a0· ${qualAula(t, this.aula()!)}` : duracao(t);
  });

  // ——— Para quem ———

  /** A equipe não tem as Mensagens, e o que ainda vai estrear não entra numa conversa: ficam o link e os outros apps. */
  protected readonly comConversas = computed(() => {
    const t = this.titulo();
    return this.mensagens.noCabecalho() && disponivel(t) && aulasDe(t).length > 0;
  });
  private readonly aceitas = computed(() =>
    this.mensagens.conversas().filter((i) => i.situacao === 'aceita' && !!i.pessoa && !i.bloqueada),
  );
  /** A ordem em que estavam ao abrir: uma mensagem que chega agora não troca os rostos de lugar embaixo do dedo. */
  private readonly ordem = linkedSignal<Item[], string[]>({
    source: this.aceitas,
    computation: (itens, antes) => {
      const ja = antes?.value ?? [];
      return [...ja, ...itens.map((i) => i.codigo).filter((c) => !ja.includes(c))];
    },
  });
  /** Nulo enquanto a lista não chega. */
  protected readonly pessoas = computed(() => {
    if (!this.mensagens.carregada()) return null;
    const itens = new Map(this.aceitas().map((i) => [i.codigo, i]));
    return this.ordem().flatMap((codigo) => itens.get(codigo) ?? []);
  });
  /** Por que ainda não dá para mandar numa conversa, e a página que resolve. Nulo: é só escolher com quem. */
  protected readonly falta = computed(() => {
    const a = this.mensagens.ajustes();
    if (!a || !this.mensagens.carregada()) return null;
    if (a.suspensaAte) return { explica: 'As suas mensagens estão pausadas', rota: MENSAGENS };
    if (a.ligadas === null) return { explica: 'Ative as mensagens primeiro', rota: MENSAGENS };
    if (!a.ligadas) return { explica: 'As suas mensagens estão desligadas', rota: MENSAGENS };
    if (!this.aceitas().length)
      return { explica: 'Comece uma conversa primeiro', rota: `${MENSAGENS}/nova` };
    return null;
  });
  protected readonly naoAbriu = computed(
    () => !this.mensagens.carregada() && !!this.mensagens.erro(),
  );
  protected readonly comRostos = computed(
    () => this.comConversas() && !this.falta() && !this.naoAbriu(),
  );

  protected readonly codigos = signal<string[]>([]);
  protected readonly escolhidas = computed(() =>
    this.comRostos() ? (this.pessoas() ?? []).filter((i) => this.codigos().includes(i.codigo)) : [],
  );
  /** O teclado do celular toma metade da tela: enquanto a pessoa digita um nome, só ficam a busca e os rostos. */
  protected readonly procurando = signal(false);
  private readonly telaBaixa = telaQueCombina('(pointer: coarse) and (max-height: 559px)');
  protected readonly soABusca = computed(
    () =>
      this.procurando() &&
      this.comRostos() &&
      (this.telaBaixa() || (this.janela().aVista() ?? 560) < 560),
  );
  private readonly nomes = computed(() => nomesCurtos(this.pessoas() ?? []));
  /** "Renata" ou "3 pessoas". */
  protected readonly quem = computed(() => {
    const e = this.escolhidas();
    return e.length === 1 ? this.nomeDe(e[0]) : `${e.length} pessoas`;
  });

  // ——— O envio ———

  protected readonly texto = signal('');
  protected readonly dica = computed(() =>
    this.escolhidas().length === 1
      ? `Se quiser: por que você lembrou de ${this.quem()}?`
      : 'Se quiser: por que vale a pena ver?',
  );
  protected readonly mandando = signal(false);
  protected readonly falha = signal<string | null>(null);

  // ——— Para fora do portal ———

  protected readonly temOutrosApps = typeof this.navegador.share === 'function';
  protected readonly copiado = signal(false);
  private relogio: ReturnType<typeof setTimeout> | undefined;
  private readonly fora = computed(() =>
    paraFora(this.documento.location.origin, this.titulo(), this.aula(), this.desde()),
  );

  constructor() {
    effect(() => {
      if (this.comConversas()) untracked(() => this.lerAsConversas());
    });
  }

  protected lerAsConversas(): void {
    void this.mensagens.carregar();
  }

  protected comecarEm(noPonto: boolean): void {
    this.doPonto.set(noPonto);
    this.copiado.set(false);
  }

  protected escolher(codigo: string): void {
    const atuais = this.codigos();
    const jaEstava = atuais.includes(codigo);
    if (!jaEstava && this.escolhidas().length >= PESSOAS_POR_VEZ) {
      this.falha.set(`Dá para mandar para até ${PESSOAS_POR_VEZ} pessoas por vez.`);
      return;
    }
    this.falha.set(null);
    this.codigos.set(jaEstava ? atuais.filter((c) => c !== codigo) : [...atuais, codigo]);
  }

  protected async mandar(): Promise<void> {
    const para = this.escolhidas();
    if (this.mandando() || !para.length) return;
    const [aula, desde, texto] = [this.aula(), this.desde(), this.texto().trim()];
    const quem = this.quem();
    this.mandando.set(true);
    this.falha.set(null);
    // Cada conversa recebe a própria mensagem. A falha volta vazia quando o servidor não explicou o motivo.
    const respostas = await Promise.all(
      para.map((i) =>
        this.mensagens.mandar(
          i.codigo,
          {
            tipo: 'trecho',
            conteudo: this.titulo().id,
            ...(aula ? { aula: aula.id } : {}),
            ...(desde ? { segundos: desde } : {}),
            ...(texto ? { texto } : {}),
          },
          '',
        ),
      ),
    );
    this.mandando.set(false);
    const faltam = para.filter((_, n) => respostas[n] !== null);
    if (faltam.length) {
      // Quem já recebeu sai da escolha: tentar de novo é só para quem faltou.
      this.codigos.set(faltam.map((i) => i.codigo));
      this.falha.set(
        this.oQueHouve(
          para.filter((i) => !faltam.includes(i)),
          faltam,
          respostas.find((r) => r),
        ),
      );
      return;
    }
    const oQue = this.ehAula() ? 'Aula enviada' : 'Conteúdo enviado';
    const destino = para.length === 1 ? [MENSAGENS, para[0].codigo] : [MENSAGENS];
    this.mensagens.dizer(comPonto(`${oQue} para ${quem}`), {
      nome: 'Ver',
      fazer: () => void this.router.navigate(destino),
    });
    this.janela().fechar();
  }

  private oQueHouve(foram: Item[], faltam: Item[], motivo: string | null | undefined): string {
    const nomes = (itens: Item[]) => juntarNomes(itens.map((i) => this.nomeDe(i)));
    if (!foram.length)
      return motivo || 'Não deu para mandar agora. Confira a internet e tente de novo.';
    const resto = `Para ${nomes(faltam)} não deu agora. Confira a internet e tente de novo.`;
    return `${comPonto(`Enviado para ${nomes(foram)}`)} ${motivo || resto}`;
  }

  private nomeDe(i: Item): string {
    return this.nomes().get(i.codigo) ?? i.nome;
  }

  protected async copiar(): Promise<void> {
    const { url } = this.fora();
    this.falha.set(null);
    try {
      await this.navegador.clipboard.writeText(url);
    } catch {
      this.falha.set(`O navegador não deixou copiar. O link é ${url}`);
      return;
    }
    this.copiado.set(true);
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => this.copiado.set(false), TEMPO_DO_COPIADO);
  }

  /** O compartilhar do aparelho. Quem desiste dele continua nesta janela. */
  protected async irParaOutroApp(): Promise<void> {
    this.falha.set(null);
    try {
      await this.navegador.share(this.fora());
    } catch (e) {
      if ((e as Error | null)?.name !== 'AbortError')
        this.falha.set('Não deu para abrir os outros apps. Copie o link e cole onde quiser.');
      return;
    }
    this.saiu = true;
    this.janela().fechar();
  }
}
