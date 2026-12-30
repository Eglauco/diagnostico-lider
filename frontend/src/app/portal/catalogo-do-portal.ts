import { HttpClient } from '@angular/common/http';
import { computed, DOCUMENT, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
  AulaAchada,
  buscar,
  buscarAulas,
  buscarMateriais,
  Categoria,
  Colecao,
  disponivel,
  emAlta,
  FileiraPersonalizada,
  idDaRotaDoMentor,
  MaterialAchado,
  Mentor,
  nomeDaCategoria,
  normalizar,
  semelhantes,
  TemaDoPortal,
  temasDe,
  temTop10,
  Titulo,
} from './catalogo';
import { ImagemDoCatalogo, registrarImagens } from './imagens';

/** O que /api/portal/catalogo entrega. */
interface CatalogoDaApi {
  titulos: Titulo[];
  colecoes: Colecao[];
  /** O título do topo da home (só quando está publicado). */
  destaque: string | null;
  destaqueFrase: string;
  /** As fileiras da home, na ordem: CONTINUAR, TOP10… ou COLECAO:slug, TEMA:nome, MENTOR:id, FILEIRA:id e CATEGORIA:id. */
  fileiras: string[];
  /** As fileiras montadas no painel que estão na home (só as que têm conteúdo à mostra). */
  personalizadas?: FileiraPersonalizada[];
  imagens: ImagemDoCatalogo[];
  mentores: Mentor[];
  /** Os temas criados no painel: o título da fileira de cada um e a dimensão do diagnóstico que ele trabalha. */
  temas?: TemaDoPortal[];
  /** As categorias dos conteúdos, na ordem do painel (a do menu e das páginas). */
  categorias?: Categoria[];
}

/** Com o catálogo aberto há mais que isto, a próxima entrada no portal lê de novo (sem esperar). */
const VALIDADE = 5 * 60_000;

/**
 * Os conteúdos que o painel publicou, como o portal mostra: lido uma vez ao entrar e de novo, por trás,
 * quando a pessoa volta depois de alguns minutos (o que acabou de ser publicado aparece sem recarregar).
 */
@Service()
export class CatalogoDoPortal {
  private readonly http = inject(HttpClient);
  private readonly documento = inject(DOCUMENT);
  private readonly dados = signal<CatalogoDaApi | null>(null);
  private lendo: Promise<boolean> | null = null;
  private lidoEm = 0;

  /** Não deu para ler o catálogo (e não há um lido antes). */
  readonly erro = signal(false);
  readonly carregado = computed(() => this.dados() !== null);

  readonly titulos = computed(() => this.dados()?.titulos ?? []);
  /** Os que já dá para assistir (sem os "em breve"). */
  readonly disponiveis = computed(() => this.titulos().filter(disponivel));
  readonly emBreve = computed(() => this.titulos().filter((t) => !disponivel(t)));
  readonly colecoes = computed(() => this.dados()?.colecoes ?? []);
  readonly fileiras = computed(() => this.dados()?.fileiras ?? []);
  readonly frase = computed(() => this.dados()?.destaqueFrase ?? '');
  readonly temas = computed(() => temasDe(this.titulos()));
  /** Os que levam o selo Top 10 (nenhum, enquanto o catálogo é pequeno). */
  readonly top10 = computed(() => new Set(temTop10(this.titulos()) ? emAlta(this.titulos()).map((t) => t.id) : []));
  /** O destaque escolhido no painel (nulo: cada página escolhe o seu). */
  readonly destaque = computed(() => this.titulo(this.dados()?.destaque));

  /** Quem ensina, na ordem que o painel escolheu (só quem está em algum conteúdo à mostra). */
  readonly mentores = computed(() => this.dados()?.mentores ?? []);

  /** As categorias, na ordem do painel (a do menu e das páginas), mesmo as que ainda não têm conteúdo. */
  readonly categorias = computed(() => this.dados()?.categorias ?? []);
  /** As que têm conteúdo à mostra (publicado ou em breve), na mesma ordem: as fileiras e os grupos das páginas. */
  readonly categoriasComConteudo = computed(() => {
    const usadas = new Set(this.titulos().map((t) => t.categoria));
    return this.categorias().filter((c) => usadas.has(c.id));
  });
  /** As do menu: marcadas no painel para o menu e com conteúdo à mostra. */
  readonly categoriasDoMenu = computed(() => this.categoriasComConteudo().filter((c) => c.noMenu));

  private readonly porId = computed(() => new Map(this.titulos().map((t) => [t.id, t])));
  private readonly mentoresPorNome = computed(() => new Map(this.mentores().map((m) => [m.nome, m])));

