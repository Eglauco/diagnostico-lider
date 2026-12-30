import { Location, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  NavigationStart,
  Router,
  RouterLink,
} from '@angular/router';
import { map } from 'rxjs';

import { numero } from '../../compartilhado/formatos';
import { palavraDoSelo } from '../../compartilhado/planos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento } from '../../compartilhado/util';
import { fracaoDaAula } from '../aulas-na-ordem';
import { PortalAvaliacao } from '../avaliacao/portal-avaliacao';
import { PortalCapa } from '../capa/portal-capa';
import { ConversasDoConteudo } from '../comunidade/conversas-do-conteudo';
import {
  Aula,
  aulasDe,
  duracao,
  formatoDo,
  fotoDaAula,
  iniciais,
  indicadoPara,
  Material,
  MaterialFechado,
  Mentor,
  NIVEIS,
  NOME_DA_FAIXA,
  nomeEmPartes,
  qualAula,
  rotaDoMentor,
  rotuloDaAula,
  siglaDo,
  umVideoSo,
  tamanhoDoArquivo,
  Titulo,
} from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { JanelaDeCompartilhar } from '../compartilhar/janela-de-compartilhar';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { RecadoDasMensagens } from '../mensagens/recado-das-mensagens';
import { CadeadoDeLuz } from '../planos/cadeado-de-luz';
import { ondeFicou, oQueAbreJunto } from '../planos/o-que-abre';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { SinalDoPlano } from '../planos/sinal-do-plano';
import { andamentoDe } from '../previa/portal-previa';
import { PortalEstado } from '../portal-estado';
import { SeloOriginal } from '../selo-original';
import { Sobreposicoes } from '../sobreposicoes';
import { PortalVideo } from '../video/portal-video';

/** De onde sai o módulo à mostra: a aula em que a pessoa parou. */
interface DoModulo {
  titulo: Titulo | null;
  parou?: string | null;
}

/** Um material de apoio com a aula de onde ele vem (nos conteúdos com mais de uma aula). */
interface MaterialDaAula<M = Material> {
  material: M;
  aula: string;
}

/**
 * A janela de detalhes de um título, aberta por ?t= em qualquer página do portal (o link pode ser
 * compartilhado, e o voltar do navegador fecha a janela). Por cima: o trailer, o nome e os botões (o
 * Compartilhar abre outra janela por cima desta, e o trailer espera); depois, as informações, as aulas
 * por módulo (com a avaliação de cada um), as
 * conversas da sua comunidade sobre ele, os materiais de apoio, quem ensina, os títulos semelhantes e o "Sobre".
 *
 * Num conteúdo do plano pago, quem não o tem vê tudo isso igual, com o trailer. Muda o que toca: as aulas, a
 * avaliação e os materiais levam à tela do plano.
 */
