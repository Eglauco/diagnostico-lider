import { Component, computed, inject } from '@angular/core';

import { Colecao, COLECOES, emAlta, encher, NOME_DA_FAIXA, TEMAS_DA_DIMENSAO, titulo, Titulo, TITULOS } from '../catalogo';
import { PortalColecao } from '../colecao/portal-colecao';
import { ContaPortal } from '../conta/conta-portal';
import { PortalDestaque } from '../destaque/portal-destaque';
import { PortalFileira } from '../fileira/portal-fileira';
import { PortalEstado } from '../portal-estado';
import { Variante } from '../sobreposicoes';

export interface Fileira {
  nome: string;
  itens: Titulo[];
  variante?: Variante;
  /** No lugar de uma fileira comum, a faixa de coleção em destaque. */
  colecao?: Colecao;
}

const com = (filtro: (t: Titulo) => boolean) => TITULOS.filter((t) => filtro(t) && t.selo !== 'Em breve');

/**
 * O início: o destaque (a trilha indicada para a faixa do diagnóstico de quem entrou) e as fileiras,
 * das mais pessoais (continuar, indicados para a faixa, a dimensão mais fraca) às mais gerais. Quem
 * não fez o diagnóstico (o gestor, a equipe) vê primeiro o que foi feito para quem lidera líderes.
 */
@Component({
  selector: 'app-inicio-pagina',
  imports: [PortalColecao, PortalDestaque, PortalFileira],
  template: `
    <app-portal-destaque [titulo]="destaque()" />
    <div class="pl-fileiras">
      @for (fileira of fileiras(); track fileira.nome) {
        @if (fileira.colecao; as colecao) {
          <app-portal-colecao [colecao]="colecao" />
        } @else {
          <app-portal-fileira [nome]="fileira.nome" [itens]="fileira.itens" [variante]="fileira.variante ?? 'padrao'" />
        }
      }
    </div>
  `,
  styleUrl: './paginas.css',
})
export class InicioPagina {
  private readonly estado = inject(PortalEstado);
  private readonly conta = inject(ContaPortal);

  /** Em ascensão (ou só acompanhando líderes, sem diagnóstico): formar líderes. Os outros: destravar a carreira. */
  protected readonly destaque = computed(() => {
    const pessoa = this.conta.pessoa();
    const formar = pessoa?.faixa ? pessoa.faixa === 'ASCENSAO' : !!pessoa?.papeis.includes('GESTOR');
    return titulo(formar ? 'lider-que-forma-lideres' : 'destrave-sua-carreira')!;
  });

  protected readonly fileiras = computed<Fileira[]>(() => {
    const pessoa = this.conta.pessoa();
    const faixa = pessoa?.faixa ?? null;
    const dimensao = pessoa?.dimensaoFraca ?? null;
    const temas = dimensao ? TEMAS_DA_DIMENSAO[dimensao] : undefined;
    const nome = this.conta.primeiroNome();
    const continuar = this.estado.continuar();
    const minhaLista = this.estado.minhaLista();
    const paraQuemLideraLideres: Fileira = {
      nome: 'Para quem lidera líderes',
      itens: encher(com((t) => t.nivel === 3 || t.temas.includes('Gestão de pessoas')), 'lideres'),
    };

    const fileiras: Fileira[] = [];
    if (continuar.length) {
      fileiras.push({ nome: nome ? `Continuar assistindo como ${nome}` : 'Continuar assistindo', itens: continuar, variante: 'continuar' });
    }
    fileiras.push(
      faixa
        ? { nome: `Indicados para quem está ${NOME_DA_FAIXA[faixa]}`, itens: encher(com((t) => t.faixas.includes(faixa)), faixa) }
        : paraQuemLideraLideres,
      { nome: 'Top 10 no portal hoje', itens: emAlta(), variante: 'top10' },
    );
    if (dimensao && temas) {
      fileiras.push({
        nome: `Porque o seu diagnóstico mostrou: ${dimensao}`,
        itens: encher(com((t) => t.temas.some((tema) => temas.includes(tema))), dimensao),
      });
    }
    fileiras.push(
      { nome: 'Novidades no portal', itens: encher(com((t) => !!t.selo || t.ano === 2026), 'novidades') },
      { nome: COLECOES[0].nome, itens: [], colecao: COLECOES[0] },
    );
    if (minhaLista.length) fileiras.push({ nome: 'Minha lista', itens: minhaLista });
    fileiras.push(
      { nome: 'Com a Alê Prates', itens: encher(com((t) => !!t.original), 'originais', 10) },
      { nome: 'Palestras para assistir entre reuniões', itens: encher(com((t) => t.tipo === 'palestra' && (t.minutos ?? 99) <= 35), 'curtas') },
      { nome: 'Conversas que todo líder precisa ter', itens: encher(com((t) => t.temas.includes('Comunicação')), 'conversas') },
      { nome: 'Carreira: as próximas cadeiras', itens: encher(com((t) => t.temas.includes('Carreira')), 'carreira') },
    );
    if (faixa) fileiras.push(paraQuemLideraLideres);
    return fileiras;
  });
}
