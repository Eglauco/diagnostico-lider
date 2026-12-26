import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  type OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { ParaOPerfil } from '../comunidade/para-o-perfil';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone } from '../icone';
import { TelaDoPortal } from '../tela';
import { BuscaNaConversa } from './busca-na-conversa';
import { EscreverMensagem } from './escrever-mensagem';
import { EscreverPedido } from './escrever-pedido';
import { FioDaConversa } from './fio-da-conversa';
import { Impedimento } from './impedimento';
import { JanelasDaConversa } from './janelas-da-conversa';
import { type LeituraDaConversa, MensagensDoPortal } from './mensagens-do-portal';
import { DUAS_COLUNAS } from './mensagens-pagina';
import { MenuDaMensagem } from './menu-da-mensagem';
import { MenuFlutuante } from './menu-flutuante';
import { MesaDaConversa } from './mesa-da-conversa';
import { NaoAbriu } from './nao-abriu';
import { PedidoRecebido } from './pedido-recebido';
import { PrimeiraVez } from './primeira-vez';
import { ateQuando, diasAte, quandoPorExtenso } from './regras-das-mensagens';
import { SobreAPessoa } from './sobre-a-pessoa';
import type { Combinado } from './tipos-das-mensagens';

/** A partir daqui, a terceira coluna (sobre a pessoa) cabe ao lado da conversa. */
const TRES_COLUNAS = 1200;
const SEM_A_COLUNA = 'portal-lider-mensagens-sem-coluna';

/**
 * Uma conversa: o topo com a pessoa, o combinado que está valendo, as mensagens e o campo de escrever, com a coluna sobre
 * a pessoa ao lado quando cabe. Sem conversa ainda, é o pedido; com um pedido recebido, é a decisão; sem as mensagens
 * ligadas, é a primeira vez.
 */
@Component({
  selector: 'app-conversa-aberta',
  imports: [
    RouterLink,
    ParaOPerfil,
    AvatarDaComunidade,
    SeloDoMentor,
    Icone,
    MenuFlutuante,
    MenuDaMensagem,
    FioDaConversa,
    EscreverMensagem,
    EscreverPedido,
    PedidoRecebido,
    PrimeiraVez,
    Impedimento,
    BuscaNaConversa,
    SobreAPessoa,
    JanelasDaConversa,
    NaoAbriu,
  ],
  providers: [MesaDaConversa],
  templateUrl: './conversa-aberta.html',
  styleUrls: ['./mensagens-base.css', './menu-flutuante-itens.css', './conversa-aberta.css'],
  host: { '(keydown.escape)': 'esc()' },
})
export class ConversaAberta implements OnInit {
  readonly codigo = input.required<string>();
  readonly combinado = input<string>();
  readonly mensagem = input<string>();
  readonly perguntar = input<string>();
  readonly tema = input<string>();
  readonly post = input<string>();

  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly mesa = inject(MesaDaConversa);
  private readonly tela = inject(TelaDoPortal);
  private readonly router = inject(Router);

  protected readonly conversa = this.mesa.conversa;
  protected readonly leitura = signal<LeituraDaConversa | 'lendo'>('lendo');
  protected readonly erro = computed(() => {
    const l = this.leitura();
    return typeof l === 'object' ? l.erro : null;
  });

  /** Que tela mostrar. */
  protected readonly modo = computed(() => {
    const c = this.conversa();
    if (this.leitura() === 'sumiu') return 'sumiu';
    if (!c) {
      if (this.erro()) return 'erro';
      // Estava na tela e saiu dela (apagaram o pedido, excluíram a conta): a tela conta, em vez de ficar abrindo.
      const daqui = this.mensagens.naTela() === this.codigo();
      const saiu = daqui && this.leitura() === 'ok' && !this.deSaida() && !this.mesa.janela();
      return saiu ? 'sumiu' : 'lendo';
    }
    // Ler o que já foi conversado não depende de ligar as mensagens; começar ou responder um pedido, sim.
    if ((c.impedimento === 'ativar' || c.impedimento === 'regras') && c.situacao !== 'aceita')
      return 'ativar';
    if (c.situacao === 'nova') return 'escrever';
    return c.situacao === 'pedido-recebido' ? 'pedido' : 'conversa';
  });
  /** No celular, a busca fica no menu: o topo é só da pessoa. */
  protected readonly uma = computed(() => this.tela.largura() < DUAS_COLUNAS);
  protected readonly digitando = computed(() => this.mensagens.digitando().has(this.codigo()));