@Component({
  selector: 'app-janela-detalhes',
  imports: [
    NgOptimizedImage,
    NgTemplateOutlet,
    RouterLink,
    Icone,
    SeloOriginal,
    PortalAvaliacao,
    PortalCapa,
    FocoDaFoto,
    PortalVideo,
    ConversasDoConteudo,
    JanelaDeCompartilhar,
    RecadoDasMensagens,
    SinalDoPlano,
    CadeadoDeLuz,
  ],
  templateUrl: './janela-detalhes.html',
  styleUrls: [
    '../portal-base.css',
    './janela-detalhes.css',
    './janela-detalhes-listas.css',
    './janela-detalhes-conteudo.css',
    './janela-detalhes-plano.css',
  ],
})
export class JanelaDetalhes {
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly local = inject(Location);
  private readonly raiz = inject(DOCUMENT).documentElement;
  private readonly sobreposicoes = inject(Sobreposicoes);
  protected readonly estado = inject(PortalEstado);
  private readonly conta = inject(ContaPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly planos = inject(PlanosDoPortal);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly manter = MANTER_ROLAGEM;
  protected readonly niveis = NIVEIS;
  protected readonly duracao = duracao;
  protected readonly nomeEmPartes = nomeEmPartes;
  protected readonly umVideoSo = umVideoSo;
  protected readonly fotoDaAula = fotoDaAula;
  protected readonly formatoDo = formatoDo;
  protected readonly tamanhoDoArquivo = tamanhoDoArquivo;
  protected readonly rotaDoMentor = rotaDoMentor;

  private readonly id = toSignal(this.rota.queryParamMap.pipe(map((p) => p.get('t'))), {
    initialValue: null,
  });
  protected readonly titulo = computed(() => this.catalogo.titulo(this.id()));
  protected readonly andamento = computed(() => {
    const t = this.titulo();
    return t ? andamentoDe(t, this.estado) : null;
  });
  /**
   * "Continuar" quando há onde retomar (também revendo um concluído); o concluído parado no fim
   * recomeça da primeira aula ("Ver de novo": curto para caber com os três botões redondos dele em 360 px).
   */
  protected readonly rotuloDoPlay = computed(() => {
    const t = this.titulo();
    if (this.andamento()) return 'Continuar';
    return t && this.estado.progressoDe(t.id)?.concluido ? 'Ver de novo' : 'Assistir';
  });
  /** A faixa do diagnóstico de quem assiste, quando o título foi pensado para ela ("Indicado para você"). */
  protected readonly faixaIndicada = computed(() => {
    const t = this.titulo();
    const faixa = this.conta.pessoa()?.faixa;
    return t && faixa && indicadoPara(t, faixa) ? NOME_DA_FAIXA[faixa] : null;
  });
  protected readonly semelhantes = computed(() => {
    const t = this.titulo();
    return t ? this.catalogo.semelhantes(t) : [];
  });
  /**
   * Quem ensina, com a foto e a mini bio do painel; cada um leva à página dele. Os sem cadastro
   * aparecem só com o nome, sem link (o id vazio).
   */
  protected readonly mentores = computed<Mentor[]>(() =>
    (this.titulo()?.mentores ?? []).map(
      (nome) => this.catalogo.mentor(nome) ?? { id: '', nome, miniBio: '', foto: null },
    ),
  );
  /** Os materiais de apoio de todas as aulas, na ordem das aulas; num conteúdo do plano pago, para quem não o tem, só os nomes. */
  protected readonly materiais = computed(() => this.daAulas<Material>((a) => a.materiais));
  protected readonly materiaisFechados = computed(() =>
    this.daAulas<MaterialFechado>((a) => a.materiaisFechados),
  );

  protected readonly palavraDoPlano = computed(() =>
    palavraDoSelo(this.planos.plano()?.pago ?? ''),
  );
  /** O convite do plano pago: fala de tudo o que ele abre, e não só deste conteúdo (ou de onde ela parou, se já assinou), com o preço. */
  protected readonly sobreOPlano = computed(() => {
    const t = this.titulo();
    const plano = this.planos.plano();
    if (!t || !plano) return { chamada: '', texto: '' };
    const ficou = ondeFicou(t, this.estado.progressoDe(t.id)?.aula);
    const outros = oQueAbreJunto(this.catalogo.titulos(), t).titulos.length;
    const este = outros
      ? `Este e mais ${numero(outros)} ${outros === 1 ? 'conteúdo abrem' : 'conteúdos abrem'}`
      : 'Este conteúdo abre';
    const chamada = ficou ? `Você parou ${ficou}.` : `${este} com o ${plano.pago}.`;
    if (this.planos.pausada())
      return {
        chamada,
        texto: 'Tudo volta a abrir assim que o pagamento da sua assinatura for feito.',
      };
    if (!plano.preco)
      return { chamada, texto: 'As assinaturas ainda não começaram. Veja tudo o que ele abre.' };
    return {
      chamada,
      texto: `${ficou ? `${este} com o ${plano.pago}.` : 'Todas as aulas, os materiais e os certificados.'} ${plano.preco}.`,
    };
  });

  /** O módulo à mostra: o da aula em que a pessoa parou, ou o primeiro. O que ela escolheu fica enquanto a janela mostra o mesmo título. */
  protected readonly modulo = linkedSignal<DoModulo, number>({
    source: () => ({
      titulo: this.titulo(),
      parou: this.andamento()?.aulaId,
    }),
    computation: ({ titulo, parou }, antes) =>
      antes && antes.source.titulo?.id === titulo?.id && antes.source.parou === parou
        ? antes.value
        : (titulo?.modulos?.find((m) => m.aulas.some((a) => a.id === parou))?.numero ?? 1),
  });
  protected readonly moduloAtual = computed(
    () => this.titulo()?.modulos?.find((m) => m.numero === this.modulo()) ?? null,
  );
  protected readonly escolhendoModulo = signal(false);
  protected readonly todosSemelhantes = linkedSignal({
    source: this.titulo,
    computation: () => false,
  });

  /** O trailer está montado (depois de um instante)… */
  protected readonly tocando = signal(false);
  /** …e já começou: só então a foto some. */
  protected readonly rodando = signal(false);
  protected readonly comSom = signal(false);
  /** Quem pede menos movimento começa o trailer pelo botão. */
  protected readonly parado = computed(() => semMovimento() && !this.tocando());
  /** Trocou de título (ou a janela fechou): o compartilhar do anterior não fica para o próximo. */
  protected readonly compartilhando = linkedSignal({ source: this.id, computation: () => false });

  /**
   * Fechar a janela volta no histórico só quando foi o próprio portal que acrescentou o ?t= à
   * página (a entrada de antes é a mesma página, sem a janela). Chegando por um link ou pelo
   * voltar do navegador, fechar troca o endereço pelo mesmo sem o ?t=.
   */
  private podeVoltar = false;
  private aberta = false;
  private gatilho = 'imperative';
  private urlAtual: string | null = null;

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof NavigationStart) this.gatilho = e.navigationTrigger ?? 'imperative';
      if (!(e instanceof NavigationEnd)) return;
      const anterior = this.urlAtual;
      this.urlAtual = e.urlAfterRedirects;
      const tinha = !!anterior && this.temJanela(anterior);
      if (!this.temJanela(this.urlAtual)) this.podeVoltar = false;
      else if (!tinha) this.podeVoltar = this.gatilho === 'imperative' && !!anterior;
      else if (this.gatilho !== 'imperative') this.podeVoltar = false;
    });

    effect((aoLimpar) => {
      const t = this.titulo();
      const dialogo = this.dialogo().nativeElement;
      untracked(() => {
        this.tocando.set(false);
        this.rodando.set(false);
        this.escolhendoModulo.set(false);
        if (t && !dialogo.open) {
          dialogo.showModal();
          this.aberta = true;
          this.raiz.classList.add('portal-janela');
          this.sobreposicoes.janelaAberta.set(true);
          this.sobreposicoes.fecharPrevia();
        } else if (!t && this.aberta) {
          // O ?t= saiu da URL (voltar do navegador ou outra página): só fecha, sem navegar de novo.
          if (dialogo.open) dialogo.close();
          this.aoFechar();
        }
        if (t) dialogo.scrollTop = 0;
      });
      if (t?.video && !semMovimento()) {
        const espera = setTimeout(() => this.tocando.set(true), 1200);
        aoLimpar(() => clearTimeout(espera));
      }
    });
  }

  /**
   * A janela fechou (Esc, X, clique fora ou o voltar do navegador). Roda uma vez por abertura: o
   * Esc chega pelos eventos do próprio diálogo (cancel e close), e o X e o clique fora chamam direto,
   * sem depender do evento close (que alguns navegadores atrasam ou nem disparam).
   */
  protected aoFechar(): void {
    if (!this.aberta) return;
    this.aberta = false;
    this.raiz.classList.remove('portal-janela');
    this.sobreposicoes.janelaAberta.set(false);
    this.comSom.set(false);
    if (!this.id()) return;
    if (this.podeVoltar) {
      this.podeVoltar = false;
      this.local.back();
    } else {
      void this.router.navigate([], {
        relativeTo: this.rota,
        queryParams: { t: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
        state: MANTER_ROLAGEM,
      });
    }
  }

  protected fechar(): void {
    const dialogo = this.dialogo().nativeElement;
    if (dialogo.open) dialogo.close();
    this.aoFechar();
  }

  /** Clique no escuro em volta do painel fecha a janela. */
  protected cliqueNoFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }

  protected alternarSom(): void {
    if (this.parado()) {
      this.tocando.set(true);
      this.comSom.set(true);
    } else this.comSom.update((com) => !com);
  }

  private temJanela(url: string): boolean {
    return !!this.router.parseUrl(url).queryParams['t'];
  }

  protected escolherModulo(numero: number): void {
    this.modulo.set(numero);
    this.escolhendoModulo.set(false);
  }

  protected readonly iniciais = iniciais;

  protected sigla(material: MaterialFechado): string {
    return siglaDo(material);
  }

  protected quantosMateriais(aula: Aula): number {
    return (aula.materiais?.length ?? 0) + (aula.materiaisFechados?.length ?? 0);
  }

  /** Os materiais de cada aula, com o nome dela (sem ele, no conteúdo de um vídeo só). */
  private daAulas<M>(materiais: (a: Aula) => M[] | undefined): MaterialDaAula<M>[] {
    const t = this.titulo();
    if (!t) return [];
    return aulasDe(t).flatMap((aula) =>
      (materiais(aula) ?? []).map((material) => ({
        material,
        aula: umVideoSo(t) ? '' : `${rotuloDaAula(t, aula)} · ${aula.nome}`,
      })),
    );
  }

  protected fracaoDaAula(t: Titulo, aula: Aula): number | null {
    return fracaoDaAula(t, aula, this.estado.progressoDe(t.id));
  }
}
