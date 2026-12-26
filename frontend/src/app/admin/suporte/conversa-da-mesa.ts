import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { contagem } from '../../compartilhado/contagem';
import { arquivoSolto } from '../../compartilhado/reduzir-imagem';
import { ateOndeDesce, ultimaNaTela } from '../../compartilhado/rolagem-da-conversa';
import { semMovimento } from '../../compartilhado/util';
import { Icone } from '../../portal/icone';
import { novasMensagens } from '../../portal/mensagens/regras-das-mensagens';
import { BolhaDaMesa } from './bolha-da-mesa';
import { CentralDoSuporte } from './central-do-suporte';
import {
  asHoras,
  desde,
  emDias,
  hora,
  parouDeResponder,
  prazoParaEscrever,
  primeiroNome,
  quantoTempo,
} from './contas-do-suporte';
import type { ConversaAberta, MensagemSaindo } from './conversa-aberta';
import { Copiar } from './copiar';
import { AvaliacaoNaMesa, Imagem, LIMITES, MensagemNaMesa, Resolveu } from './dados-do-suporte';
import { seOFocoSumir } from './foco';
import { JanelaDaCentral } from './janela-da-central';
import { JanelaDeEncerrar } from './janela-de-encerrar';
import { JanelaDePassar } from './janela-de-passar';
import { JanelaDoRegistro } from './janela-do-registro';
import { MenuSuspenso } from './menu-suspenso';
import { Responder } from './responder';
import { Rosto } from './rosto';
import { type ComoEncerrar, SuporteApi } from './suporte-api';

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;
/** Mais perto do fim do que isto (px), o que chega leva a conversa junto. */
const PERTO = 60;
/** Faltando isto para a conversa voltar para a fila, o aviso fica mais forte (ms). */
const QUASE_VOLTANDO = 3 * MINUTO;

export const RESOLVEU: Record<Resolveu, string> = {
  sim: 'Problema resolvido',
  'em-parte': 'Resolvido em parte',
  nao: 'Problema não resolvido',
};

/** O que a faixa em cima do campo conta sobre o tempo desta conversa. */
type Faixa =
  | { tipo: 'encerrando'; falta: string | null; as: string }
  | { tipo: 'silencio'; ha: string; pode: boolean }
  | { tipo: 'recado'; encerraEm: string | null }
  | { tipo: 'escreva'; ate: string; quase: boolean };

/**
 * Um atendimento aberto: a conversa inteira, com as notas da equipe no lugar em que foram escritas, e o que dá para fazer com ela
 * conforme a situação (na fila, comigo, com outra pessoa, encerrada).
 */
@Component({
  selector: 'app-conversa-da-mesa',
  imports: [
    BolhaDaMesa,
    Copiar,
    Icone,
    JanelaDaCentral,
    JanelaDeEncerrar,
    JanelaDePassar,
    JanelaDoRegistro,
    MenuSuspenso,
    Responder,
    Rosto,
  ],
  host: {
    '[class.soltando]': 'soltando()',
    '(dragover)': 'arrastou($event)',
    '(dragleave)': 'saiuArrastando($event)',
    '(drop)': 'soltou($event)',
  },
  styleUrls: [
    './suporte.css',
    './menu-suspenso.css',
    './conversa-da-mesa.css',
    './conversa-encerrada.css',
  ],
  templateUrl: './conversa-da-mesa.html',
})
export class ConversaDaMesa {
  protected readonly central = inject(CentralDoSuporte);
  private readonly api = inject(SuporteApi);
  private readonly seOFocoSumir = seOFocoSumir();

  readonly conversa = input.required<ConversaAberta>();
  /** O nome do lugar para onde o botão de voltar leva (nulo: sem botão). */
  readonly voltarPara = input<string | null>(null);
  /** A ficha do líder não está ao lado: o cabeçalho mostra o botão dela. */
  readonly comBotaoDaFicha = input(false);
  /** A ficha está por cima da conversa. */
  readonly coberta = input(false);
  readonly voltar = output();
  readonly abrirFicha = output();

  protected readonly dados = computed(() => this.conversa().dados());
  protected readonly resumo = computed(() => this.dados()?.resumo ?? null);
  protected readonly nome = computed(() => primeiroNome(this.resumo()?.nome ?? ''));
  protected readonly fazendo = computed(() => this.conversa().fazendo());
  protected readonly falha = computed(() => this.conversa().naoDeu());
  /** A pessoa excluiu a conta: os textos e as imagens saíram, e ficaram só os passos do atendimento. */
  protected readonly apagado = computed(() => !!this.dados()?.detalhes.apagadoEm);
  protected readonly janela = linkedSignal<
    ConversaAberta,
    'encerrar' | 'passar' | 'registro' | 'assumir' | null
  >({ source: this.conversa, computation: () => null });
  protected readonly comoEncerrar = signal<ComoEncerrar>('resolvido');
  protected readonly imagemAberta = linkedSignal<ConversaAberta, Imagem | null>({
    source: this.conversa,
    computation: () => null,
  });

