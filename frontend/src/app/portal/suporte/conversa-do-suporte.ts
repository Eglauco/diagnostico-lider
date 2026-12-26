import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { arquivoSolto } from '../../compartilhado/reduzir-imagem';
import { Icone } from '../icone';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { MenuFlutuante } from '../mensagens/menu-flutuante';
import { quandoNaLista } from '../mensagens/regras-das-mensagens';
import type { AtendimentoNaTela } from './atendimento-na-tela';
import { EscreverAoSuporte } from './escrever-ao-suporte';
import { FioDoSuporte } from './fio-do-suporte';
import { ImagemGrande } from './imagem-grande';
import { JanelaDeEncerrar } from './janela-de-encerrar';
import { PeDoSuporte } from './pe-do-suporte';
import { ateODia, faltou } from './regras-do-suporte';
import { RostoDaEquipe } from './rosto-da-equipe';
import { CAMINHO, SuporteDoPortal } from './suporte-do-portal';

/** Um atendimento aberto na tela: quem atende no alto, a conversa no meio e, embaixo, o campo de escrever ou como continuar. */
@Component({
  selector: 'app-conversa-do-suporte',
  imports: [
    Icone,
    RouterLink,
    RostoDaEquipe,
    MenuFlutuante,
    FioDoSuporte,
    EscreverAoSuporte,
    ImagemGrande,
    JanelaDeEncerrar,
    PeDoSuporte,
  ],
  host: {
    '(focusin)': 'emFoco = $event.target',
    '(dragover)': 'arrastou($event)',
    '(dragleave)': 'saiu($event)',
    '(drop)': 'soltou($event)',
  },
  templateUrl: './conversa-do-suporte.html',
  styleUrls: [
    '../mensagens/mensagens-base.css',
    '../mensagens/menu-flutuante-itens.css',
    './conversa-do-suporte.css',
  ],
})
export class ConversaDoSuporte {
  protected readonly suporte = inject(SuporteDoPortal);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly injetor = inject(Injector);
  private readonly documento = inject(DOCUMENT);
  private readonly campo = viewChild(EscreverAoSuporte);
  private readonly fio = viewChild(FioDoSuporte);

  readonly a = input.required<AtendimentoNaTela>();
  readonly uma = input(false);
  readonly voltar = output();
  readonly sobre = output();

