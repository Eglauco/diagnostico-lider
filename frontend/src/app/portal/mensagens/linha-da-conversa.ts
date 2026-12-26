import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { primeiroNome } from '../catalogo';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { Icone, type NomeDoIcone } from '../icone';
import { Confirmar } from './confirmar';
import { MensagensDoPortal } from './mensagens-do-portal';
import { type Ancora, MenuFlutuante } from './menu-flutuante';
import { quandoNaLista } from './regras-das-mensagens';
import { type OndeSegurou, Segurar } from './segurar';
import type { Item, TipoDaMensagem } from './tipos-das-mensagens';

/** O ícone de cada tipo de cartão na linha da lista e na citação. */
export const ICONE_DO_TIPO: Record<TipoDaMensagem, NomeDoIcone | null> = {
  texto: null,
  trecho: 'play',
  combinado: 'combinado',
  'como-foi': 'combinado',
  olhares: 'olhares',
};

interface Previa {
  jeito: 'digitando' | 'rascunho' | 'novidade' | 'normal';
  antes: string;
  icone: NomeDoIcone | null;
  lida: boolean;
  texto: string;
}

/**
 * Uma conversa na lista: quem é, a última mensagem, a hora e quantas esperam. O menu (o ⋯ que aparece com o ponteiro, o
 * clique direito ou segurar no celular) fixa, silencia, arquiva, marca como não lida e limpa.
 */
@Component({
  selector: 'app-linha-da-conversa',
  imports: [
    RouterLink,
    RouterLinkActive,
    AvatarDaComunidade,
    Icone,
    MenuFlutuante,
    Confirmar,
    Segurar,
  ],
  template: `
    <a
      class="linha"
      [routerLink]="['/portal-lider/mensagens', item().codigo]"
      routerLinkActive="aberta"
      ariaCurrentWhenActive="page"
      (appSegurar)="abrirNoPonto($event)"
    >
      <app-avatar-da-comunidade
        [nome]="item().nome"
        [cor]="item().pessoa?.cor ?? '#4a4d55'"
        [foto]="item().pessoa?.foto ?? null"
        [foco]="item().pessoa?.foco ?? null"
        [tamanho]="48"
      />
      <span class="meio">
        <span class="cima">
          <span class="nome">{{ item().nome }}</span>
          @if (item().silenciada) {
            <app-icone nome="silenciado" [tamanho]="15" [espessura]="1.8" />
            <span class="sr-only">, silenciada</span>
          }
          @if (item().fixada) {
            <app-icone nome="fixar" [tamanho]="15" [espessura]="1.8" />
            <span class="sr-only">, fixada</span>
          }
          <span class="quando" [class.nova]="nova()"
            ><span class="sr-only">, </span>{{ quando() }}</span
          >
        </span>
        <span class="baixo">
          <span class="previa" [class]="previa().jeito" [class.nova]="nova()">
            <span class="sr-only">. </span>
            @if (previa().lida) {
              <app-icone class="visto" nome="visto" [tamanho]="17" [espessura]="1.9" /><span
                class="sr-only"
                >Lida.
              </span>
            }
            @if (previa().antes) {
              <span class="antes">{{ previa().antes }} </span>
            }
            @if (previa().icone; as i) {
              <app-icone
                class="tipo"
                [nome]="i"
                [tamanho]="i === 'play' ? 13 : 16"
                [espessura]="1.8"
              />
            }
            {{ previa().texto }}
          </span>
          @if (item().naoLidas; as n) {
            <span class="m-numero" [class.muda]="item().silenciada"
              >{{ n > 99 ? '99+' : n
              }}<span class="sr-only">
                {{ n === 1 ? 'mensagem não lida' : 'mensagens não lidas' }}</span
              ></span
            >
          } @else if (item().marcadaNaoLida) {
            <span class="bolinha"><span class="sr-only">Marcada como não lida</span></span>
          }
        </span>
      </span>
    </a>
    <button
      #botao
      type="button"
      class="mais"
      [attr.aria-label]="'Mais ações para a conversa com ' + item().nome"
      [attr.aria-expanded]="!!menu()"
      (click)="menu.set(botao)"
    >
      <app-icone nome="reticencias" [tamanho]="20" />
    </button>

    @if (menu(); as ancora) {
      <app-menu-flutuante
        [rotulo]="'Conversa com ' + item().nome"
        [titulo]="item().nome"
        [ancora]="ancora"
        (fechou)="menu.set(null)"
      >
        <button type="button" class="mi" (click)="mensagens.fixar(item().codigo, !item().fixada)">
          <app-icone nome="fixar" [tamanho]="20" [espessura]="1.8" />
          {{ item().fixada ? 'Soltar do alto da lista' : 'Fixar no alto da lista' }}
        </button>
        <button
          type="button"
          class="mi"
          (click)="mensagens.silenciar(item().codigo, !item().silenciada)"
        >
          <app-icone
            [nome]="item().silenciada ? 'sino' : 'silenciado'"
            [tamanho]="20"
            [espessura]="1.8"
          />
          {{ item().silenciada ? 'Voltar a avisar' : 'Silenciar' }}
        </button>
        @if (!nova() && item().situacao === 'aceita') {
          <button type="button" class="mi" (click)="naoLida()">
            <app-icone nome="nao-lida" [tamanho]="20" [espessura]="1.8" /> Marcar como não lida
          </button>
        }
        <button
          type="button"
          class="mi"
          (click)="mensagens.arquivar(item().codigo, !item().arquivada)"
        >
          <app-icone nome="arquivar" [tamanho]="20" [espessura]="1.8" />
          {{ item().arquivada ? 'Tirar das arquivadas' : 'Arquivar' }}
        </button>
        <button type="button" class="mi mi-perigo" (click)="limpando.set(true)">
          <app-icone nome="limpar" [tamanho]="20" [espessura]="1.8" /> Limpar a conversa
        </button>
      </app-menu-flutuante>
    }
    @if (limpando()) {
      <app-confirmar
        titulo="Limpar a conversa?"
        [texto]="textoDeLimpar()"
        sim="Limpar"
        [acao]="limpar"
        (feito)="limpou()"
        (fechou)="limpando.set(false)"
      />
    }
  `,
  styleUrls: ['./mensagens-base.css', './menu-flutuante-itens.css', './linha-da-conversa.css'],
})
export class LinhaDaConversa {
  readonly item = input.required<Item>();
  readonly digitando = input(false);