  protected readonly cabeAColuna = computed(() => this.tela.largura() >= TRES_COLUNAS);
  private readonly fechouAColuna = signal(lerAEscolha());
  protected readonly comColuna = computed(() => this.cabeAColuna() && !this.fechouAColuna());
  /** Do pedido apagado de quem excluiu a conta não há o que contar ao lado. */
  protected readonly naColuna = computed(() => {
    const c = this.conversa();
    const modo = this.modo();
    return this.comColuna() && !!c && modo !== 'ativar' && (!!c.pessoa || modo === 'conversa');
  });
  /** Sem lugar para a coluna, ela abre por cima da conversa. */
  protected readonly comGaveta = signal(false);
  protected readonly comMenu = signal(false);
  /** Limpou, recusou ou bloqueou: a conversa já saiu da memória, e a tela seguinte vem logo. */
  private readonly deSaida = signal(false);
  /** De uma conta excluída ou de um pedido apagado, só enquanto o texto ainda está guardado para uma denúncia. */
  protected readonly podeDenunciar = computed(() => {
    const c = this.conversa();
    const guardada = !!c?.mensagens.some((m) => !m.minha && m.guardada);
    return guardada || (this.modo() !== 'escrever' && !!c?.pessoa);
  });
  protected readonly comBusca = signal(false);
  private readonly lupa = viewChild<ElementRef<HTMLButtonElement>>('lupa');
  private readonly acoes = viewChild<ElementRef<HTMLButtonElement>>('acoes');

  /** O combinado aberto na faixa embaixo do topo: o seu que chegou ao dia ou, sem ele, o mais perto do dia. */
  protected readonly valendo = computed(() => {
    const agora = this.mensagens.agora();
    const abertos = this.conversa()?.combinados.filter((x) => x.situacao === 'aberto') ?? [];
    const k = abertos.find((x) => x.meu && diasAte(x.dia, agora) <= 0) ?? abertos[0];
    if (!k) return null;
    return {
      combinado: k,
      quando: ateQuando(k.dia, agora),
      chegou: k.meu && diasAte(k.dia, agora) <= 0,
    };
  });