  titulo(id: string | null | undefined): Titulo | null {
    return id ? (this.porId().get(id) ?? null) : null;
  }

  categoria(id: string | null | undefined): Categoria | null {
    return this.categorias().find((c) => c.id === id) ?? null;
  }

  /** O nome de um conteúdo da categoria do título ("Trilha"). */
  nomeDaCategoria(t: Titulo): string {
    return nomeDaCategoria(t, this.categorias());
  }

  colecao(id: string | null | undefined): Colecao | null {
    return this.colecoes().find((c) => c.id === id) ?? null;
  }

  titulosDaColecao(c: Colecao): Titulo[] {
    return this.titulosDe(c.itens);
  }

  personalizada(id: string): FileiraPersonalizada | null {
    return this.dados()?.personalizadas?.find((f) => f.id === id) ?? null;
  }

  /** Os títulos na ordem dada (os que saíram do catálogo ficam de fora). */
  titulosDe(ids: string[]): Titulo[] {
    return ids.map((id) => this.titulo(id)).filter((t): t is Titulo => t !== null);
  }

  mentor(nome: string): Mentor | null {
    return this.mentoresPorNome().get(nome) ?? null;
  }

  /** O mentor da fileira MENTOR:{id} da home (só vêm os que ensinam em algum conteúdo à mostra). */
  mentorPorId(id: string): Mentor | null {
    return this.mentores().find((m) => m.id === id) ?? null;
  }

  /** O mentor da página /mentores/{id}-{nome} (vale o id: o nome pode ter mudado no painel). */
  mentorDaRota(parte: string | null | undefined): Mentor | null {
    const id = idDaRotaDoMentor(parte);
    return id ? this.mentorPorId(id) : null;
  }

  /** Os conteúdos em que o mentor ensina: os que já dá para assistir (os mais vistos antes), depois os em breve. */
  conteudosDoMentor(m: Mentor): Titulo[] {
    const dele = this.titulos().filter((t) => t.mentores.includes(m.nome));
    return [...dele.filter(disponivel).sort((a, b) => b.popularidade - a.popularidade), ...dele.filter((t) => !disponivel(t))];
  }

  /** Os mentores pelo nome ou pela especialidade (sem acento nem caixa), na ordem do painel. */
  buscarMentores(termo: string): Mentor[] {
    const partes = normalizar(termo).split(/\s+/).filter(Boolean);
    if (!partes.length) return [];
    return this.mentores().filter((m) => {
      const texto = normalizar(`${m.nome} ${m.especialidade ?? ''}`);
      return partes.every((p) => texto.includes(p));
    });
  }

  /** O tema da fileira TEMA:{nome} da home, com o título que o painel deu a ela. */
  tema(nome: string): TemaDoPortal | null {
    return this.dados()?.temas?.find((t) => t.nome === nome) ?? null;
  }

  /** Os temas ligados a uma dimensão do diagnóstico (pelo código: DIRECAO…), para a indicação de cada líder. */
  temasDaDimensao(codigo: string): string[] {
    return (this.dados()?.temas ?? []).filter((t) => t.dimensao === codigo).map((t) => t.nome);
  }

  semelhantes(t: Titulo, quantos = 9): Titulo[] {
    return semelhantes(t, this.titulos(), quantos);
  }

  buscar(termo: string): Titulo[] {
    return buscar(termo, this.titulos());
  }

  buscarAulas(termo: string): AulaAchada[] {
    return buscarAulas(termo, this.titulos());
  }

  buscarMateriais(termo: string): MaterialAchado[] {
    return buscarMateriais(termo, this.titulos());
  }

  /**
   * Garante o catálogo antes de abrir uma página do portal: na primeira vez espera a leitura; depois,
   * devolve o que já tem e, se estiver velho, lê de novo por trás. Nunca falha: sem catálogo, o
   * portal mostra o aviso com "Tentar de novo".
   */
  async garantir(): Promise<void> {
    if (!this.dados()) {
      await this.ler();
    } else if (Date.now() - this.lidoEm > VALIDADE) {
      void this.ler();
    }
  }

  /** Lê de novo agora (o "Tentar de novo"). */
  ler(): Promise<boolean> {
    this.lendo ??= firstValueFrom(this.http.get<CatalogoDaApi>('/api/portal/catalogo'))
      .then((lido) => {
        registrarImagens(lido.imagens, this.documento);
        this.dados.set(lido);
        this.lidoEm = Date.now();
        this.erro.set(false);
        return true;
      })
      .catch(() => {
        if (!this.dados()) this.erro.set(true);
        return false;
      })
      .finally(() => (this.lendo = null));
    return this.lendo;
  }
}
