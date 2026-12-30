import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MarcaDaLideranca } from '../../compartilhado/marca-da-lideranca';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { aulasDe, indicadoPara, Mentor, NOME_DA_FAIXA, Titulo } from '../catalogo';
import { NomeDaCapa } from '../capa/nome-da-capa';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { FocoDaFoto } from '../imagens';
import { algunsNomes, contasDe } from './o-que-abre';
import { PreviaDoCertificado } from './previa-do-certificado';

/**
 * As vantagens do plano pago, mostradas com o que é da pessoa e do catálogo: os conteúdos que o diagnóstico dela pede, o certificado já com
 * o nome dela, os nomes dos materiais, os rostos dos mentores. Os desenhos são cenário; o texto ao lado diz tudo.
 */
@Component({
  selector: 'app-por-dentro-do-plano',
  imports: [
    FocoDaFoto,
    MarcaDaLideranca,
    NgOptimizedImage,
    NomeDaCapa,
    PreviaDoCertificado,
    RouterLink,
  ],
  templateUrl: './por-dentro-do-plano.html',
  styleUrl: './por-dentro-do-plano.css',
})
export class PorDentroDoPlano {
  /** O nome do plano pago. */
  readonly pago = input.required<string>();
  /** O conteúdo que trouxe a pessoa: é o nome dele que vai no certificado de exemplo. */
  readonly veioDe = input<Titulo | null>(null);

  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly conta = inject(ContaPortal);
  protected readonly numero = numero;
  protected readonly manter = MANTER_ROLAGEM;

  /** O que é do plano, do mais visto ao menos visto (também para quem já o tem por cortesia). */
  private readonly abre = computed(() =>
    this.catalogo
      .disponiveis()
      .filter((t) => t.bloqueado || t.exclusivo)
      .sort((a, b) => b.popularidade - a.popularidade),
  );
  protected readonly contas = computed(() => contasDe(this.catalogo.disponiveis()));

  /** O que o diagnóstico dela pede, com os conteúdos que o plano abre sobre isso (nulo: sem diagnóstico, ou nada sobre isso). */
  protected readonly momento = computed(() => {
    const pessoa = this.conta.pessoa();
    const temas = pessoa?.dimensaoFracaCodigo
      ? this.catalogo.temasDaDimensao(pessoa.dimensaoFracaCodigo)
      : [];
    const sobre = this.abre().filter((t) => t.temas.some((tema) => temas.includes(tema)));
    if (pessoa?.dimensaoFraca && sobre.length)
      return {
        quantos: sobre.length,
        para: 'para o que o seu diagnóstico pediu',
        texto: `Ele apontou ${pessoa.dimensaoFraca} como o seu ponto de atenção. Estes trabalham isso.`,
        titulos: sobre.slice(0, 4),
      };
    const daFaixa = this.abre().filter((t) => indicadoPara(t, pessoa?.faixa));
    if (pessoa?.faixa && daFaixa.length)
      return {
        quantos: daFaixa.length,
        para: `para quem está ${NOME_DA_FAIXA[pessoa.faixa]}`,
        texto: 'Foi onde o seu diagnóstico colocou você. Comece por estes.',
        titulos: daFaixa.slice(0, 4),
      };
    return null;
  });

  protected readonly noCertificado = computed(
    () => (this.veioDe() ?? this.abre()[0] ?? this.catalogo.disponiveis()[0])?.nome ?? '',
  );
  /** Todos os que o plano tem, começando pelos que ainda não abrem. */
  private readonly materiais = computed(() =>
    [...new Set([...this.abre(), ...this.catalogo.disponiveis()])]
      .flatMap(aulasDe)
      .flatMap((a) => [...(a.materiaisFechados ?? []), ...(a.materiais ?? [])]),
  );
  protected readonly nomesDosMateriais = computed(() =>
    algunsNomes(this.materiais().map((m) => m.nome)),
  );
  /** As três folhas do leque: de tipos diferentes, quando o catálogo tem. */
  protected readonly folhas = computed(() => {
    const vistos = new Set<string>();
    const porTipo = this.materiais().filter((m) => {
      const tipo = tipoDe(m.tipo);
      return !vistos.has(tipo) && vistos.add(tipo);
    });
    const resto = this.materiais().filter((m) => !porTipo.includes(m));
    return [...porTipo, ...resto].slice(0, 3).map((m) => ({ nome: m.nome, tipo: tipoDe(m.tipo) }));
  });
  /** Os mentores dos conteúdos que o plano abre, com foto. */
  protected readonly mentores = computed(() => {
    const nomes = new Set(this.abre().flatMap((t) => t.mentores));
    return [...nomes]
      .map((nome) => this.catalogo.mentor(nome))
      .filter((m): m is Mentor => !!m?.foto)
      .slice(0, 5);
  });
  /** Os que já têm dia para estrear. */
  protected readonly estreias = computed(() => this.catalogo.emBreve().slice(0, 2));
}

function tipoDe(tipo: string): string {
  if (tipo.includes('sheet') || tipo.includes('excel')) return 'Planilha';
  if (tipo.includes('word')) return 'Documento';
  if (tipo.includes('presentation') || tipo.includes('powerpoint')) return 'Slides';
  return tipo.includes('pdf') ? 'PDF' : 'Arquivo';
}