  /** "De Thiago Ramos, hoje às 9:12". */
  protected readonly pedidoDe = computed(() => {
    const c = this.conversa();
    const m = c?.mensagens.find((x) => !x.minha);
    return c && m ? `De ${c.nome}, ${quandoPorExtenso(m.em, this.mensagens.agora())}` : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.mensagens.naTela() === this.codigo()) this.mensagens.naTela.set(null);
    });
    // Também com a conversa já aberta: o cartão "É hoje", um resultado da busca da lista ou um aviso trazem até aqui.
    effect(() => {
      const deOnde = this.modo() === 'conversa' && (this.tema() || this.post());
      const pede = !!(this.mensagem() || this.combinado() || this.perguntar() || deOnde);
      if (pede && this.leitura() === 'ok') untracked(() => this.seguirOEndereco());
    });
    effect(() => this.mesa.porCima.set(this.comGaveta() || this.comMenu()));
    // A tela ficou larga com a gaveta aberta: a coluna toma o lugar dela.
    effect(() => {
      if (this.cabeAColuna()) untracked(() => this.comGaveta.set(false));
    });
  }

  ngOnInit(): void {
    this.mesa.codigo.set(this.codigo());
    this.mensagens.naTela.set(this.codigo());
    void this.ler();
  }

  protected async ler(): Promise<void> {
    this.leitura.set('lendo');
    const jaTinha = !!this.conversa();
    const leitura = await this.mensagens.abrirConversa(this.codigo());
    // A que já estava na tela continua nela, mesmo que a leitura nova falhe.
    this.leitura.set(typeof leitura === 'object' && jaTinha ? 'ok' : leitura);
  }

  /** O que o endereço pede: ir até uma mensagem, contar como foi ou perguntar sobre um combinado ou um tema. */
  private seguirOEndereco(): void {
    const c = this.conversa();
    const [seq, meu, dela] = [Number(this.mensagem()), this.combinado(), this.perguntar()];
    if (seq) this.mesa.irPara(seq);
    const k = c?.combinados.find((x) => x.id === (meu ?? dela));
    if (k && meu && k.meu && k.situacao === 'aberto')
      this.mesa.janela.set({ qual: 'como-foi', combinado: k });
    else if (k) {
      const perguntando = !!dela && this.mesa.podeEscrever();
      this.mesa.irParaOCombinado(k, !perguntando);
      if (perguntando) void this.perguntarDo(k);
    }
    // Num pedido novo, quem usa o tema e a conversa do mural é a tela de escrever o pedido.
    const conversa = this.modo() === 'conversa';
    const tema = this.tema();
    if (conversa && tema && c?.temas.includes(tema) && this.mesa.podeEscrever()) {
      this.mesa.assunto.set(tema);
      this.mesa.escrever();
    }
    void this.router.navigate([], {
      queryParams: {
        combinado: null,
        mensagem: null,
        perguntar: null,
        ...(conversa ? { tema: null, post: null } : {}),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** "Perguntar como foi": a resposta já sai do cartão do combinado, mesmo que ele seja antigo. */
  private async perguntarDo(k: Combinado): Promise<void> {
    await this.mensagens.lerAte(this.codigo(), k.seq);
    const cartao = this.conversa()?.mensagens.find((m) => m.seq === k.seq);
    if (cartao && !cartao.apagada) this.mesa.responder(cartao);
  }

  // ——— O topo ———

  protected abrirSobre(): void {
    if (this.cabeAColuna()) this.guardarAEscolha(false);
    else this.comGaveta.set(true);
  }

  protected fecharAColuna(): void {
    this.guardarAEscolha(true);
  }

  private guardarAEscolha(fechou: boolean): void {
    this.fechouAColuna.set(fechou);
    try {
      if (fechou) localStorage.setItem(SEM_A_COLUNA, '1');
      else localStorage.removeItem(SEM_A_COLUNA);
    } catch {
      // Sem espaço ou navegação privada: vale só nesta visita.
    }
  }

  protected tocouNaFaixa(): void {
    const v = this.valendo();
    if (!v) return;
    if (v.chegou) this.mesa.janela.set({ qual: 'como-foi', combinado: v.combinado });
    else this.mesa.irParaOCombinado(v.combinado);
  }

  // ——— O menu ———

  protected arquivar(): void {
    const c = this.conversa();
    if (!c) return;
    const arquivada = !c.arquivada;
    void this.mensagens.arquivar(c.codigo, arquivada);
    if (arquivada) void this.voltar();
  }

  /** Sai da conversa antes de marcar: com as mensagens na tela, ela contaria como lida de novo na hora. */
  protected async naoLida(): Promise<void> {
    const codigo = this.codigo();
    await this.voltar();
    const falha = await this.mensagens.marcarNaoLida(codigo);
    if (falha) this.mensagens.dizer(falha);
  }

  protected voltar(): Promise<boolean> {
    return this.router.navigate(['/portal-lider/mensagens']);
  }

  /** Fechou a busca: o foco volta para o botão que a abriu. */
  protected fecharABusca(): void {
    this.comBusca.set(false);
    setTimeout(() => (this.lupa() ?? this.acoes())?.nativeElement.focus());
  }

  /** Escolheu uma mensagem achada: a busca sai, e o foco segue para a mensagem. */
  protected irAAchada(seq: number): void {
    this.comBusca.set(false);
    this.mesa.irPara(seq);
  }

  protected esc(): void {
    if (this.comBusca()) this.fecharABusca();
    else if (this.comGaveta()) this.comGaveta.set(false);
  }

  protected async desbloquear(): Promise<void> {
    const falha = await this.mensagens.bloquear(this.codigo(), false);
    if (falha) this.mensagens.dizer(falha);
  }

  /** A conversa ficou limpa: a lista. O pedido foi bloqueado ou denunciado: o próximo. */
  protected saiu(de: 'conversa' | 'pedido'): void {
    this.deSaida.set(true);
    if (de === 'pedido') this.depoisDeRecusar();
    else void this.router.navigate(['/portal-lider/mensagens'], { replaceUrl: true });
  }

  /** Recusou: vai para o próximo pedido ou volta para a lista. */
  protected depoisDeRecusar(): void {
    this.deSaida.set(true);
    const proximo = this.mensagens.pedidos().find((p) => p.codigo !== this.codigo());
    void this.router.navigate(
      proximo ? ['/portal-lider/mensagens', proximo.codigo] : ['/portal-lider/mensagens'],
      { replaceUrl: true },
    );
  }
}

function lerAEscolha(): boolean {
  try {
    return localStorage.getItem(SEM_A_COLUNA) === '1';
  } catch {
    return false;
  }
}
