import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { type Motivo, MOTIVOS } from '../comunidade/motivos-da-denuncia';
import { PrecisaDeAjuda } from '../comunidade/precisa-de-ajuda';
import { Icone } from '../icone';
import { Chave } from './chave';
import { Janela } from './janela';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import {
  LIMITE_DA_NOTA_DA_DENUNCIA,
  MENSAGENS_DA_DENUNCIA,
  quandoPorExtenso,
} from './regras-das-mensagens';

const ANTERIORES = 5;

/**
 * Denunciar uma conversa: a pessoa escolhe quais mensagens a equipe vai ler, depois o motivo. Bloquear junto já vem
 * ligado. A denúncia chega à equipe só com as mensagens marcadas.
 */
@Component({
  selector: 'app-denunciar-conversa',
  imports: [Icone, Janela, Chave, PrecisaDeAjuda],
  templateUrl: './denunciar-conversa.html',
  styleUrls: ['./mensagens-base.css', './campos-das-janelas.css', './denunciar-conversa.css'],
})
export class DenunciarConversa {
  /** A mensagem de onde a denúncia começou. */
  readonly marcada = input<number | null>(null);
  readonly fechou = output<void>();
  /** Denunciou um pedido: não há mais o que fazer nesta tela. */
  readonly saiu = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly injector = inject(Injector);
  private readonly janela = viewChild.required(Janela);
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  protected readonly limite = MENSAGENS_DA_DENUNCIA;
  protected readonly limiteDaNota = LIMITE_DA_NOTA_DA_DENUNCIA;
  protected readonly motivos = MOTIVOS.filter((m) => !m.soPerfil);

  protected readonly passo = signal<'mensagens' | 'motivo' | 'pronto'>('mensagens');
  protected readonly escolhidas = signal<ReadonlySet<number>>(new Set());
  protected readonly bloquear = signal(true);
  protected readonly motivo = signal<Motivo | null>(null);
  protected readonly nota = signal('');
  protected readonly lendo = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  private eraPedido = false;

  /** A conta foi excluída: não há mais quem bloquear. */
  protected readonly semConta = computed(() => !this.mesa.conversa()?.pessoa);
  protected readonly cheia = computed(() => this.escolhidas().size >= MENSAGENS_DA_DENUNCIA);
  private readonly disponiveis = computed(
    () => this.mesa.conversa()?.mensagens.filter((m) => !m.apagada || m.guardada) ?? [],
  );
  protected readonly opcoes = computed(() =>
    this.disponiveis().map((m) => ({
      seq: m.seq,
      minha: m.minha,
      marcada: this.escolhidas().has(m.seq),
      texto: this.mesa.descricaoDe(m),
      quando: quandoPorExtenso(m.em, this.mensagens.agora()),
    })),
  );
  /** A denúncia é sobre o que a pessoa recebeu: as dela vão junto, como contexto. */
  protected readonly comRecebida = computed(() => this.opcoes().some((m) => m.marcada && !m.minha));
  /** As apagadas continuam guardadas por um tempo, só para uma denúncia. */
  protected readonly comApagadas = computed(() => this.disponiveis().some((m) => m.apagada));
  /** As de antes da primeira marcada (e o pedido, se já está na tela) que ainda não foram marcadas. */
  private readonly contexto = computed(() => {
    const lista = this.disponiveis();
    const marcadas = this.escolhidas();
    const primeira = lista.findIndex((m) => marcadas.has(m.seq));
    if (primeira <= 0) return [];
    const antes = lista.slice(Math.max(0, primeira - ANTERIORES), primeira);
    const pedido = this.mesa.conversa()?.temAntes ? [] : [lista[0]];
    return [...new Set([...pedido, ...antes].map((m) => m.seq))].filter((s) => !marcadas.has(s));
  });
  protected readonly rotuloDoContexto = computed(() => {
    const n = this.contexto().length;
    if (!n || this.escolhidas().size + n > MENSAGENS_DA_DENUNCIA) return null;
    if (n === 1) return 'Incluir também a mensagem de antes';
    return `Incluir também as ${n} mensagens de antes`;
  });

  constructor() {
    afterNextRender(() => {
      this.eraPedido = this.mesa.conversa()?.situacao === 'pedido-recebido';
      this.bloquear.set(!this.mesa.conversa()?.bloqueada);
      const seq = this.marcada();
      if (seq !== null) this.escolhidas.set(new Set([seq]));
      const lista = this.lista()?.nativeElement;
      if (!lista) return;
      const alvo = seq === null ? null : lista.querySelector<HTMLElement>(`[data-opcao="${seq}"]`);
      lista.scrollTop = alvo
        ? alvo.offsetTop - (lista.clientHeight - alvo.offsetHeight) / 2
        : lista.scrollHeight;
    });
  }

  protected marcar(seq: number): void {
    this.falha.set(null);
    this.escolhidas.update((e) => {
      const nova = new Set(e);
      if (!nova.delete(seq)) nova.add(seq);
      return nova;
    });
  }

  protected incluirContexto(): void {
    this.escolhidas.update((e) => new Set([...e, ...this.contexto()]));
  }

  protected async maisAntigas(): Promise<void> {
    if (this.lendo()) return;
    this.lendo.set(true);
    const falha = await this.mensagens.lerAntes(this.mesa.codigo());
    this.lendo.set(false);
    // Quem já seguiu para o motivo não precisa mais delas.
    if (this.passo() === 'mensagens') this.falha.set(falha);
  }

  /** O que deu errado num passo não acompanha a pessoa até o outro. */
  protected irAoPasso(passo: 'mensagens' | 'motivo' | 'pronto'): void {
    this.falha.set(null);
    this.passo.set(passo);
    // O botão que a pessoa tocou saiu da tela: o foco vai para o título do passo novo.
    afterNextRender(() => this.janela().irPara('.pergunta'), { injector: this.injector });
  }

  protected seguir(): void {
    if (this.comRecebida()) {
      this.irAoPasso('motivo');
      return;
    }
    this.falha.set('Marque pelo menos uma mensagem que você recebeu.');
    this.janela().irPara('label:not(.minha) input[type="checkbox"]');
  }

  protected async enviar(): Promise<void> {
    const motivo = this.motivo();
    if (this.enviando()) return;
    if (!motivo) {
      this.janela().irPara('[name="motivo-da-denuncia"]');
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    const falha = await this.mensagens.denunciar(this.mesa.codigo(), {
      motivo: motivo.id,
      nota: this.nota(),
      mensagens: [...this.escolhidas()].sort((a, b) => a - b),
      bloquear: this.bloquear() && !this.semConta() && !this.mesa.conversa()?.bloqueada,
    });
    this.enviando.set(false);
    if (falha) this.falha.set(falha);
    else this.irAoPasso('pronto');
  }

  protected terminar(): void {
    this.janela().fechar();
  }

  protected aoFechar(): void {
    this.fechou.emit();
    if (this.passo() === 'pronto' && this.eraPedido) this.saiu.emit();
  }
}
