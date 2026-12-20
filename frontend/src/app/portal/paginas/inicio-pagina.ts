import { Component, computed, inject } from '@angular/core';

import { Colecao, comNome, ehNovidade, emAlta, maisNovos, Mentor, NOME_DA_FAIXA, rotaDoMentor, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PortalColecao } from '../colecao/portal-colecao';
import { ContaPortal } from '../conta/conta-portal';
import { PortalDestaque } from '../destaque/portal-destaque';
import { PortalFileira } from '../fileira/portal-fileira';
import { PortalEstado } from '../portal-estado';
import { Variante } from '../sobreposicoes';
import { PortalACaminho } from './portal-a-caminho';

export interface Fileira {
  nome: string;
  itens: Titulo[];
  variante?: Variante;
  /** No lugar de uma fileira comum, a faixa de coleção em destaque. */
  colecao?: Colecao;
  /** O que identifica a fileira na página quando o nome pode se repetir (as montadas no painel). */
  chave?: string;
  /** A linha embaixo do nome (as montadas no painel). */
  frase?: string;
  /** Numerada pela ordem do painel, não por um ranking (o leitor de tela ouve "1º", não "1º lugar"). */
  ordem?: boolean;
  /** A fileira de um mentor: a foto dele vai antes do nome, e o nome leva à página dele. */
  mentor?: Mentor;
}

/** As fileiras da home enquanto o painel não escolhe outras (depois delas, uma por categoria, na ordem do painel). */
const FILEIRAS_PADRAO = ['CONTINUAR', 'INDICADOS', 'TOP10', 'NOVIDADES', 'MINHA_LISTA', 'ORIGINAIS'];
/** O começo do código da fileira de uma categoria: CATEGORIA:{id}. */
const CATEGORIA = 'CATEGORIA:';

const maisVistos = (a: Titulo, b: Titulo) => b.popularidade - a.popularidade;

/**
 * O início: o destaque (o do painel; sem ele, o mais visto entre os indicados para a faixa de quem
 * entrou), os conteúdos indicados para a pessoa e as fileiras na ordem do painel, das pessoais (continuar, indicados para a faixa e para a
 * dimensão mais fraca) às gerais. Fileira sem título não aparece. Antes do primeiro conteúdo publicado,
 * a página diz que os conteúdos estão a caminho (e mostra os já anunciados).
 */