  /** Muda à meia-noite, quando "Hoje" vira "Ontem". */
  private readonly hoje = computed(() => new Date(this.central.relogio()).toDateString());
  protected readonly dias = computed(() => {
    this.hoje();
    const mensagens = this.conversa().mensagens();
    const agora = untracked(this.central.relogio);
    if (this.apagado()) {
      return emDias(
        mensagens.filter((m) => m.de === 'sistema'),
        [],
        agora,
      );
    }
    return emDias(mensagens, this.dados()?.notas ?? [], agora);
  });
  protected readonly escrevendo = computed(() => this.central.quemDigita().has(this.conversa().id));
  /** A última mensagem da equipe leva "Lida" ou "Enviada". */
  protected readonly marcada = computed(() => {
    const d = this.dados();
    if (!d || d.resumo.situacao === 'fila') return null;
    const ultima = [...this.conversa().mensagens()].reverse().find((m) => m.de === 'equipe');
    if (!ultima) return null;
    return { seq: ultima.seq, texto: ultima.seq <= d.detalhes.lidaPeloLider ? 'Lida' : 'Enviada' };
  });
  /** Só para o leitor de tela: o que o líder escreveu com esta conversa aberta. */
  protected readonly falou = linkedSignal<ConversaAberta, string>({
    source: this.conversa,
    computation: () => '',
  });

  protected readonly podeReabrir = computed(() => {
    const fim = this.dados()?.detalhes.encerradoEm;
    return (
      !!fim &&
      !this.apagado() &&
      this.central.relogio() - Date.parse(fim) < LIMITES.reabrirDias * DIA
    );
  });
  /** Quem deixou recado responde quando voltar; e quem foi avisado da hora tem até ela. */
  protected readonly podePorInatividade = computed(() => {
    const r = this.resumo();
    const agora = this.central.relogio();
    if (!r || r.recado || (r.encerraEm && Date.parse(r.encerraEm) > agora)) return false;
    return parouDeResponder(r, this.central.mesa()?.prazos.podeEncerrarEm ?? 10, agora);
  });

