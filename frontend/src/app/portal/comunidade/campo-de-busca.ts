import { Location, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { normalizar, rotaDoMentor } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { pertoDaPalavra } from '../texto-achado';
import { ABRIR_ESCREVER_DE_FORA } from './abrir-escrever';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { SeloDoMentor } from './selo-do-mentor';
import {
  BuscaNaComunidade,
  ConversaAchada,
  LiderAchado,
  MINIMO,
  RodaAchada,
} from './busca-na-comunidade';
import { CapaDoConteudo } from './capa-do-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { contar as contarComZero } from './dados-da-comunidade';
import { TextoMarcado } from './texto-marcado';

/** Para onde uma opção leva: uma página da comunidade ou os resultados de um termo. */
interface Destino {
  rota: string[];
  queryParams?: Params;
  fragment?: string;
  termo?: string;
}

interface Opcao<T> {
  id: string;
  indice: number;
  destino: Destino;
  item: T;
}

/** Quantos de cada tipo aparecem enquanto você digita (o resto fica nos resultados). */
const NA_LISTA = { lideres: 3, conteudos: 2, conversas: 3 };
/** Quanto esperar depois da última tecla para buscar no servidor (ms). */
const ESPERA = 250;

let proximo = 0;

/**
 * A busca da Comunidade ("Buscar na comunidade"), no topo do mural, das rodas e dos resultados. No computador, um
 * campo que abre a lista embaixo dele, como a do LinkedIn, com o resto da página escurecido; no celular, um botão que
 * abre a busca na tela inteira (?busca=1, para o voltar do aparelho fechar).
 *
 * Vazio, mostra o que você viu por último e as suas buscas recentes. A partir de 2 letras, os primeiros líderes e
 * conversas (do servidor, depois de uma pausa na digitação), os conteúdos (do catálogo) e o "Ver todos os resultados"
 * (/portal-lider/comunidade/busca). Setas sobem e descem, Enter abre (sem nada escolhido, os resultados), Esc fecha.
 */
@Component({
  selector: 'app-campo-de-busca',
  imports: [
    NgTemplateOutlet,
    Icone,
    AvatarDaComunidade,
    SeloDoMentor,
    CapaDoConteudo,
    TextoMarcado,
  ],
  templateUrl: './campo-de-busca.html',
  styleUrls: ['../jornada/jornada-base.css', './campo-de-busca.css'],
  host: {
    '(focusout)': 'saiu($event)',
    '[class.campo-sempre]': 'campo()',
    '[class.de-vidro]': 'vidro()',
  },
})
export class CampoDeBusca implements OnInit {
  /** No celular, o botão com a cara do campo (no mural e nos resultados); sem ele, o botão redondo (na roda). */
  readonly campo = input(false);
  /** Nos resultados: o campo continua com o termo buscado (a página põe); no resto, começa vazio. */
  readonly guardaTermo = input(false);
  /** Sobre a capa do perfil: o campo e o botão de vidro, como o Voltar e o Editar perfil ao lado. */
  readonly vidro = input(false);

  protected readonly busca = inject(BuscaNaComunidade);
  protected readonly estado = inject(ComunidadeDoPortal);
  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly location = inject(Location);
  private readonly documento = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly consulta = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly fmt = numero;
  /** No menu, o trecho de cada conversa começa perto da palavra achada (ele mostra só 2 linhas). */
  protected readonly perto = pertoDaPalavra;
  protected readonly prefixo = `busca-${++proximo}`;
  protected readonly idDaLista = `${this.prefixo}-lista`;

  /** No computador (64rem ou mais), o campo com a lista embaixo; abaixo disso, a busca de tela cheia. */
  protected readonly largo = signal(false);
  /** A lista do computador aberta. */
  protected readonly aberta = signal(false);
  /** A busca de tela cheia do celular aberta (?busca=1). */
  protected readonly naTela = computed(
    () => !this.largo() && this.consulta()?.get('busca') === '1',
  );

  protected readonly termo = this.busca.termo;
  protected readonly procurando = computed(() => normalizar(this.termo()).length >= MINIMO);
  /** O termo que foi ao servidor: o digitado, depois de uma pausa. */
  private readonly buscado = signal(this.termo());
  private readonly viva = this.busca.criarBusca(this.buscado, NA_LISTA.lideres);
  private readonly resultados = this.viva.resultados;
  /** Buscando (o termo ainda não foi, ou a resposta ainda não chegou). */
  protected readonly buscando = computed(
    () => this.procurando() && (this.viva.carregando() || this.buscado() !== this.termo()),
  );
  protected readonly falhaDaBusca = this.viva.erro;

  /** O que a lista mostra: sem termo, os recentes e os temas; com termo, os primeiros resultados de cada tipo. */
  protected readonly painel = computed(() => {
    let indice = 0;
    const opcao = <T>(item: T, destino: Destino): Opcao<T> => ({
      id: `${this.prefixo}-op-${indice}`,
      indice: indice++,
      destino,
      item,
    });
    if (!this.procurando()) {
      return {
        modo: 'inicio' as const,
        vistos: this.busca
          .vistos()
          .map((v) => opcao(v, v.tipo === 'lider' ? this.paraLider(v.id) : this.paraRoda(v.id))),
        recentes: this.busca.recentes().map((t) => opcao(t, this.paraResultados(t))),
      };
    }
    const r = this.resultados();
    return {
      modo: 'resultados' as const,
      lideres: r.lideres
        .slice(0, NA_LISTA.lideres)
        .map((l) => opcao<LiderAchado>(l, this.paraLider(l.membro.codigo, l.membro.mentor))),
      rodas: r.conteudos
        .slice(0, NA_LISTA.conteudos)
        .map((x) => opcao<RodaAchada>(x, this.paraRoda(x.conteudo.titulo.id))),
      conversas: r.conversas
        .slice(0, NA_LISTA.conversas)
        .map((c) => opcao<ConversaAchada>(c, this.paraConversa(c))),
      todos: r.total ? opcao(this.termo().trim(), this.paraResultados(this.termo())) : null,
      total: r.total,
      contagem: r,
    };
  });

  /** As opções na ordem das setas. */
  private readonly opcoes = computed<Destino[]>(() => {
    const p = this.painel();
    if (p.modo === 'inicio') return [...p.vistos, ...p.recentes].map((o) => o.destino);
    return [...p.lideres, ...p.rodas, ...p.conversas, ...(p.todos ? [p.todos] : [])].map(
      (o) => o.destino,
    );
  });
  /** A opção escolhida pelas setas (-1: nenhuma); volta a nenhuma quando o termo muda. */
  protected readonly ativa = linkedSignal<string, number>({
    source: this.termo,
    computation: () => -1,
  });
  protected readonly idAtiva = computed(() =>
    this.ativa() >= 0 ? `${this.prefixo}-op-${this.ativa()}` : null,
  );

  /** O que o leitor de tela ouve quando a lista muda. */
  protected readonly anuncio = computed(() => {
    const p = this.painel();
    if (p.modo === 'inicio') return '';
    if (this.buscando() && !p.total) return 'Buscando…';
    if (!p.total) return `Nada encontrado para ${this.termo().trim()}`;
    const partes = [
      contar(p.contagem.totais.lideres, 'líder', 'líderes'),
      contar(p.contagem.totais.conteudos, 'conteúdo', 'conteúdos'),
      contar(p.contagem.totais.conversas, 'conversa', 'conversas'),
    ].filter(Boolean);
    return `${partes.join(', ')}. Use as setas para escolher.`;
  });

  private readonly entrada = viewChild<ElementRef<HTMLInputElement>>('entrada');
  private readonly dialogo = viewChild<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly gatilho = viewChild<ElementRef<HTMLButtonElement>>('gatilho');
  /** Saiu da tela cheia por uma escolha (um resultado, perguntar no mural), e não pelo voltar. */
  private escolheuNaTela = false;

  constructor() {
    const consulta = this.documento.defaultView?.matchMedia('(min-width: 64rem)');
    this.largo.set(!!consulta?.matches);
    const mudou = (e: MediaQueryListEvent) => this.largo.set(e.matches);
    consulta?.addEventListener('change', mudou);
    inject(DestroyRef).onDestroy(() => consulta?.removeEventListener('change', mudou));

    // O termo vai ao servidor depois de uma pausa na digitação (abaixo de 2 letras, na hora: não há o que buscar).
    let espera: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const termo = this.termo();
      clearTimeout(espera);
      if (normalizar(termo).length < MINIMO) this.buscado.set(termo);
      else espera = setTimeout(() => this.buscado.set(termo), ESPERA);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(espera));

    // A opção escolhida pelas setas fica à vista dentro da lista.
    effect(() => {
      const id = this.idAtiva();
      if (id) this.documento.getElementById(id)?.scrollIntoView({ block: 'nearest' });
    });

    // Fechou a tela cheia sem escolher nada: o campo volta ao que era (vazio, ou o termo dos resultados) e o foco volta
    // ao botão que a abriu.
    let estavaNaTela = false;
    effect(() => {
      const naTela = this.naTela();
      if (estavaNaTela && !naTela && !this.escolheuNaTela) {
        untracked(() =>
          this.termo.set(this.guardaTermo() ? (this.consulta()?.get('q') ?? '').trim() : ''),
        );
        setTimeout(() => this.gatilho()?.nativeElement.focus());
      }
      if (naTela) this.escolheuNaTela = false;
      estavaNaTela = naTela;
    });

    // A busca de tela cheia: abre como janela (a página atrás não rola) com o cursor no campo.
    effect((limpar) => {
      const dialogo = this.dialogo()?.nativeElement;
      if (!dialogo) return;
      if (!dialogo.open) dialogo.showModal();
      untracked(() => {
        const campo = this.entrada()?.nativeElement;
        campo?.focus();
        campo?.setSelectionRange(campo.value.length, campo.value.length);
      });
      const raiz = this.documento.documentElement;
      const antes = raiz.style.overflow;
      raiz.style.overflow = 'hidden';
      limpar(() => (raiz.style.overflow = antes));
    });
  }

  ngOnInit(): void {
    // No mural e nas rodas, o campo começa vazio; nos resultados, com o termo buscado (a página põe).
    if (!this.guardaTermo() && this.consulta()?.get('busca') !== '1') this.termo.set('');
  }

  // ——— O campo ———

  protected digitou(valor: string): void {
    this.termo.set(valor);
    if (this.largo()) this.aberta.set(true);
  }

  protected abrir(): void {
    if (this.largo()) this.aberta.set(true);
  }

  protected limpar(): void {
    this.termo.set('');
    this.entrada()?.nativeElement.focus();
  }

  protected fechar(): void {
    this.aberta.set(false);
  }

  /** Fecha a lista quando o foco sai da busca (o Tab para fora, o clique em outro lugar). */
  protected saiu(evento: FocusEvent): void {
    const destino = evento.relatedTarget as Node | null;
    if (!destino || !this.host.nativeElement.contains(destino)) this.aberta.set(false);
  }

  protected tecla(evento: KeyboardEvent): void {
    const total = this.opcoes().length;
    switch (evento.key) {
      case 'ArrowDown':
        evento.preventDefault();
        this.abrir();
        if (total) this.ativa.set((this.ativa() + 1) % total);
        break;
      case 'ArrowUp':
        evento.preventDefault();
        this.abrir();
        if (total) this.ativa.set(this.ativa() <= 0 ? total - 1 : this.ativa() - 1);
        break;
      case 'Enter': {
        evento.preventDefault();
        const escolhida = this.opcoes()[this.ativa()];
        if (escolhida) this.ir(escolhida);
        else if (this.procurando()) this.ir(this.paraResultados(this.termo()));
        break;
      }
      case 'Escape':
        // Na tela cheia, o Esc é da janela (fecha); no computador, fecha a lista e, se já estava fechada, limpa.
        if (!this.largo()) return;
        evento.preventDefault();
        if (this.aberta()) this.fechar();
        else if (this.termo()) this.termo.set('');
        break;
    }
  }

  // ——— A tela cheia do celular ———

  protected abrirNaTela(): void {
    void this.router.navigate([], {
      queryParams: { busca: 1 },
      queryParamsHandling: 'merge',
      state: { ...MANTER_ROLAGEM, abriuBusca: true },
    });
  }

  /** O ←, o Esc e o voltar do aparelho: aberta por aqui, volta uma página; por um link direto, só tira o ?busca=. */
  protected fecharNaTela(): void {
    if ((history.state as { abriuBusca?: boolean } | null)?.abriuBusca) {
      this.location.back();
      return;
    }
    void this.router.navigate([], {
      queryParams: { busca: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  protected cancelou(evento: Event): void {
    evento.preventDefault();
    this.fecharNaTela();
  }

  // ——— Para onde cada opção leva ———

  /** O endereço da opção, para o link (abrir em outra aba continua funcionando). */
  protected href(d: Destino): string {
    return this.router.serializeUrl(
      this.router.createUrlTree(d.rota, { queryParams: d.queryParams, fragment: d.fragment }),
    );
  }

  protected escolheu(evento: MouseEvent, destino: Destino): void {
    if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey)
      return;
    evento.preventDefault();
    this.ir(destino);
  }

  /** Nada encontrado: a pergunta vai para o mural (a janela Escrever), onde os colegas veem. */
  protected perguntar(): void {
    const naTela = this.naTela();
    this.escolheuNaTela = naTela;
    this.aberta.set(false);
    void this.router.navigate(['/portal-lider/comunidade'], {
      queryParams: { escrever: 1 },
      state: ABRIR_ESCREVER_DE_FORA,
      replaceUrl: naTela,
    });
  }

  private ir(destino: Destino): void {
    const naTela = this.naTela();
    this.escolheuNaTela = naTela;
    if (this.procurando()) this.busca.registrarBusca(this.termo());
    if (destino.termo) {
      this.busca.registrarBusca(destino.termo);
      this.termo.set(destino.termo);
    } else {
      // Foi para um perfil, uma roda ou uma conversa: o campo fica limpo para a próxima busca.
      this.termo.set('');
    }
    this.aberta.set(false);
    this.entrada()?.nativeElement.blur();
    // Da tela cheia, o destino entra no lugar dela: o voltar leva para onde você estava antes de buscar.
    void this.router.navigate(destino.rota, {
      queryParams: destino.queryParams,
      fragment: destino.fragment,
      replaceUrl: naTela,
    });
  }

  /** O perfil do líder; o do mentor é a página dele, na parte da comunidade (sem saber que é um, a rota leva até ela). */
  private paraLider(id: string, idDoMentor: string | null = null): Destino {
    const mentor = idDoMentor ? this.catalogo.mentorPorId(idDoMentor) : null;
    return mentor
      ? { rota: rotaDoMentor(mentor), fragment: 'comunidade' }
      : { rota: ['/portal-lider/comunidade/lider', id] };
  }

  private paraRoda(id: string): Destino {
    return { rota: ['/portal-lider/comunidade'], queryParams: { conteudo: id } };
  }

  private paraConversa(c: ConversaAchada): Destino {
    return {
      rota: ['/portal-lider/comunidade/conversa', c.post.id],
      fragment: c.respostaId ? `resposta-${c.respostaId}` : undefined,
    };
  }

  /** "3 conversas · 12 líderes fazendo", de cada conteúdo achado (vazio enquanto os números chegam). */
  protected numerosDaRoda(id: string): string {
    const info = this.estado.infoDe(id);
    if (!info) return '';
    const conversas = info.conversas
      ? contarComZero(info.conversas, 'conversa', 'conversas')
      : 'Nenhuma conversa ainda';
    return info.lideres !== null
      ? `${conversas} · ${contarComZero(info.lideres, 'líder fazendo', 'líderes fazendo')}`
      : conversas;
  }

  private paraResultados(termo: string): Destino {
    const limpo = termo.trim();
    return { rota: ['/portal-lider/comunidade/busca'], queryParams: { q: limpo }, termo: limpo };
  }
}

function contar(n: number, um: string, varios: string): string {
  return n ? `${numero(n)} ${n === 1 ? um : varios}` : '';
}