  protected readonly caminho = CAMINHO;
  protected readonly menu = signal(false);
  protected readonly encerrando = signal(false);
  protected readonly arrastando = signal(false);
  protected readonly grande = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);

  protected readonly quem = computed(() => this.a().estado()?.atendente ?? null);
  protected readonly naFila = computed(() => this.a().estado()?.situacao === 'fila');
  protected readonly digitando = computed(
    () => this.a().aberto() && this.suporte.digitando().has(this.a().id()),
  );
  protected readonly linha = computed(() => {
    const e = this.a().estado();
    if (!e) {
      const saindo = this.a().saindo();
      if (saindo.some((m) => m.estado === 'enviando')) return 'Abrindo o atendimento…';
      if (saindo.some((m) => m.estado === 'esperando')) return 'Esperando a internet…';
      if (saindo.length) return 'A mensagem não foi enviada';
      return this.a().falha() ? 'Não abriu' : 'Abrindo…';
    }
    if (this.digitando()) return 'digitando…';
    // Sem a resposta dela, o motivo está na conversa: aqui ele não caberia.
    if (e.situacao === 'encerrado')
      return [
        e.fim === 'inatividade' ? 'Encerrado' : (e.fimPorExtenso ?? 'Encerrado'),
        quandoNaLista(e.encerradoEm ?? '', this.suporte.agora()),
      ].join(' · ');
    if (e.situacao === 'conversa') return 'Equipe de suporte';
    if (e.fila?.posicao) return `${e.fila.posicao}º lugar na fila`;
    // Quem já esperava quando a equipe fechou não deixou um recado: tem um lugar.
    return e.recado ? 'Recado guardado' : 'O seu lugar está guardado';
  });

  /** Outro atendimento que está aberto: é por ele que a conversa segue. */
  protected readonly outro = computed(() => {
    const atual = this.suporte.atual();
    return atual && atual !== this.a() && atual.aberto() ? atual : null;
  });
  protected readonly podeContinuar = computed(
    () => !!this.a().estado()?.reabreAte && !this.outro(),
  );
  /** Continuar é o principal quando ficou faltando alguma coisa. Com o problema resolvido, a nota é que conduz. */
  protected readonly principal = computed(() => {
    const e = this.a().estado();
    const v = e?.avaliacao;
    return !v?.pode || faltou(v.nota, v.resolveu) || (e?.fim === 'inatividade' && v.nota === null);
  });
  protected readonly noFim = computed(() => {
    const ate = this.a().estado()?.reabreAte;
    if (this.outro()) return 'Você já tem um atendimento aberto.';
    return ate
      ? `Dá para continuar a mesma conversa ${ateODia(ate)}.`
      : 'Se precisar de novo, a equipe vê o que já conversamos.';
  });

  /** O último lugar da conversa que recebeu o foco. */
  protected emFoco: EventTarget | null = null;

  constructor() {
    // O botão respondido, o "Avisar neste computador", o campo de escrever e a janela de encerrar somem com o foco dentro. Sem
    // isto, o teclado e o leitor de tela voltariam para o começo da página.
    effect(() => {
      this.a().estado();
      this.encerrando();
      this.suporte.toques.avisos();
      afterNextRender({ read: () => this.segurarOFoco() }, { injector: this.injetor });
    });
  }

  private segurarOFoco(): void {
    // Com a janela aberta, nada fora dela recebe o foco: ele volta quando ela fechar.
    if (this.encerrando()) return;
    const sumiu = this.emFoco instanceof Node && !this.emFoco.isConnected;
    if (!sumiu || this.documento.activeElement !== this.documento.body) return;
    this.emFoco = null;
    const comDedo = this.documento.defaultView!.matchMedia('(pointer: coarse)').matches;
    if (this.campo() && !comDedo) this.campo()!.focar();
    else this.fio()?.focar();
  }

  protected tentar(): void {
    this.a().falha.set(null);
    void this.suporte.buscar(this.a());
  }

  protected async continuar(): Promise<void> {
    this.falha.set(null);
    this.falha.set(await this.suporte.reabrir(this.a()));
  }

  protected async copiarProtocolo(): Promise<void> {
    const protocolo = this.a().estado()?.protocolo ?? '';
    try {
      await navigator.clipboard.writeText(protocolo);
      this.mensagens.dizer(`Protocolo ${protocolo} copiado.`);
    } catch {
      this.mensagens.dizer(`O protocolo é ${protocolo}.`);
    }
  }

  protected async mandarCopia(): Promise<void> {
    this.mensagens.dizer(
      (await this.suporte.mandarCopia(this.a())) ?? 'Mandamos uma cópia para o seu e-mail.',
    );
  }

  protected mudarSom(): void {
    this.suporte.toques.ligarSom(!this.suporte.toques.som());
  }

  // ——— Arrastar uma imagem para cá ———

  protected arrastou(e: DragEvent): void {
    // Com a conversa encerrada não há onde soltar: a página segura o arquivo (suporte-pagina.ts).
    if (this.campo() && e.dataTransfer?.types.includes('Files')) this.arrastando.set(true);
  }

  protected saiu(e: DragEvent): void {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null))
      this.arrastando.set(false);
  }

  protected soltou(e: DragEvent): void {
    this.arrastando.set(false);
    // O que não é imagem vai também: o campo explica que aqui só vão imagens.
    const arquivo = arquivoSolto(e.dataTransfer);
    if (arquivo) void this.campo()?.porImagem(arquivo);
  }
}
