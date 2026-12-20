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
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import {
  formatoDo,
  fotoDaAula,
  iniciais,
  normalizar,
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
import { destacar, Pedaco, pertoDaPalavra, termosDe } from '../texto-achado';

/** Quantas aulas e quantos materiais aparecem antes do "Ver todas". */
const PRIMEIRAS = 6;
/** Com mais conteúdos que isso, a grade empurra as aulas para baixo: o topo ganha o atalho para elas. */
const GRADE_LONGA = 4;

/**
 * O termo em destaque: a frase inteira, quando ela aparece inteira; senão, cada palavra, menos as de 1 ou 2 letras ("a",
 * "de"), que marcariam o texto todo (elas só ficam quando são tudo o que foi buscado).
 */
function marcar(texto: string, termo: string): Pedaco[] {
  const termos = termosDe(termo);
  const frase = termos.join(' ');
  if (termos.length > 1 && normalizar(texto).includes(frase)) return destacar(texto, [frase]);
  const longas = termos.filter((p) => p.length >= 3);
  return destacar(texto, longas.length ? longas : termos);
}

/** "1 aula", "12 aulas". */
const contar = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/**
 * Os resultados da busca do cabeçalho (?q=), atualizados enquanto a pessoa digita: primeiro os mentores (pelo nome ou
 * pela especialidade), que levam à página de cada um; depois os conteúdos; depois as aulas e os materiais de apoio em que
 * o termo apareceu, com ele em destaque (a aula abre no player, o material abre o arquivo). No fim, a mesma busca na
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
  private readonly injector = inject(Injector);
  private readonly janela = inject(DOCUMENT).defaultView;
  protected readonly iniciais = iniciais;
  protected readonly rotaDoMentor = rotaDoMentor;
  protected readonly fmt = numero;
  protected readonly contar = contar;
  protected readonly primeiras = PRIMEIRAS;

  private readonly termo = computed(() => (this.q() ?? '').trim());
  protected readonly resultados = computed(() => this.catalogo.buscar(this.termo()));
  protected readonly mentores = computed(() => this.catalogo.buscarMentores(this.termo()));
  protected readonly temas = computed(() =>
    [...new Set(this.resultados().flatMap((t) => t.temas))].slice(0, 6),
  );

  protected readonly aulas = computed(() => {
    const termo = this.termo();
    return this.catalogo.buscarAulas(this.termo()).map(({ titulo, aula }) => ({
      titulo,
      aula,
      chave: `${titulo.id}/${aula.id}`,
      foto: fotoDaAula(titulo, aula),
      onde: [titulo.nome, rotuloDaAula(titulo, aula)].filter(Boolean).join(' · '),
      nome: marcar(aula.nome, termo),
      resumo: pertoDaPalavra(marcar(aula.resumo, termo), 40),
    }));
  });

  protected readonly materiais = computed(() => {
    const termo = this.termo();
    return this.catalogo.buscarMateriais(this.termo()).map(({ titulo, aula, material }) => {
      const formato = formatoDo(material);
      const tamanho = tamanhoDoArquivo(material.bytes);
      const daAula = umVideoSo(titulo)
        ? `de ${titulo.nome}`
        : `da aula ${aula.nome}, de ${titulo.nome}`;
      return {
        material,
        formato,
        sigla: siglaDo(material),
        nome: marcar(material.nome, termo),
        onde: umVideoSo(titulo) ? titulo.nome : `${titulo.nome} · ${aula.nome}`,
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
      () => lista.querySelectorAll<HTMLElement>(':scope > li > a')[PRIMEIRAS]?.focus(),
      {
        injector: this.injector,
      },
    );
  }
}
