import { Location, NgOptimizedImage } from '@angular/common';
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

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento } from '../../compartilhado/util';
import { PortalAvaliacao } from '../avaliacao/portal-avaliacao';
import { PortalCapa } from '../capa/portal-capa';
import { ConversasDoConteudo } from '../comunidade/conversas-do-conteudo';
import {
  Aula,
  duracao,
  formatoDo,
  fotoDaAula,
  iniciais,
  indicadoPara,
  Material,
  Mentor,
  NIVEIS,
  NOME_DA_FAIXA,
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
import { andamentoDe } from '../previa/portal-previa';
import { PortalEstado } from '../portal-estado';
import { SeloOriginal } from '../selo-original';
import { Sobreposicoes } from '../sobreposicoes';
import { PortalVideo } from '../video/portal-video';

/** Um material de apoio com a aula de onde ele vem (nos conteúdos com mais de uma aula). */
interface MaterialDaAula {
  material: Material;
  aula: string;
}

/**
 * A janela de detalhes de um título, aberta por ?t= em qualquer página do portal (o link pode ser
 * compartilhado, e o voltar do navegador fecha a janela). Por cima: o trailer, o nome e os botões (o
 * Compartilhar abre outra janela por cima desta, e o trailer espera); depois, as informações, as aulas
 * por módulo (com a avaliação de cada um), as
 * conversas da sua comunidade sobre ele, os materiais de apoio, quem ensina, os títulos semelhantes e o "Sobre".
 */
@Component({
  selector: 'app-janela-detalhes',
  imports: [
    NgOptimizedImage,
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
  ],
  templateUrl: './janela-detalhes.html',
  styleUrls: [
    '../portal-base.css',
    './janela-detalhes.css',
    './janela-detalhes-listas.css',
    './janela-detalhes-conteudo.css',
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
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly manter = MANTER_ROLAGEM;
  protected readonly niveis = NIVEIS;
  protected readonly duracao = duracao;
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
  /** Os materiais de apoio de todas as aulas, na ordem das aulas. */
  protected readonly materiais = computed<MaterialDaAula[]>(() => {
    const t = this.titulo();
    if (!t) return [];
    return (t.modulos ?? []).flatMap((m) =>
      m.aulas.flatMap((aula) =>
        (aula.materiais ?? []).map((material) => ({
          material,
          aula: umVideoSo(t) ? '' : `${rotuloDaAula(t, aula)} · ${aula.nome}`,
        })),
      ),
    );
  });

  /** O módulo à mostra: o da aula em que a pessoa parou, ou o primeiro. */
  protected readonly modulo = linkedSignal(() => {
    const t = this.titulo();
    const aula = this.andamento()?.aulaId;
    return t?.modulos?.find((m) => m.aulas.some((a) => a.id === aula))?.numero ?? 1;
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

  private temJanela(url: string): boolean {
    return !!this.router.parseUrl(url).queryParams['t'];
  }

  protected escolherModulo(numero: number): void {
    this.modulo.set(numero);
    this.escolhendoModulo.set(false);
  }

  protected readonly iniciais = iniciais;

  protected sigla(material: Material): string {
    return siglaDo(material);
  }

  protected fracaoDaAula(t: Titulo, aula: Aula): number | null {
    const p = this.estado.progressoDe(t.id);
    if (!p) return null;
    if (p.concluido) return 1;
    const aulas = t.modulos?.flatMap((m) => m.aulas) ?? [];
    const indiceAtual = aulas.findIndex((a) => a.id === p.aula);
    const indice = aulas.findIndex((a) => a.id === aula.id);
    if (indice < indiceAtual) return 1;
    if (indice === indiceAtual) return this.estado.fracao(t.id);
    return null;
  }
}
