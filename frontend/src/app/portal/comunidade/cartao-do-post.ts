import { Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { SeloDoMentor } from './selo-do-mentor';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { PostResumo, quando, reacaoDo, TIPOS } from './dados-da-comunidade';
import { DenunciaDialogo } from './denuncia-dialogo';
import { ExcluirDialogo } from './excluir-dialogo';
import { MotivoDaDenuncia, motivoDe } from './motivos-da-denuncia';
import { ParaOPerfil } from './para-o-perfil';
import { SobreOConteudo } from './sobre-o-conteudo';

/**
 * Um post do mural: quem escreveu, o texto (cortado no mural, inteiro na conversa) como protagonista e, embaixo dele, o
 * conteúdo de que ele fala (o cartão "Sobre o conteúdo"), as reações e o menu ⋯ (seguir, mandar mensagem a quem escreveu
 * e denunciar; no seu post, excluir). O mentor não tem o "Mandar mensagem" aqui: a página dele é que diz se ele recebe.
 * O ritual recebe "Apoio"; as conversas, "Ajudou". A equipe do painel só lê: as ações ficam paradas. O ritual (o post da
 * própria comunidade) e o seu post não têm "Denunciar"; denunciado, o post some para você na hora.
 */
@Component({
  selector: 'app-cartao-do-post',
  imports: [
    RouterLink,
    Icone,
    AvatarDaComunidade,
    SeloDoMentor,
    DenunciaDialogo,
    ExcluirDialogo,
    ParaOPerfil,
    SobreOConteudo,
  ],
  templateUrl: './cartao-do-post.html',
  styleUrls: ['./cartao-do-post.css', './link-do-perfil.css'],
  host: {
    '(keydown.escape)': 'menuAberto.set(false)',
    '(document:click)': 'fecharMenuFora($event)',
  },
})
export class CartaoDoPost {
  readonly post = input.required<PostResumo>();
  /** Na conversa, o texto vem inteiro e sem o link "Responder". */
  readonly completo = input(false);
  /** Na roda de um conteúdo, o "Sobre o conteúdo" não se repete em cada post (todos falam do conteúdo inteiro). */
  readonly naRoda = input(false);
  /** Nos primeiros posts do mural, a miniatura do conteúdo carrega antes. */
  readonly prioridade = input(false);
  /** No mural, a conversa em alta que subiu para o meio dos posts novos: a etiqueta explica por que ela está ali. */
  readonly emAlta = input(false);

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly fmt = numero;
  protected readonly tipos = TIPOS;
  protected readonly quando = quando;

  protected readonly menuAberto = signal(false);
  protected readonly denunciando = signal(false);
  protected readonly excluindo = signal(false);
  /** Você denunciou este post agora há pouco: ele some para você, e o aviso fica no lugar dele. */
  protected readonly denunciado = computed(() => this.estado.denuncia('post', this.post().id));
  /** Os motivos graves são revistos em poucas horas; os outros, em até 24. */
  protected readonly revisaoRapida = computed(() => !!motivoDe(this.denunciado())?.grave);
  /** O que deu errado na última ação (marcar, seguir), até a próxima. */
  protected readonly falha = signal<string | null>(null);

  protected readonly conteudo = computed(() =>
    this.naRoda() ? null : this.estado.conteudo(this.post().conteudo),
  );

  /** A reação principal: "Apoio" no ritual da comunidade, "Ajudou" nas conversas. */
  protected readonly reacao = computed(() => reacaoDo(this.post()));
  /** O "Responder" abre a janela da conversa sem rolar o mural; fechar volta uma página no histórico. */
  protected readonly abrirConversa = { ...MANTER_ROLAGEM, abriuConversa: true };
  /** Excluir de fato (a janela de confirmação chama). */
  protected readonly excluir = () => this.estado.excluirPost(this.post().id);
  /** Denunciar de fato (a janela da denúncia chama). */
  protected readonly enviarDenuncia = (motivo: MotivoDaDenuncia, nota: string) =>
    this.estado.denunciar('post', this.post().id, motivo, nota);

  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  /** O toque fora do menu ⋯ fecha o menu. */
  protected fecharMenuFora(evento: Event): void {
    if (!this.menuAberto()) return;
    const menu = this.elemento.nativeElement.querySelector('.menu');
    if (!menu?.contains(evento.target as Node)) this.menuAberto.set(false);
  }

  protected async reagir(): Promise<void> {
    this.falha.set(await this.estado.reagirAoPost(this.post().id));
  }

  protected async seguir(): Promise<void> {
    this.menuAberto.set(false);
    this.falha.set(await this.estado.alternarSeguir(this.post().id));
  }

  protected denunciar(): void {
    this.menuAberto.set(false);
    this.denunciando.set(true);
  }

  protected pedirExclusao(): void {
    this.menuAberto.set(false);
    this.excluindo.set(true);
  }

  /** Desistiu de excluir: o foco volta para o ⋯ (se excluiu, o cartão já saiu da tela). */
  protected fechouExcluir(): void {
    this.excluindo.set(false);
    setTimeout(() => this.elemento.nativeElement.querySelector<HTMLElement>('.mais')?.focus());
  }

  /** Fechou a denúncia: enviada, o aviso já está no lugar do post (e leva o foco); senão, o foco volta para o ⋯. */
  protected fechouDenuncia(): void {
    this.denunciando.set(false);
    setTimeout(() =>
      this.elemento.nativeElement
        .querySelector<HTMLElement>(this.denunciado() ? '.oculto' : '.mais')
        ?.focus(),
    );
  }
}
