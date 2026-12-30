import { NgOptimizedImage } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import {
  ateOndeFoi,
  falaDaAula,
  fracaoDaAula,
  lugarDaAula,
  posicaoAtual,
  tempoDaAula,
} from '../aulas-na-ordem';
import { aulasDe, fotoDaAula, nomeEmPartes, Titulo } from '../catalogo';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { SinalDoPlano } from '../planos/sinal-do-plano';
import { PortalEstado } from '../portal-estado';
import { TelaDoPortal } from '../tela';
import { PaginasDaFileira } from './paginas-da-fileira';

/** Com o dedo, onde fica a aula em que a pessoa parou (px): antes dela sobra um pedaço da anterior, que diz que dá para voltar. */
const PEDACO_DA_ANTERIOR = 38;

let contador = 0;

/**
 * As aulas de um conteúdo na ordem, como os episódios de uma série: o nome leva aos detalhes dele, e cada aula já toca. Para quem começou,
 * a fileira abre na aula em que parou. Num conteúdo do plano pago, para quem não o tem, a aula leva à tela do plano.
 */
@Component({
  selector: 'app-fileira-de-aulas',
  imports: [NgOptimizedImage, RouterLink, Icone, FocoDaFoto, SinalDoPlano],
  templateUrl: './fileira-de-aulas.html',
  styleUrls: ['../portal-base.css', './fileira-base.css', './fileira-de-aulas.css'],
})
export class FileiraDeAulas {
  readonly titulo = input.required<Titulo>();

  protected readonly tela = inject(TelaDoPortal);
  private readonly estado = inject(PortalEstado);
  private readonly planos = inject(PlanosDoPortal);
  private readonly trilho = viewChild.required<ElementRef<HTMLElement>>('trilho');
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly idDoNome = `pl-fileira-de-aulas-${++contador}`;

  protected readonly nome = computed(() => nomeEmPartes(this.titulo().nome));
  private readonly progresso = computed(() => this.estado.progressoDe(this.titulo().id));
  protected readonly foi = computed(() => ateOndeFoi(this.titulo(), this.progresso()));
  protected readonly aulas = computed(() => {
    const t = this.titulo();
    const naoAbre = t.bloqueado ? `faz parte do ${this.planos.plano()?.pago ?? 'plano pago'}` : '';
    return aulasDe(t).map((aula) => {
      const vista = fracaoDaAula(t, aula, this.progresso());
      return {
        id: aula.id,
        nome: aula.nome,
        foto: fotoDaAula(t, aula),
        lugar: lugarDaAula(t, aula),
        tempo: tempoDaAula(aula),
        fala: falaDaAula(aula, vista, naoAbre),
        vista,
        rota: t.bloqueado ? [this.planos.tela()] : ['/portal-lider/assistir', t.id],
        parametros: t.bloqueado ? { conteudo: t.id } : { aula: aula.id },
      };
    });
  });

  private readonly comeco = computed(() => posicaoAtual(this.titulo(), this.progresso()));
  protected readonly paginas = new PaginasDaFileira(
    computed(() => this.aulas().length),
    this.tela.porPagina,
    this.comeco,
  );
  /**
   * Com o dedo, quantas aulas cabem na tela, com o pedaço da próxima: no celular, uma e quase duas, porque o nome de uma aula é mais comprido
   * que o de um conteúdo.
   */
  protected readonly cabem = computed(() => {
    const n = this.tela.porPagina();
    return n > 2 ? n - 0.7 : 1.8;
  });

  constructor() {
    afterRenderEffect({
      write: () => {
        const trilho = this.trilho().nativeElement;
        const parou = this.tela.comDedo() && this.comeco();
        const atual = parou ? (trilho.children[parou] as HTMLElement | undefined) : undefined;
        trilho.scrollLeft = atual ? atual.offsetLeft - PEDACO_DA_ANTERIOR : 0;
      },
    });
  }
}
