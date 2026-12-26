import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { isActive, Router, RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { primeiroNome } from '../catalogo';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { AvisoDeDemonstracao } from '../conta/demonstracao';
import { Icone } from '../icone';
import { AtalhoDoSuporte } from '../suporte/atalho-do-suporte';
import { AvisosDoEstado } from './avisos-do-estado';
import { ComQuemFalar } from './com-quem-falar';
import { EHoje } from './e-hoje';
import { LinhaDaConversa } from './linha-da-conversa';
import { MensagensDoPortal } from './mensagens-do-portal';
import { juntarNomes, quandoNaLista } from './regras-das-mensagens';
import { ResultadoDaBuscaNasMensagens } from './resultado-da-busca';
import type { Item } from './tipos-das-mensagens';

type Filtro = 'todas' | 'nao-lidas' | 'combinados' | 'arquivadas';

/** Esperar a pessoa parar de digitar antes de buscar (ms). */
const ESPERA_DA_BUSCA = 250;

/**
 * A lista das conversas: a busca (pessoas e mensagens), os filtros, o cartão "É hoje", os pedidos numa linha só no alto
 * e as conversas com as fixadas em cima. As arquivadas ficam numa linha no fim. Sem nenhuma conversa, no celular, os
 * assuntos aparecem aqui mesmo (no computador, ao lado).
 */
@Component({
  selector: 'app-lista-de-mensagens',
  imports: [
    RouterLink,
    Icone,
    AvatarDaComunidade,
    AtalhoDoSuporte,
    AvisoDeDemonstracao,
    AvisosDoEstado,
    ComQuemFalar,
    EHoje,
    LinhaDaConversa,
    ResultadoDaBuscaNasMensagens,
  ],
  templateUrl: './lista-de-mensagens.html',
  styleUrls: [
    './mensagens-base.css',
    './lista-de-mensagens.css',
    '../comunidade/estados-da-comunidade.css',
  ],
})
export class ListaDeMensagens {
  /** Só uma coluna cabe na tela (celular e tablet em pé). */
  readonly uma = input(false);
  /** Nessa coluna única há uma conversa (ou outra tela de dentro) por cima dela. */
  readonly atras = input(false);

  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly numero = numero;
  private readonly injector = inject(Injector);
  private readonly saidaDasArquivadas = viewChild<ElementRef<HTMLButtonElement>>('saida');
  private readonly entradaDasArquivadas = viewChild<ElementRef<HTMLButtonElement>>('entrada');

  private readonly escolhido = signal<Filtro>('todas');
  /** Chegou mensagem na última arquivada, e ela voltou para a lista: a pessoa volta junto. */
  protected readonly filtro = computed(() => {
    const f = this.escolhido();
    return f === 'arquivadas' && !this.arquivadas().length ? 'todas' : f;
  });
  /** As conversas que estavam no filtro quando ele foi escolhido: ler uma não a faz sumir da lista na hora. */
  private readonly noFiltro = signal<ReadonlySet<string>>(new Set());

  /** A conversa com o foco, para ele não se perder quando ela sai da lista (arquivada ou limpa). */
  private comFoco: string | null = null;

  protected readonly termo = signal('');
  /** O que está sendo buscado (o termo, depois da espera). */
  protected readonly buscado = signal('');
  private espera: ReturnType<typeof setTimeout> | undefined;

  private readonly vivas = computed(() => this.mensagens.conversas().filter((i) => !i.arquivada));
  protected readonly arquivadas = computed(() =>
    this.mensagens.conversas().filter((i) => i.arquivada),
  );
  private readonly naoLidas = computed(() => this.vivas().filter(naoLida));
  private readonly comCombinado = computed(() =>
    this.vivas().filter((i) => i.combinadosAbertos > 0),
  );
  protected readonly semConversas = computed(() => !this.mensagens.conversas().length);

  protected readonly filtros = computed(() => [
    { id: 'todas' as const, nome: 'Todas', quantas: 0 },
    { id: 'nao-lidas' as const, nome: 'Não lidas', quantas: this.naoLidas().length },
    { id: 'combinados' as const, nome: 'Combinados', quantas: this.comCombinado().length },
  ]);

  protected readonly naLista = computed((): Item[] => {
    const f = this.filtro();
    if (f === 'arquivadas') return this.arquivadas();
    if (f === 'todas') return this.vivas();
    const antes = this.noFiltro();
    const vale = f === 'nao-lidas' ? naoLida : (i: Item) => i.combinadosAbertos > 0;
    return this.vivas().filter((i) => vale(i) || antes.has(i.codigo));
  });
  protected readonly novasNasArquivadas = computed(() => this.arquivadas().filter(naoLida).length);

  /** Um cartão por vez: o primeiro que chegou ao dia. */
  protected readonly hoje = computed(() =>
    this.filtro() === 'todas' ? (this.mensagens.hoje()[0] ?? null) : null,
  );

  protected readonly quemPediu = computed(() => {
    const nomes = this.mensagens.pedidos().map((p) => primeiroNome(p.nome));
    return nomes.length <= 1 ? `${nomes[0] ?? ''} quer falar com você` : juntarNomes(nomes);
  });
  private readonly paginaDosPedidos = isActive('/portal-lider/mensagens/pedidos', inject(Router));
  /** A linha dos pedidos fica marcada com um deles (ou a página deles) aberto. */
  protected readonly pedidoAberto = computed(
    () =>
      this.paginaDosPedidos() ||
      this.mensagens.item(this.mensagens.naTela())?.situacao === 'pedido-recebido',
  );
  /** Com um pedido só, a linha vai direto a ele. */
  protected readonly linkDosPedidos = computed(() => {
    const p = this.mensagens.pedidos();
    return ['/portal-lider/mensagens', p.length === 1 ? p[0].codigo : 'pedidos'];
  });
  protected readonly quandoOPedido = computed(() => {
    const p = this.mensagens.pedidos();
    return p.length === 1 ? quandoNaLista(p[0].em, this.mensagens.agora()) : '';
  });

  constructor() {
    const aqui = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const documento = inject(DOCUMENT);

    // A conversa com o foco saiu da lista: ele segue para a que ficou no lugar dela.
    let antes: string[] = [];
    effect(() => {
      const agora = this.naLista().map((i) => i.codigo);
      const lugar = this.comFoco ? antes.indexOf(this.comFoco) : -1;
      antes = agora;
      if (lugar < 0 || agora.includes(this.comFoco!)) return;
      this.comFoco = null;
      afterNextRender(
        () => {
          if (documento.activeElement !== documento.body) return;
          const vizinha = agora[Math.min(lugar, agora.length - 1)];
          aqui
            .querySelector<HTMLElement>(
              vizinha ? `[data-codigo="${CSS.escape(vizinha)}"] a` : '.topo a',
            )
            ?.focus({ preventScroll: true });
        },
        { injector: this.injector },
      );
    });

    // Abriu uma conversa pelo endereço ou por um aviso: a linha dela aparece na lista, sem passeio.
    effect(() => {
      const codigo = this.mensagens.naTela();
      if (!codigo || this.uma() || !this.mensagens.carregada()) return;
      afterNextRender(
        () =>
          (
            aqui.querySelector(`[data-codigo="${CSS.escape(codigo)}"]`) ??
            (untracked(this.pedidoAberto) ? aqui.querySelector('.pedidos') : null)
          )?.scrollIntoView({ block: 'nearest' }),
        { injector: this.injector },
      );
    });
  }

  protected digitou(texto: string): void {
    this.termo.set(texto);
    clearTimeout(this.espera);
    if (texto.trim().length < 2) this.buscado.set('');
    else this.espera = setTimeout(() => this.buscado.set(texto.trim()), ESPERA_DA_BUSCA);
  }

  protected focou(e: FocusEvent): void {
    this.comFoco = (e.target as HTMLElement).closest('li')?.dataset['codigo'] ?? null;
  }

  protected limparBusca(campo: HTMLInputElement): void {
    this.digitou('');
    campo.focus();
  }

  protected filtrar(f: Filtro): void {
    const estava = this.filtro();
    this.noFiltro.set(
      new Set((f === 'nao-lidas' ? this.naoLidas() : this.comCombinado()).map((i) => i.codigo)),
    );
    this.escolhido.set(f);
    // O botão tocado some com a troca: o foco segue para o que leva de volta.
    if (f !== 'arquivadas' && estava !== 'arquivadas') return;
    const alvo = f === 'arquivadas' ? this.saidaDasArquivadas : this.entradaDasArquivadas;
    afterNextRender(() => alvo()?.nativeElement.focus(), { injector: this.injector });
  }
}

function naoLida(i: Item): boolean {
  return i.naoLidas > 0 || i.marcadaNaoLida;
}
