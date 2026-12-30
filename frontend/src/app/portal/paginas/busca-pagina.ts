import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import {
  formatoDo,
  fotoDaAula,
  iniciais,
  nomeEmPartes,
  rotaDoMentor,
  rotuloDaAula,
  siglaDo,
  tamanhoDoArquivo,
  umVideoSo,
} from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { TextoMarcado } from '../comunidade/texto-marcado';
import { PortalGrade } from '../grade/portal-grade';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { marcar, pertoDaPalavra } from '../texto-achado';

/** Quantas aulas e quantos materiais aparecem antes do "Ver todas". */
const PRIMEIRAS = 6;
/** Com mais conteúdos que isso, a grade empurra as aulas para baixo: o topo ganha o atalho para elas. */
const GRADE_LONGA = 4;

/** "1 aula", "12 aulas". */
const contar = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/**
 * Os resultados da busca do cabeçalho (?q=), atualizados enquanto a pessoa digita: primeiro os mentores (pelo nome ou
 * pela especialidade), que levam à página de cada um; depois os conteúdos; depois as aulas e os materiais de apoio em que
 * o termo apareceu, com ele em destaque (a aula abre no player, o material abre o arquivo). Quem está no plano gratuito vê tudo, com o
 * cadeado dourado no que é do plano pago, e pode ficar só com o que abre ("Só os grátis"). No fim, a mesma busca na
 * Comunidade (colegas, rodas e conversas), que tem a sua própria busca.
 */
@Component({
  selector: 'app-busca-pagina',
  imports: [NgOptimizedImage, RouterLink, PortalGrade, Icone, FocoDaFoto, TextoMarcado],
  templateUrl: './busca-pagina.html',
  styleUrls: ['./paginas.css', './busca-pagina.css'],
})
export class BuscaPagina {
  readonly q = input<string>();

  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly planos = inject(PlanosDoPortal);
  private readonly injector = inject(Injector);
  private readonly janela = inject(DOCUMENT).defaultView;
  protected readonly iniciais = iniciais;
  protected readonly rotaDoMentor = rotaDoMentor;
  protected readonly fmt = numero;
  protected readonly contar = contar;
  protected readonly primeiras = PRIMEIRAS;

  private readonly termo = computed(() => (this.q() ?? '').trim());
  /** Só o que abre no plano gratuito. Fica ligado enquanto a pessoa busca outras palavras. */
  protected readonly soGratis = signal(false);
  private readonly filtra = computed(() => this.soGratis() && this.planos.gratuito());
  private readonly achados = computed(() => this.catalogo.buscar(this.termo()));
  /** O botão do filtro aparece quando ele muda alguma coisa. */
  protected readonly comFiltro = computed(
    () => this.planos.gratuito() && this.achados().some((t) => t.bloqueado),
  );
  protected readonly resultados = computed(() =>
    this.filtra() ? this.achados().filter((t) => !t.bloqueado) : this.achados(),
  );
  protected readonly mentores = computed(() => this.catalogo.buscarMentores(this.termo()));
  protected readonly temas = computed(() =>
    [...new Set(this.resultados().flatMap((t) => t.temas))].slice(0, 6),
  );

  protected readonly aulas = computed(() => {
    const termo = this.termo();
    const achadas = this.catalogo.buscarAulas(this.termo());
    const lista = this.filtra() ? achadas.filter((a) => !a.titulo.bloqueado) : achadas;
    return lista.map(({ titulo, aula }) => ({
      titulo,
      aula,
      chave: `${titulo.id}/${aula.id}`,
      foto: fotoDaAula(titulo, aula),
      onde: [rotuloDaAula(titulo, aula), nomeEmPartes(titulo.nome)[0]].filter(Boolean).join(' · '),
      nome: marcar(aula.nome, termo),
      resumo: pertoDaPalavra(marcar(aula.resumo, termo), 40),
    }));
  });

  protected readonly materiais = computed(() => {
    const termo = this.termo();
    const achados = this.catalogo.buscarMateriais(this.termo());
    const lista = this.filtra() ? achados.filter((m) => m.material.url) : achados;
    return lista.map(({ titulo, aula, material }) => {
      const formato = formatoDo(material);
      const tamanho = tamanhoDoArquivo(material.bytes);
      const daAula = umVideoSo(titulo)
        ? `de ${titulo.nome}`
        : `da aula ${aula.nome}, de ${titulo.nome}`;
      return {
        titulo,
        material,
        formato,
        sigla: siglaDo(material),
        nome: marcar(material.nome, termo),
        onde: umVideoSo(titulo) ? titulo.nome : `${nomeEmPartes(titulo.nome)[0]} · ${aula.nome}`,
        detalhe: `${formato} · ${tamanho}`,
        rotulo: `Abrir ${material.nome} (${formato}, ${tamanho}), ${daAula}, em outra aba`,
      };
    });
  });

  /** "Ver todas" vale só para a busca em que foi tocado. */
  protected readonly todasAsAulas = linkedSignal({ source: this.termo, computation: () => false });
  protected readonly todosOsMateriais = linkedSignal({
    source: this.termo,
    computation: () => false,
  });
  protected readonly aulasVisiveis = computed(() =>
    this.todasAsAulas() ? this.aulas() : this.aulas().slice(0, PRIMEIRAS),
  );
  protected readonly materiaisVisiveis = computed(() =>
    this.todosOsMateriais() ? this.materiais() : this.materiais().slice(0, PRIMEIRAS),
  );

  /** O atalho do topo, quando a grade de conteúdos é longa e há aulas ou materiais embaixo dela. */
  protected readonly atalho = computed(
    () =>
      this.resultados().length > GRADE_LONGA &&
      (this.aulas().length > 0 || this.materiais().length > 0),
  );
  protected readonly nada = computed(
    () =>
      !!this.termo() &&
      !this.resultados().length &&
      !this.mentores().length &&
      !this.aulas().length &&
      !this.materiais().length,
  );

  private readonly secaoAulas = viewChild<ElementRef<HTMLElement>>('secaoAulas');
  private readonly secaoMateriais = viewChild<ElementRef<HTMLElement>>('secaoMateriais');

  /** O atalho do topo: rola até a seção e leva o foco ao título dela. */
  protected irPara(qual: 'aulas' | 'materiais'): void {
    const secao = (qual === 'aulas' ? this.secaoAulas() : this.secaoMateriais())?.nativeElement;
    if (!secao) return;
    const calmo = this.janela?.matchMedia('(prefers-reduced-motion: reduce)').matches ?? true;
    secao.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth', block: 'start' });
    secao.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  /** Mostra a lista inteira e leva o foco ao primeiro item que apareceu (o botão some). */
  protected verTodas(qual: 'aulas' | 'materiais', lista: HTMLElement): void {
    (qual === 'aulas' ? this.todasAsAulas : this.todosOsMateriais).set(true);
    afterNextRender(
      () => lista.querySelectorAll<HTMLElement>(':scope > li > :is(a, button)')[PRIMEIRAS]?.focus(),
      {
        injector: this.injector,
      },
    );
  }
}
