import { Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { creditos, diaCurto, diaEMes, Encontro, fmt, Pedido } from './dados-da-loja';
import { diaPorExtenso, faixa, maiuscula, noSeuRelogio, quantoFalta } from './encontros';
import { FolhaDaData } from './folha-da-data';
import { LojaDoPortal } from './loja-do-portal';
import { MiniaturaDoItem } from './miniatura-do-item';
import { PorNaAgenda } from './por-na-agenda';

/**
 * Meus pedidos: cada pedido com a sua linha do tempo (físico: pedido, separação, a caminho,
 * entregue), o rastreio, os créditos reservados, o motivo de uma recusa e o cancelamento, que devolve os créditos na
 * hora. O encontro ao vivo troca a linha do tempo pela data, com quanto falta, a sala (de um dia antes até o fim) e a
 * agenda. Quem vem do sino ou de um e-mail (#pedido-123) chega no pedido.
 */
@Component({
  selector: 'app-pedidos-pagina',
  imports: [RouterLink, Icone, FolhaDaData, MiniaturaDoItem, PorNaAgenda],
  templateUrl: './pedidos-pagina.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    '../jornada/pagina-de-detalhe.css',
    '../jornada/dialogo-da-jornada.css',
    './loja-base.css',
    './pedidos-pagina.css',
  ],
})
export class PedidosPagina {
  protected readonly loja = inject(LojaDoPortal);
  protected readonly fmt = fmt;
  protected readonly creditos = creditos;
  protected readonly diaEMes = diaEMes;
  protected readonly diaPorExtenso = diaPorExtenso;
  protected readonly faixa = faixa;
  protected readonly maiuscula = maiuscula;
  protected readonly noSeuRelogio = noSeuRelogio;
  private readonly agora = signal(Date.now());
  /** O pedido do link que trouxe você ("pedido-123"). */
  protected readonly alvo = toSignal(inject(ActivatedRoute).fragment, { initialValue: null });

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('confirmar');
  private origem: HTMLElement | null = null;
  /** O pedido que a janela de cancelamento pergunta. */
  protected readonly aCancelar = signal<Pedido | null>(null);
  /** O último cancelamento, para o aviso no topo. */
  protected readonly cancelado = signal<Pedido | null>(null);
  protected readonly copiado = signal<string | null>(null);
  protected readonly cancelando = signal(false);
  protected readonly enderecoApagado = signal(false);
  /** O problema do último cancelamento (a janela fica aberta para tentar de novo). */
  protected readonly falha = signal<string | null>(null);

  constructor() {
    void this.loja.carregar(false);
    void this.loja.carregarPedidos();
    const relogio = setInterval(() => this.agora.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
    effect(() => {
      const id = this.alvo();
      if (!id || !this.loja.pedidosCarregados()) return;
      setTimeout(() => {
        const pedido = document.getElementById(id);
        pedido?.scrollIntoView({ block: 'start' });
        pedido?.focus({ preventScroll: true });
      });
    });
  }

  protected readonly abertos = computed(() => this.loja.pedidos().filter((p) => this.loja.aberto(p)));
  protected readonly fechados = computed(() => this.loja.pedidos().filter((p) => !this.loja.aberto(p)));

  /** A situação do pedido, numa frase. */
  protected situacao(p: Pedido): string {
    const voltaram = `Os ${creditos(p.preco)} voltaram para o seu saldo.`;
    if (p.situacao === 'recusado') return `Não deu para atender (${diaEMes(p.cancelado ?? p.feitoEm)}). ${voltaram}`;
    if (p.situacao === 'cancelado') return `Cancelado em ${diaEMes(p.cancelado ?? p.feitoEm)}. ${voltaram}`;
    const ultima = p.etapas.length - 1;
    if (p.situacao === 'concluido' || p.etapa >= ultima) return `${p.etapas[ultima]} em ${diaEMes(p.datas[ultima] ?? p.feitoEm)}`;
    const atual = p.etapas[p.etapa];
    if (p.encontro && !p.reservado) return 'Vaga garantida';
    if (!p.previsto) return atual;
    const quando = diaEMes(p.previsto);
    if (p.reservado) return `${atual} · a equipe confirma até ${quando}`;
    const proxima = p.etapas[p.etapa + 1];
    const previsao: Record<string, string> = {
      Entregue: 'entrega prevista até',
      Autografado: 'autógrafo previsto até',
      'A caminho': 'envio previsto até',
      'Carta enviada': 'envio previsto até',
      'Conteúdo liberado': 'abre para você em',
    };
    return `${atual} · ${previsao[proxima] ?? 'próxima etapa até'} ${quando}`;
  }

  /** "Faltam 5 dias", ou o que o pedido espera antes disso. */
  protected falta(p: Pedido, e: Encontro): string {
    return p.reservado ? 'Esperando a equipe confirmar' : quantoFalta(e, this.agora());
  }

  /** O link da sala ainda não apareceu: quando ele chega. */
  protected textoDaSala(p: Pedido, e: Encontro): string {
    if (p.reservado) return 'Com a vaga confirmada, o link da sala chega um dia antes.';
    if (e.semLink) return 'O link da sala ainda não chegou. Assim que a equipe colocar, você recebe um aviso.';
    return 'O link da sala aparece aqui um dia antes e também chega por e-mail.';
  }

  protected iconeDe(p: Pedido): 'ok' | 'devolver' | 'relogio' | 'caminhao' {
    if (p.situacao === 'cancelado' || p.situacao === 'recusado') return 'devolver';
    if (!this.loja.aberto(p) || (p.encontro && !p.reservado)) return 'ok';
    return p.etapas[p.etapa] === 'A caminho' ? 'caminhao' : 'relogio';
  }

  /** A data de cada etapa: quando aconteceu, ou a previsão da próxima. */
  protected dataDaEtapa(p: Pedido, i: number): string {
    const d = p.datas[i];
    if (d) return diaCurto(d);
    // A "previsão" do pedido reservado é a da confirmação, não a da próxima etapa.
    if (i === p.etapa + 1 && p.previsto && !p.reservado) return `Previsto até ${diaCurto(p.previsto)}`;
    return '';
  }

  protected pedirCancelamento(p: Pedido, origem: EventTarget | null): void {
    this.origem = origem instanceof HTMLElement ? origem : null;
    this.aCancelar.set(p);
    this.falha.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected async confirmarCancelamento(): Promise<void> {
    const p = this.aCancelar();
    if (!p || this.cancelando()) return;
    this.cancelando.set(true);
    const problema = await this.loja.cancelar(p.numero);
    this.cancelando.set(false);
    if (problema) {
      this.falha.set(problema);
      return;
    }
    this.cancelado.set(p);
    this.origem = null;
    this.dialogo().nativeElement.close();
    // O foco vai para o aviso do cancelamento (o botão que abriu a janela sumiu).
    setTimeout(() => document.getElementById('aviso-cancelado')?.focus());
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  protected devolverOFoco(): void {
    const origem = this.origem;
    this.origem = null;
    if (origem?.isConnected) origem.focus();
  }

  protected async esquecerEndereco(): Promise<void> {
    try {
      await this.loja.esquecerEndereco();
      this.enderecoApagado.set(true);
    } catch {
      this.enderecoApagado.set(false);
    }
  }

  protected async copiar(codigo: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(codigo);
      this.copiado.set(codigo);
      setTimeout(() => this.copiado.set(null), 2500);
    } catch {
      this.copiado.set(null);
    }
  }
}