  protected readonly mensagens = inject(MensagensDoPortal);
  private readonly router = inject(Router);
  private readonly botao = viewChild.required<ElementRef<HTMLButtonElement>>('botao');
  protected readonly menu = signal<Ancora | null>(null);
  protected readonly limpando = signal(false);

  protected readonly nova = computed(() => this.item().naoLidas > 0 || this.item().marcadaNaoLida);
  protected readonly quando = computed(() => quandoNaLista(this.item().em, this.mensagens.agora()));
  protected readonly textoDeLimpar = computed(() => {
    const i = this.item();
    const soOPedido = i.situacao === 'nova';
    if (!i.pessoa)
      return soOPedido
        ? 'O pedido de quem excluiu a conta sai da sua lista.'
        : 'As mensagens somem para você.';
    const nome = primeiroNome(i.nome);
    return soOPedido
      ? `O pedido que ${nome} apagou sai da sua lista.`
      : `As mensagens somem só para você. ${nome} continua com a conversa.`;
  });

  protected readonly previa = computed((): Previa => {
    const i = this.item();
    const u = i.ultima;
    const normal: Previa = { jeito: 'normal', antes: '', icone: null, lida: false, texto: '' };
    if (this.digitando()) return { ...normal, jeito: 'digitando', texto: 'digitando…' };
    // Na conversa aberta, o rascunho já está no campo.
    if (i.rascunho && this.mensagens.naTela() !== i.codigo)
      return { ...normal, jeito: 'rascunho', antes: 'Rascunho:', texto: i.rascunho };
    if (i.novidade)
      return {
        ...normal,
        jeito: 'novidade',
        texto:
          i.novidade === 'aceitou'
            ? 'Aceitou o seu pedido'
            : 'Respondeu: as duas respostas abriram',
      };
    if (!u) return { ...normal, texto: i.pessoa?.linha ?? '' };
    if (u.apagada) return { ...normal, texto: 'Mensagem apagada' };
    const lida = u.minha && u.lida === true;
    return {
      ...normal,
      antes: i.situacao === 'pedido-enviado' ? 'Pedido enviado:' : u.minha && !lida ? 'Você:' : '',
      icone: ICONE_DO_TIPO[u.tipo],
      lida,
      texto: u.resumo,
    };
  });

  protected abrirNoPonto(onde: OndeSegurou): void {
    // Pela tecla do menu do teclado não há ponto: o menu sai do botão.
    this.menu.set(onde ?? this.botao().nativeElement);
  }

  protected async naoLida(): Promise<void> {
    const { codigo } = this.item();
    // Aberta na tela, ela seria lida de novo na hora.
    if (this.mensagens.naTela() === codigo)
      await this.router.navigateByUrl('/portal-lider/mensagens');
    const falha = await this.mensagens.marcarNaoLida(codigo);
    if (falha) this.mensagens.dizer(falha);
  }

  protected readonly limpar = () => this.mensagens.limpar(this.item().codigo);

  protected limpou(): void {
    if (this.mensagens.naTela() === this.item().codigo) {
      // Era a que estava aberta: ela sai da tela sem dizer que "não está disponível".
      this.mensagens.naTela.set(null);
      void this.router.navigateByUrl('/portal-lider/mensagens');
    }
    this.mensagens.dizer('Conversa limpa.');
  }
}