@Component({
  selector: 'app-inicio-pagina',
  imports: [PortalColecao, PortalDestaque, PortalFileira, PortalACaminho],
  template: `
    @if (destaque(); as d) {
      <app-portal-destaque [titulo]="d" [frase]="frase()" />
    } @else {
      <app-portal-a-caminho
        titulo="Os primeiros conteúdos estão a caminho"
        texto="A Alê Prates e a equipe estão preparando os conteúdos do portal. Quando o primeiro estrear, ele aparece aqui e no sino, lá em cima."
      />
    }
    <div class="pl-fileiras">
      @for (fileira of fileiras(); track fileira.chave ?? fileira.nome) {
        @if (fileira.colecao; as colecao) {
          <app-portal-colecao [colecao]="colecao" />
        } @else {
          <app-portal-fileira
            [nome]="fileira.nome"
            [frase]="fileira.frase ?? ''"
            [itens]="fileira.itens"
            [variante]="fileira.variante ?? 'padrao'"
            [ordem]="fileira.ordem ?? false"
            [mentor]="fileira.mentor ?? null"
            [link]="fileira.mentor ? rotaDoMentor(fileira.mentor) : null"
          />
        }
      }
    </div>
  `,
  styleUrl: './paginas.css',
})
export class InicioPagina {
  private readonly estado = inject(PortalEstado);
  private readonly conta = inject(ContaPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly rotaDoMentor = rotaDoMentor;

  protected readonly destaque = computed(() => {
    const escolhido = this.catalogo.destaque();
    if (escolhido) return escolhido;
    const disponiveis = this.catalogo.disponiveis();
    const pessoa = this.conta.pessoa();
    const faixa = pessoa?.faixa;
    // Sem diagnóstico, quem acompanha líderes (o gestor) vê primeiro o que é para quem lidera líderes.
    const indicados = faixa
      ? disponiveis.filter((t) => t.faixas.includes(faixa))
      : pessoa?.papeis.includes('GESTOR')
        ? disponiveis.filter((t) => t.nivel === 3)
        : [];
    return emAlta(indicados.length ? indicados : disponiveis, 1)[0] ?? null;
  });
  /** A frase do painel vale para o destaque que o painel escolheu. */
  protected readonly frase = computed(() => (this.catalogo.destaque() ? this.catalogo.frase() : ''));

  protected readonly fileiras = computed<Fileira[]>(() => {
    const pessoa = this.conta.pessoa();
    const faixa = pessoa?.faixa ?? null;
    const dimensao = pessoa?.dimensaoFraca ?? null;
    // Os temas que o painel ligou à dimensão em que a pessoa foi pior (pelo código, que não muda com o nome).
    const temasDaDimensao = pessoa?.dimensaoFracaCodigo ? this.catalogo.temasDaDimensao(pessoa.dimensaoFracaCodigo) : [];
    const nome = this.conta.primeiroNome();
    const disponiveis = this.catalogo.disponiveis();
    const com = (filtro: (t: Titulo) => boolean) => disponiveis.filter(filtro).sort(maisVistos);
    const codigos = this.catalogo.fileiras().length
      ? this.catalogo.fileiras()
      : [...FILEIRAS_PADRAO, ...this.catalogo.categorias().map((c) => CATEGORIA + c.id)];

    const fileiras: Fileira[] = [];
    // O que foi indicado para a pessoa abre a página, em qualquer ordem do painel (o que ela já concluiu sai). Quem
    // indica é a equipe do painel (as indicações antigas vieram dos gestores).
    const publicados = new Set(disponiveis.map((t) => t.id));
    const concluidos = new Set(this.estado.concluidos().map((t) => t.id));
    const indicados = (pessoa?.indicados ?? []).filter((id) => publicados.has(id) && !concluidos.has(id));
    if (indicados.length) {
      fileiras.push({
        chave: 'GESTOR',
        nome: 'Indicados para você',
        itens: this.catalogo.titulosDe(indicados),
      });
    }
    for (const codigo of codigos) {
      if (codigo.startsWith('COLECAO:')) {
        const colecao = this.catalogo.colecao(codigo.slice(8));
        if (colecao) fileiras.push({ nome: colecao.nome, itens: [], colecao });
        continue;
      }
      // A de um tema: o título que o painel deu a ela (aba Temas) ou o nome do tema.
      if (codigo.startsWith('TEMA:')) {
        const tema = codigo.slice(5);
        fileiras.push({ nome: this.catalogo.tema(tema)?.nomeNaHome || tema, itens: com((t) => t.temas.includes(tema)) });
        continue;
      }
      // A de uma categoria: os conteúdos dela, os mais vistos primeiro, com o nome do menu (o plural).
      if (codigo.startsWith(CATEGORIA)) {
        const categoria = this.catalogo.categoria(codigo.slice(CATEGORIA.length));
        if (categoria) fileiras.push({ chave: codigo, nome: categoria.plural, itens: com((t) => t.categoria === categoria.id) });
        continue;
      }
      // A de um mentor: os conteúdos em que ele ensina, os mais vistos primeiro, com a foto dele no título.
      if (codigo.startsWith('MENTOR:')) {
        const mentor = this.catalogo.mentorPorId(codigo.slice(7));
        if (mentor) fileiras.push({ chave: codigo, nome: `Com ${mentor.nome}`, itens: com((t) => t.mentores.includes(mentor.nome)), mentor });
        continue;
      }
      // As montadas no painel: os conteúdos escolhidos, na ordem de lá, com o nome de quem vê no título.
      if (codigo.startsWith('FILEIRA:')) {
        const p = this.catalogo.personalizada(codigo.slice(8));
        if (p) {
          fileiras.push({
            chave: codigo,
            nome: comNome(p.nome, nome) || 'Para você',
            frase: comNome(p.frase, nome),
            itens: this.catalogo.titulosDe(p.itens),
            variante: p.numerada ? 'top10' : undefined,
            ordem: p.numerada,
          });
        }
        continue;
      }
      switch (codigo) {
        case 'CONTINUAR':
          fileiras.push({
            nome: nome ? `Continuar assistindo como ${nome}` : 'Continuar assistindo',
            itens: this.estado.continuar(),
            variante: 'continuar',
          });
          break;
        case 'INDICADOS':
          fileiras.push(
            faixa
              ? { nome: `Indicados para quem está ${NOME_DA_FAIXA[faixa]}`, itens: com((t) => t.faixas.includes(faixa)) }
              : { nome: 'Para quem lidera líderes', itens: com((t) => t.nivel === 3 || t.temas.includes('Gestão de pessoas')) },
          );
          if (dimensao && temasDaDimensao.length) {
            fileiras.push({
              nome: `Porque o seu diagnóstico mostrou: ${dimensao}`,
              itens: com((t) => t.temas.some((tema) => temasDaDimensao.includes(tema))),
            });
          }
          break;
        case 'TOP10':
          fileiras.push({ nome: 'Top 10 no portal hoje', itens: emAlta(disponiveis), variante: 'top10' });
          break;
        case 'NOVIDADES':
          fileiras.push({ nome: 'Novidades no portal', itens: disponiveis.filter((t) => ehNovidade(t)).sort(maisNovos) });
          break;
        case 'MINHA_LISTA':
          fileiras.push({ nome: 'Minha lista', itens: this.estado.minhaLista() });
          break;
        case 'ORIGINAIS':
          fileiras.push({ nome: 'Conteúdos originais', itens: com((t) => !!t.original) });
          break;
      }
    }
    // Os anunciados no painel ("Em breve") fecham a página, com o lembrete da estreia.
    fileiras.push({ nome: 'Em breve no portal', itens: this.catalogo.emBreve() });

    // Uma automática não se repete pelo nome; as do painel valem pelo código (o nome pode coincidir).
    const vistas = new Set<string>();
    return fileiras.filter((f) => {
      const chave = f.chave ?? f.nome;
      if ((!f.colecao && !f.itens.length) || vistas.has(chave)) return false;
      vistas.add(chave);
      return true;
    });
  });
}
