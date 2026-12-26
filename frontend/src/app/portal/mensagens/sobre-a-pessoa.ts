import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { aulasDe, fotoDaAula } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { ParaOPerfil } from '../comunidade/para-o-perfil';
import { PontoPreso } from '../comunidade/ponto-preso';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { desdeQuando, EmComumDosDois } from './em-comum';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { ateQuando, feitoQuando, posicaoDoCombinado } from './regras-das-mensagens';
import { Subida } from './subida';
import type { Combinado } from './tipos-das-mensagens';

const COMBINADOS_DE_INICIO = 3;

/**
 * Sobre a pessoa: quem é, com o que topa ajudar, os combinados de vocês e as aulas que vocês trocaram. Num pedido, o que
 * vocês têm em comum vem primeiro. É a terceira coluna no computador e abre por cima da conversa nas telas menores.
 */
@Component({
  selector: 'app-sobre-a-pessoa',
  imports: [
    RouterLink,
    NgOptimizedImage,
    FocoDaFoto,
    ParaOPerfil,
    AvatarDaComunidade,
    PontoPreso,
    SeloDoMentor,
    Icone,
    Subida,
    EmComumDosDois,
  ],
  templateUrl: './sobre-a-pessoa.html',
  styleUrls: ['./mensagens-base.css', './sobre-a-pessoa.css'],
  host: {
    '[attr.role]': "emGaveta() ? 'dialog' : 'complementary'",
    '[attr.aria-label]': "'Sobre ' + (conversa()?.nome ?? '')",
  },
})
export class SobreAPessoa {
  /** Com o botão de fechar. */
  readonly fecha = input(false);
  /** Aberta por cima da conversa (o foco entra nela e volta para onde estava). */
  readonly emGaveta = input(false);
  readonly fechou = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly fechar = viewChild<ElementRef<HTMLButtonElement>>('fechar');
  protected readonly conversa = this.mesa.conversa;
  protected readonly aceita = computed(() => this.conversa()?.situacao === 'aceita');
  /** Num pedido recebido ou por escrever, a pessoa já está grande no meio da tela. */
  protected readonly comTopo = computed(
    () => this.emGaveta() || this.aceita() || this.conversa()?.situacao === 'pedido-enviado',
  );
  protected readonly todos = signal(false);

  protected readonly combinados = computed(() => {
    const agora = this.mensagens.agora();
    const lista = this.conversa()?.combinados ?? [];
    return (this.todos() ? lista : lista.slice(0, COMBINADOS_DE_INICIO)).map((c) => ({
      c,
      ate: posicaoDoCombinado(c, agora),
      linha: `${c.meu ? 'Você' : this.mesa.nome()}\u00a0· ${this.comoEsta(c, agora)}`,
    }));
  });
  protected readonly escondidos = computed(() =>
    this.todos()
      ? 0
      : Math.max(0, (this.conversa()?.combinados.length ?? 0) - COMBINADOS_DE_INICIO),
  );
  /** As aulas que ainda estão no ar, com a imagem de cada uma. */
  protected readonly aulas = computed(() =>
    (this.conversa()?.aulas ?? [])
      .filter((t) => t.nome || t.conteudoNome)
      .map((t) => {
        const titulo = this.catalogo.titulo(t.conteudo);
        const aula = titulo && aulasDe(titulo).find((a) => a.id === t.aula);
        return {
          t,
          foto: titulo ? (aula ? fotoDaAula(titulo, aula) : `${titulo.foto}?ar=16:9`) : null,
          query: { ...(t.aula ? { aula: t.aula } : {}), ...(t.segundos ? { em: t.segundos } : {}) },
        };
      }),
  );
  /** "Desde outubro, com 6 respostas que ajudaram outros líderes." */
  protected readonly naComunidade = computed(() => {
    const c = this.conversa();
    const desde = c && desdeQuando(c, this.mensagens.agora());
    return desde ? `${desde.charAt(0).toUpperCase()}${desde.slice(1)}.` : null;
  });

  constructor() {
    const documento = inject(DOCUMENT);
    const antes = documento.activeElement;
    afterNextRender(() => {
      if (this.emGaveta()) this.fechar()?.nativeElement.focus({ preventScroll: true });
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.emGaveta() && antes instanceof HTMLElement && antes.isConnected)
        antes.focus({ preventScroll: true });
    });
  }

  private comoEsta(c: Combinado, agora: number): string {
    switch (c.situacao) {
      case 'feito':
        return feitoQuando(c.respondidoEm, agora).toLowerCase();
      case 'desfeito':
        return 'desfeito';
      case 'ainda-nao':
        return 'ainda não deu';
      default:
        return ateQuando(c.dia, agora);
    }
  }

  protected irAoCombinado(k: Combinado): void {
    this.mesa.irParaOCombinado(k);
    if (this.emGaveta()) this.fechou.emit();
  }
}