  protected readonly faixa = computed<Faixa | null>(
    () => {
      const d = this.dados();
      if (!d || !this.conversa().minha()) return null;
      const agora = this.central.relogio();
      const { encerraEm, silencioDesde: calado, recado } = d.resumo;
      if (encerraEm) {
        return { tipo: 'encerrando', falta: contagem(encerraEm, agora), as: asHoras(encerraEm) };
      }
      const prazos = this.central.mesa()?.prazos;
      if (calado && parouDeResponder(d.resumo, prazos?.lembrarEm ?? 5, agora)) {
        if (recado) {
          const sozinha = prazos?.encerraSozinhoEm;
          return { tipo: 'recado', encerraEm: sozinha ? quantoTempo(sozinha * MINUTO) : null };
        }
        return {
          tipo: 'silencio',
          ha: quantoTempo(desde(calado, agora)),
          pode: this.podePorInatividade(),
        };
      }
      const ate = prazoParaEscrever(this.conversa().mensagens(), d.resumo.esperandoDesde);
      if (ate !== null && !this.conversa().enviando()) {
        return { tipo: 'escreva', ate: asHoras(ate), quase: ate - agora < QUASE_VOLTANDO };
      }
      return null;
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  /** A faixa para o leitor de tela: a contagem não é lida a cada segundo. */
  protected readonly faixaFalada = computed(() => {
    const f = this.faixa();
    const nome = this.nome();
    switch (f?.tipo) {
      case 'encerrando':
        return `Sem a resposta de ${nome}, a conversa encerra ${f.as}.`;
      case 'silencio':
        return `${nome} parou de responder.`;
      case 'escreva':
        return `${nome} espera a sua resposta. Sem ela, a conversa volta para a fila ${f.ate}.`;
      default:
        return '';
    }
  });

  // ——— A rolagem ———

  private readonly fio = viewChild<ElementRef<HTMLElement>>('fio');
  private readonly trilho = viewChild<ElementRef<HTMLElement>>('trilho');
  private readonly responder = viewChild(Responder);
  protected readonly novasMensagens = novasMensagens;
  /** Quantas o líder mandou e ainda estão embaixo do que está na tela: é o que diz o botão de ir ao fim. */
  protected readonly novas = signal(0);
  /** A primeira que chegou sem a pessoa ver, e quantas eram: o separador fica em cima dela. */
  protected readonly marco = signal<{ seq: number; quantas: number } | null>(null);
  /** No fim da conversa: o que chega a leva junto. */
  private colada = true;
  private mostrada: ConversaAberta | null = null;
  /** O que aconteceu com a conversa fora da tela ainda está chegando. */
  private vindo = false;
  /** A última que a tela já tem. */
  private ultima = 0;
  /** Até aqui a conversa desce sozinha: passou pela tela, ou a pessoa quis ir além. */
  private passou = 0;
  private quadro = 0;

  constructor() {
    effect(() => {
      const coberta = this.coberta() || this.janela() !== null || this.imagemAberta() !== null;
      this.central.coberta.set(coberta);
    });
    // O que não deu certo já foi visto: ao voltar para esta conversa, não aparece de novo.
    effect((onCleanup) => {
      const c = this.conversa();
      onCleanup(() => c.naoDeu.set(null));
    });
    afterRenderEffect(() => {
      const c = this.conversa();
      const mensagens = c.mensagens();
      const enviando = c.enviando();
      const vendo = this.central.vendo();
      this.marco();
      this.escrevendo();
      this.faixa();
      if (this.fio() && c.dados()) untracked(() => this.desenhou(c, mensagens, enviando, vendo));
    });
    // O campo cresceu, a faixa apareceu ou o teclado subiu: quem estava no fim continua nele.
    afterRenderEffect((onCleanup) => {
      const fio = this.fio()?.nativeElement;
      const trilho = this.trilho()?.nativeElement;
      if (!fio || !trilho) return;
      const medidor = new ResizeObserver(() => {
        if (this.colada) this.acompanhar();
        this.verOndeEsta();
      });
      medidor.observe(fio);
      medidor.observe(trilho);
      onCleanup(() => medidor.disconnect());
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.quadro);
      this.central.coberta.set(false);
    });
  }

  /** Depois de cada desenho: separa o que chegou sem a pessoa ver, acompanha o fim e conta o que passou pela tela. */
  private desenhou(
    c: ConversaAberta,
    mensagens: readonly MensagemNaMesa[],
    enviando: boolean,
    vendo: boolean,
  ): void {
    const abriu = this.mostrada !== c;
    if (abriu) {
      this.mostrada = c;
      this.ultima = this.passou = 0;
      this.colada = true;
      this.marco.set(null);
    }
    const chegaram = c.doLiderDepoisDe(this.ultima);
    this.ultima = mensagens.at(-1)?.seq ?? 0;
    if (chegaram.length && !abriu) this.contar(chegaram);
    const chegouSemVer = abriu || this.vindo || !vendo;
    this.vindo = c.velha || c.buscando;
    if (enviando) {
      // Quem responde volta para o fim, e o separador já cumpriu o papel dele.
      this.marco.set(null);
      this.passou = this.ultima;
      this.colada = true;
    } else if (chegaram.length && chegouSemVer) {
      this.separar(c, mensagens);
      // O separador ainda vai ser desenhado: a volta seguinte para nele.
      if (this.marco()) return;
    }
    if (this.colada) this.acompanhar();
    this.verOndeEsta();
  }

  /** Um texto igual ao anterior também precisa ser lido: o espaço sem largura faz a região mudar. */
  private contar(chegaram: readonly MensagemNaMesa[]): void {
    const textos = chegaram.map((m) => m.texto ?? 'mandou uma imagem').join('. ');
    const novo = `${this.nome()}: ${textos}`;
    this.falou.update((antes) => (antes === novo ? `${novo}\u200b` : novo));
  }

  /** Uma só já aparece no fim, e no começo da conversa não há o que separar. */
  private separar(c: ConversaAberta, mensagens: readonly MensagemNaMesa[]): void {
    const novas = c.minha() ? c.doLiderDepoisDe(c.lidaAte) : [];
    const temAntes = mensagens.some((m) => m.de !== 'sistema' && m.seq < (novas[0]?.seq ?? 0));
    const separa = novas.length > 1 && temAntes;
    this.marco.set(separa ? { seq: novas[0].seq, quantas: novas.length } : null);
  }

  /** As que o líder mandou e ainda não passaram pela tela. */
  private semVer(c: ConversaAberta, ate = 0): readonly MensagemNaMesa[] {
    return c.doLiderDepoisDe(Math.max(c.lidaAte, this.passou, ate));
  }

  private acompanhar(): void {
    const fio = this.fio()?.nativeElement;
    if (fio) fio.scrollTop = ateOndeDesce(fio, this.semVer(this.conversa())[0]?.seq ?? null);
  }

  protected irAoFim(): void {
    const fio = this.fio()?.nativeElement;
    if (!fio) return;
    this.passou = this.ultima;
    fio.scrollTo({
      top: ateOndeDesce(fio, null),
      behavior: semMovimento() ? 'auto' : 'smooth',
    });
    // O botão some: quem veio pelo teclado continua na conversa.
    if (fio.ownerDocument.activeElement?.classList.contains('descer')) {
      fio.focus({ preventScroll: true });
    }
  }

  protected rolou(): void {
    if (this.quadro) return;
    this.quadro = requestAnimationFrame(() => {
      this.quadro = 0;
      this.verOndeEsta();
    });
  }

  private verOndeEsta(): void {
    const fio = this.fio()?.nativeElement;
    const c = this.mostrada;
    if (!fio || !c) return;
    // Parada no começo do que é novo, a conversa continua embaixo: ela não está no fim.
    this.colada = ateOndeDesce(fio, null) - fio.scrollTop < PERTO;
    const ate = ultimaNaTela(fio);
    if (this.central.vendo()) {
      this.passou = Math.max(this.passou, ate);
      this.central.leu(c, ate);
    }
    this.novas.set(this.semVer(c, ate).length);
  }

  // ——— As ações ———

  /** O botão que abriu a janela pode ter saído da tela com ela: encerrar tira os dois. */
  protected fecharJanela(): void {
    this.janela.set(null);
    this.seOFocoSumir('.fio');
  }

  protected assumir(tomar = false): Promise<void> {
    this.janela.set(null);
    return this.tentar((c) => this.central.assumir(c, tomar));
  }

  protected agir(acao: 'devolver' | 'perguntar' | 'avisar' | 'retomar'): Promise<void> {
    return this.tentar((c) => this.central.agir(c, acao));
  }

  /** O que não deu certo aparece na conversa em que aconteceu, mesmo que a pessoa já tenha ido para outra. */
  private async tentar(fazer: (c: ConversaAberta) => Promise<string | null>): Promise<void> {
    const c = this.conversa();
    c.naoDeu.set(null);
    c.naoDeu.set(await fazer(c));
  }

  protected abrirEncerrar(como: ComoEncerrar): void {
    this.comoEncerrar.set(como);
    this.janela.set('encerrar');
  }

  protected trocarAssunto(id: number): Promise<void> {
    return this.tentar((c) => this.central.mudarAssunto(c, id));
  }

  protected jaOlhei(): Promise<void> {
    return this.tentar((c) => this.central.jaOlhei(c));
  }

  /** Uma mensagem que não foi: com a conversa comigo, o texto volta para o campo; senão, sai da tela. */
  protected descartar(m: MensagemSaindo): void {
    const c = this.conversa();
    if (!m.texto || !c.minha()) {
      this.central.descartar(c, m.chave);
      return;
    }
    this.central.devolverAoCampo(c, m);
    this.responder()?.voltarAEscrever();
  }

  protected pdf(): string {
    return this.api.enderecoDoPdf(this.conversa().id);
  }

  // ——— Arrastar uma imagem para a conversa ———

  protected readonly soltando = signal(false);

  protected arrastou(e: DragEvent): void {
    if (!this.conversa().minha() || !e.dataTransfer?.types.includes('Files')) return;
    // Sem isto, o navegador abriria o arquivo no lugar do painel (fora daqui, quem cuida é a mesa).
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    this.soltando.set(true);
  }

  protected saiuArrastando(e: DragEvent): void {
    const dentro = e.relatedTarget as Node | null;
    if (!dentro || !(e.currentTarget as Node).contains(dentro)) this.soltando.set(false);
  }

  protected soltou(e: DragEvent): void {
    this.soltando.set(false);
    if (!this.conversa().minha() || !e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    const arquivo = arquivoSolto(e.dataTransfer);
    if (arquivo) void this.responder()?.escolheuImagem(arquivo);
  }

  // ——— Os textos ———

  protected readonly hora = hora;
  protected readonly resolveu = RESOLVEU;

  /** O nome em cima da bolha: só quando não fui eu que escrevi. */
  protected autor(usuario: number | null, nome: string | null): string | null {
    return usuario === (this.central.mesa()?.eu?.id ?? -1) ? null : nome;
  }

  protected temAvaliacao(a: AvaliacaoNaMesa | null | undefined): a is AvaliacaoNaMesa {
    return !!a && (a.nota !== null || a.resolveu !== null || !!a.comentario);
  }

  /** "pelo líder", "pelo sistema" ou "por Ana". */
  protected porQuem(quem: string): string {
    return quem === 'líder' || quem === 'sistema' ? `pelo ${quem}` : `por ${quem}`;
  }

  protected voltouHa(iso: string): string {
    return quantoTempo(desde(iso, this.central.relogio()));
  }
}
