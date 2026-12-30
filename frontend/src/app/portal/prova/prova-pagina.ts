import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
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
import { Router, RouterLink } from '@angular/router';

import { avaliacoesQueFaltam, depoisDaAvaliacao, vistasDe } from '../aulas-vistas';
import { Pergunta, umVideoSo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { DadosDosCertificados } from '../jornada/dados-dos-certificados';
import { notaDe, passouCom, PortalEstado } from '../portal-estado';
import { BarraDoSuporte } from '../suporte/barra-do-suporte';
import { CAMINHO, SuporteDoPortal } from '../suporte/suporte-do-portal';
import { aparelhoDe } from '../uso-do-portal';
import {
  EmPausa,
  novaChave,
  ResultadoDaTentativa,
  TentativaPronta,
  TentativasDoPortal,
} from './tentativas-do-portal';

const LETRAS = 'ABCDEFGHIJ';

/** A avaliação respondida, à espera da nota, com a nota ou sem conseguir a nota. */
type Etapa = 'perguntas' | 'corrigindo' | 'erro' | 'nota';
/** Por que a nota não veio: a rede (dá para tentar de novo), a avaliação mudou ou saiu do portal, ou o envio não valeu. */
type ErroDaNota = 'rede' | 'saiu' | 'invalida';

/**
 * A avaliação de um módulo do conteúdo: uma pergunta por vez, sem dizer se acertou (dá para voltar e
 * trocar a resposta) e, no fim, só a nota, que o servidor dá (o portal não sabe o gabarito). As
 * respostas certas não aparecem em momento nenhum: assim a avaliação continua valendo para os
 * colegas. A última nota fica na conta (aparece nos detalhes do conteúdo e no player) e o painel vê
 * a nota de cada tentativa. No conteúdo de um vídeo só, é "a avaliação", sem falar em módulo. Fica
 * fora do layout, sem o cabeçalho do portal: a atenção vai toda para a pergunta. Só o Suporte aparece, no alto, e quando é a vez
 * da pessoa: ela vai até a conversa e, na volta, continua da mesma pergunta.
 */
@Component({
  selector: 'app-prova-pagina',
  imports: [RouterLink, Icone, BarraDoSuporte],
  host: { '[style.--pl-no-alto]': "suporte.chamando() ? '64px' : null" },
  templateUrl: './prova-pagina.html',
  styleUrls: ['./prova-pagina.css', './prova-pergunta.css', './prova-resultado.css'],
})
export class ProvaPagina {
  readonly id = input.required<string>();
  readonly modulo = input.required<string>();

  private readonly router = inject(Router);
  private readonly local = inject(Location);
  private readonly injector = inject(Injector);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly tentativas = inject(TentativasDoPortal);
  protected readonly estado = inject(PortalEstado);
  protected readonly suporte = inject(SuporteDoPortal);
  /** Passou na última avaliação que faltava: o certificado do conteúdo sai aqui mesmo. */
  protected readonly certificados = inject(DadosDosCertificados);
  private readonly enunciado = viewChild<ElementRef<HTMLElement>>('enunciado');
  private readonly placar = viewChild<ElementRef<HTMLElement>>('placar');
  private readonly aviso = viewChild<ElementRef<HTMLElement>>('aviso');
  /** Se a pessoa chegou aqui de dentro do portal (aí o voltar do histórico a leva de volta). */
  private readonly navegou = !!this.router.lastSuccessfulNavigation();
  private readonly janela = inject(DOCUMENT).defaultView;

  protected readonly semCatalogo = this.catalogo.erro;
  protected readonly umVideoSo = umVideoSo;
  protected readonly titulo = computed(() => {
    const t = this.catalogo.titulo(this.id());
    return t && t.selo !== 'Em breve' ? t : null;
  });
  protected readonly numero = computed(() => Number(this.modulo()));
  protected readonly mod = computed(
    () => this.titulo()?.modulos?.find((m) => m.numero === this.numero()) ?? null,
  );
  protected readonly perguntas = computed(() => this.mod()?.perguntas ?? []);
  /** Por que não há avaliação para mostrar (nulo: há). */
  protected readonly problema = computed(() => {
    if (!this.titulo()) {
      return this.semCatalogo()
        ? 'Não deu para carregar os conteúdos. Confira a sua conexão e tente de novo.'
        : 'Esta avaliação não existe ou saiu do portal.';
    }
    return this.perguntas().length ? null : 'Este módulo ainda não tem avaliação.';
  });
  protected readonly proximoModulo = computed(() => {
    const modulos = this.titulo()?.modulos ?? [];
    const i = modulos.findIndex((m) => m.numero === this.numero());
    return i >= 0 ? (modulos[i + 1] ?? null) : null;
  });
  /** Para onde seguir com a nota: a próxima aula que falta ver, ou a que ficou para trás (nulo: já viu todas). */
  protected readonly seguir = computed(() => {
    const t = this.titulo();
    return t && depoisDaAvaliacao(t, this.numero(), vistasDe(t, this.estado.progressoDe(t.id)));
  });

  protected readonly indice = signal(0);
  /** As alternativas marcadas: pergunta → alternativa. Até pedir a nota, dá para voltar e trocar. */
  protected readonly respostas = signal<Record<string, string>>({});
  protected readonly etapa = signal<Etapa>('perguntas');
  protected readonly erro = signal<ErroDaNota>('rede');
  protected readonly resultado = signal<ResultadoDaTentativa | null>(null);

  protected readonly pergunta = computed<Pergunta | null>(
    () => this.perguntas()[this.indice()] ?? null,
  );
  protected readonly marcada = computed(() => {
    const p = this.pergunta();
    return p ? (this.respostas()[p.id] ?? null) : null;
  });
  protected readonly ultima = computed(() => this.indice() >= this.perguntas().length - 1);
  protected readonly nota = computed(() => {
    const r = this.resultado();
    return r ? notaDe(r.acertos, r.total) : '';
  });
  protected readonly passou = computed(() => {
    const r = this.resultado();
    return !!r && passouCom(r.acertos, r.total);
  });
  protected readonly recado = computed(() => {
    const r = this.resultado();
    if (!r) return '';
    if (this.passou()) {
      const nota =
        r.acertos === r.total ? 'Nenhum erro. Este módulo está na mão.' : 'Bom resultado.';
      return `${nota} ${this.oQueVem()}`;
    }
    return 'Para passar, a nota precisa ser 7,0 ou mais. Reveja as aulas e tente de novo quando quiser: vale a melhor nota.';
  });
  /** Depois de passar: as aulas que faltam ver, as outras avaliações ou nada. */
  private oQueVem(): string {
    const t = this.titulo()!;
    const passou = (modulo: number) => {
      const p = this.estado.provaDe(t.id, modulo);
      return modulo === this.numero() || (!!p && passouCom(p.acertos, p.total));
    };
    const outras = avaliacoesQueFaltam(t, passou);
    return (
      this.seguir()?.recado ?? (outras ? `${outras}.` : 'Você fechou as avaliações deste conteúdo.')
    );
  }

  /** A primeira aula do módulo, para rever antes de tentar de novo. */
  protected readonly primeiraAula = computed(() => this.mod()?.aulas[0]?.id ?? null);

  protected readonly letras = LETRAS;

  /** A tentativa da vez: a chave dela, quando começou e o tempo em cada pergunta (em segundos). */
  private chave = novaChave();
  private comecou = performance.now();
  private desdeAPergunta = performance.now();
  private tempos: Record<string, number> = {};
  private pronta: TentativaPronta | null = null;

  constructor() {
    // Ao abrir: a avaliação deste módulo que terminou e ficou sem nota (a rede caiu, a sessão venceu)
    // volta com as respostas e a nota é pedida de novo. Senão, o tempo começa a contar agora.
    let conferiu = false;
    effect(() => {
      const t = this.titulo();
      const email = this.conta.pessoa()?.email;
      if (conferiu || !t || !email || !this.perguntas().length) return;
      conferiu = true;
      untracked(() => {
        const guardada = this.tentativas.semNota(t.id, this.numero());
        const pausa = this.tentativas.sairDaPausa(t.id, this.numero());
        if (guardada) this.retomar(guardada);
        else if (pausa) this.continuar(pausa);
        else this.comecou = this.desdeAPergunta = performance.now();
      });
    });
    inject(DestroyRef).onDestroy(() => this.pausar());
  }

  /** Saiu para responder ao Suporte, no meio das perguntas. */
  private pausar(): void {
    const para = this.router.currentNavigation()?.finalUrl?.toString() ?? '';
    if (this.etapa() !== 'perguntas' || !para.startsWith(CAMINHO)) return;
    this.contarTempo();
    this.tentativas.emPausa = {
      conteudo: this.id(),
      modulo: this.numero(),
      chave: this.chave,
      indice: this.indice(),
      respostas: this.respostas(),
      tempos: this.tempos,
      duracao: performance.now() - this.comecou,
    };
  }

  private continuar(p: EmPausa): void {
    this.chave = p.chave;
    this.tempos = p.tempos;
    this.respostas.set(p.respostas);
    this.indice.set(Math.min(p.indice, this.perguntas().length - 1));
    this.desdeAPergunta = performance.now();
    this.comecou = this.desdeAPergunta - p.duracao;
  }

  protected marcar(alternativa: string): void {
    const p = this.pergunta();
    if (p) this.respostas.update((r) => ({ ...r, [p.id]: alternativa }));
  }

  /** O botão de baixo: a próxima pergunta ou, na última, a nota. */
  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (!this.marcada() || this.etapa() !== 'perguntas') return;
    if (this.ultima()) void this.pedirANota();
    else this.irPara(this.indice() + 1);
  }

  protected voltar(): void {
    if (this.indice() > 0) this.irPara(this.indice() - 1);
  }

  /** Depois de um erro, volta às perguntas com as respostas marcadas. */
  protected revisar(): void {
    this.etapa.set('perguntas');
    this.desdeAPergunta = performance.now();
    this.focar(this.enunciado);
  }

  protected tentarDeNovo(): void {
    if (this.pronta) void this.corrigir(this.pronta);
  }

  /** Outra tentativa, do zero (a que ficou sem nota, se houver, é esquecida). */
  protected refazer(): void {
    if (this.pronta && this.etapa() !== 'nota') this.tentativas.esquecer(this.pronta.chave);
    this.pronta = null;
    this.chave = novaChave();
    this.tempos = {};
    this.comecou = this.desdeAPergunta = performance.now();
    this.respostas.set({});
    this.resultado.set(null);
    this.indice.set(0);
    this.etapa.set('perguntas');
    this.focar(this.enunciado);
    this.janela?.scrollTo({ top: 0 });
  }

  /** Sair: para onde a pessoa estava, ou para os detalhes do conteúdo. */
  protected sair(): void {
    if (this.navegou) this.local.back();
    else void this.router.navigate(['/portal-lider'], { queryParams: { t: this.id() } });
  }

  protected lerCatalogo(): void {
    void this.catalogo.ler();
  }

  private irPara(indice: number): void {
    this.contarTempo();
    this.indice.set(indice);
    this.focar(this.enunciado);
  }

  /** Soma à pergunta da vez o tempo desde que ela apareceu. */
  private contarTempo(): void {
    const p = this.pergunta();
    const agora = performance.now();
    if (p) this.tempos[p.id] = (this.tempos[p.id] ?? 0) + (agora - this.desdeAPergunta) / 1000;
    this.desdeAPergunta = agora;
  }

  private pedirANota(): Promise<void> {
    const t = this.titulo();
    if (!t) return Promise.resolve();
    this.contarTempo();
    const respostas = this.respostas();
    return this.corrigir({
      chave: this.chave,
      conteudo: t.id,
      modulo: this.numero(),
      duracao: (performance.now() - this.comecou) / 1000,
      aparelho: aparelhoDe(this.janela),
      respostas: this.perguntas().map((p) => ({
        pergunta: p.id,
        alternativa: respostas[p.id] ?? null,
        segundos: this.tempos[p.id] ?? 0,
      })),
    });
  }

  /** A avaliação que terminou sem nota: as respostas e os tempos voltam, e a nota é pedida de novo. */
  private retomar(tentativa: TentativaPronta): void {
    this.chave = tentativa.chave;
    const marcadas: Record<string, string> = {};
    for (const r of tentativa.respostas) {
      if (r.alternativa) marcadas[r.pergunta] = r.alternativa;
      this.tempos[r.pergunta] = r.segundos;
    }
    this.respostas.set(marcadas);
    this.indice.set(Math.max(0, this.perguntas().length - 1));
    void this.corrigir(tentativa);
  }

  private async corrigir(tentativa: TentativaPronta): Promise<void> {
    this.pronta = tentativa;
    this.etapa.set('corrigindo');
    this.janela?.scrollTo({ top: 0 });
    try {
      const r = await this.tentativas.corrigir(tentativa);
      this.estado.salvarProva(tentativa.conteudo, tentativa.modulo, r.acertos, r.total);
      this.resultado.set(r);
      this.etapa.set('nota');
      this.focar(this.placar);
      this.certificados.erroAoAbrir.set(null);
      void this.certificados.atualizar(true);
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : 0;
      this.erro.set(status === 404 ? 'saiu' : status === 400 ? 'invalida' : 'rede');
      this.etapa.set('erro');
      this.focar(this.aviso);
    }
  }

  private focar(alvo: () => ElementRef<HTMLElement> | undefined): void {
    afterNextRender(() => alvo()?.nativeElement.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}
