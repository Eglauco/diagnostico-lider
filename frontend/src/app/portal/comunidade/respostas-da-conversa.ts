import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  afterNextRender,
  ChangeDetectorRef,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { SeloDoMentor } from './selo-do-mentor';
import { CampoDeResposta } from './campo-de-resposta';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { AlvoDaResposta, Post, quando, Resposta } from './dados-da-comunidade';
import { DenunciaDialogo } from './denuncia-dialogo';
import { ExcluirDialogo } from './excluir-dialogo';
import { MotivoDaDenuncia, motivoDe } from './motivos-da-denuncia';
import { ParaOPerfil } from './para-o-perfil';

/**
 * As respostas de uma conversa, como os comentários do LinkedIn: dois níveis (a resposta a uma resposta fica
 * embaixo dela, com a linha do fio), quem escreveu e quando e, em cada uma, "Ajudou" e "Responder". O "Responder" abre
 * o campo ali mesmo, no fim do fio daquela resposta (onde a sua vai entrar), com "Respondendo a…" em cima. A resposta
 * que você acabou de mandar pisca em verde. Nas suas, o ⋯ tem o "Excluir"; nas dos colegas, o "Mandar mensagem" e o
 * "Denunciar" (a denunciada some para você na hora, com o aviso no lugar). A equipe do painel só lê.
 */
@Component({
  selector: 'app-respostas-da-conversa',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    Icone,
    AvatarDaComunidade,
    SeloDoMentor,
    CampoDeResposta,
    DenunciaDialogo,
    ExcluirDialogo,
    ParaOPerfil,
  ],
  host: { '(document:click)': 'fecharMenuFora($event)' },
  template: `
    <ul class="lista">
      @for (r of post().lista; track r.id) {
        <li>
          <ng-container
            [ngTemplateOutlet]="resposta"
            [ngTemplateOutletContext]="{ $implicit: r, fio: r, filha: false }"
          />
          @if (r.respostas?.length || alvo()?.fio?.id === r.id) {
            <ul class="lista filhas">
              @for (f of r.respostas ?? []; track f.id) {
                <li>
                  <ng-container
                    [ngTemplateOutlet]="resposta"
                    [ngTemplateOutletContext]="{ $implicit: f, fio: r, filha: true }"
                  />
                </li>
              }
              @if (alvo()?.fio?.id === r.id) {
                <li class="no-fio">
                  <app-campo-de-resposta
                    [postId]="post().id"
                    [(alvo)]="alvo"
                    (respondeu)="respondeu.emit($event)"
                    (desistiu)="desistiu()"
                  />
                </li>
              }
            </ul>
          }
        </li>
      }
    </ul>

    <ng-template #resposta let-r let-fio="fio" let-filha="filha">
      @if (estado.denuncia('resposta', r.id); as motivo) {
        <p class="denunciada" role="status" tabindex="-1" [id]="'denunciada-' + r.id">
          <app-icone nome="olho-fechado" [tamanho]="18" />
          <span
            >Você denunciou esta resposta e ela não aparece mais para você. Alguém da plataforma
            revê {{ revisaoRapida(motivo) ? 'em poucas horas' : 'em até 24 horas' }}.</span
          >
        </p>
      } @else {
        <article class="resposta" [id]="'resposta-' + r.id" [class.nova]="r.id === nova()">
          <a
            class="para-perfil-foto"
            [routerLink]="r.autor | paraOPerfil"
            tabindex="-1"
            aria-hidden="true"
          >
            <app-avatar-da-comunidade
              [nome]="r.autor.nome"
              [cor]="r.autor.cor"
              [foto]="estado.fotoDe(r.autor)"
              [foco]="r.autor.foco"
              [tamanho]="filha ? 32 : 40"
            />
          </a>
          <div class="corpo">
            <div class="topo">
              <p class="nome">
                <a class="para-perfil" [routerLink]="r.autor | paraOPerfil">{{ r.autor.nome }}</a>
                @if (r.autor.mentor) {
                  <app-selo-do-mentor />
                } @else {
                  <span class="quando">{{ quando(r.criadoEm) }}</span>
                }
              </p>
              @if (estado.podeEscrever()) {
                <div class="menu">
                  <button
                    type="button"
                    class="mais"
                    [id]="'mais-' + r.id"
                    [attr.aria-expanded]="menuDe() === r.id"
                    [attr.aria-label]="
                      r.sua
                        ? 'Mais opções da sua resposta'
                        : 'Mais opções da resposta de ' + r.autor.nome
                    "
                    (click)="alternarMenu(r.id)"
                    (keydown.escape)="fecharMenuComEsc($event)"
                  >
                    <app-icone nome="reticencias" [tamanho]="20" />
                  </button>
                  @if (menuDe() === r.id) {
                    <div class="menu-painel" (keydown.escape)="fecharMenuComEsc($event)">
                      @if (r.sua) {
                        <button type="button" class="perigo" (click)="pedirExclusao(r)">
                          <app-icone nome="lixeira" [tamanho]="18" /> Excluir resposta
                        </button>
                      } @else {
                        @if (!r.autor.mentor && mensagens.disponivel()) {
                          <a
                            [routerLink]="['/portal-lider/mensagens', r.autor.codigo]"
                            [queryParams]="{ post: post().id }"
                          >
                            <app-icone nome="mensagem" [tamanho]="18" /> Mandar mensagem
                          </a>
                        }
                        <button type="button" (click)="pedirDenuncia(r)">
                          <app-icone nome="bandeira" [tamanho]="18" /> Denunciar
                        </button>
                      }
                    </div>
                  }
                </div>
              }
            </div>
            <!-- Com o selo ao lado do nome, o tempo desce para a linha da especialidade: os três não cabem no celular. -->
            @if (r.autor.mentor) {
              <p class="papel com-tempo">
                @if (r.autor.linha) {
                  <span class="cargo">{{ r.autor.linha }}</span>
                  <span aria-hidden="true">·</span>
                }
                <span class="quando">{{ quando(r.criadoEm) }}</span>
              </p>
            } @else if (r.autor.linha) {
              <p class="papel">{{ r.autor.linha }}</p>
            }
            <p class="texto">{{ r.texto }}</p>
            <div class="acoes">
              <button
                type="button"
                class="acao"
                [class.marcada]="r.reagiu"
                [attr.aria-pressed]="estado.podeEscrever() ? r.reagiu : null"
                [disabled]="!estado.podeEscrever()"
                (click)="reagir(r)"
              >
                <app-icone nome="polegar" [tamanho]="18" /> Ajudou
                @if (r.ajudou) {
                  <span class="numero">{{ fmt(r.ajudou) }}</span>
                }
              </button>
              @if (estado.podeEscrever()) {
                <button
                  type="button"
                  class="acao"
                  [id]="'responder-' + r.id"
                  [attr.aria-label]="'Responder a ' + r.autor.nome"
                  [attr.aria-expanded]="alvo()?.para?.id === r.id"
                  (click)="responder(fio, r)"
                >
                  <app-icone nome="conversa" [tamanho]="18" /> Responder
                </button>
              }
            </div>
            @if (falha()?.id === r.id) {
              <p class="falha" role="alert">
                <app-icone nome="alerta" [tamanho]="16" /> {{ falha()!.texto }}
              </p>
            }
          </div>
        </article>
      }
    </ng-template>

    @if (excluindo()) {
      <app-excluir-dialogo oQue="resposta" [excluir]="excluir()" (fechou)="fechouExcluir()" />
    }
    @if (denunciando()) {
      <app-denuncia-dialogo
        oQue="resposta"
        [denunciar]="enviarDenuncia()"
        (fechou)="fechouDenuncia()"
      />
    }
  `,
  styleUrls: ['./respostas-da-conversa.css', './link-do-perfil.css'],
})
export class RespostasDaConversa {
  readonly post = input.required<Post>();
  /** O id da resposta que você acabou de mandar (ela pisca em verde). */
  readonly nova = input<string | null>(null);
  /** A resposta que ganhou o campo no fio (nulo: nenhuma). */
  readonly alvo = model<AlvoDaResposta | null>(null);
  /** O id da resposta que você acabou de mandar num fio. */
  readonly respondeu = output<string>();
  /** Você excluiu uma resposta sua. */
  readonly excluiu = output<void>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly fmt = numero;
  protected readonly quando = quando;

  /** A resposta com o ⋯ aberto. */
  protected readonly menuDe = signal<string | null>(null);
  /** A resposta que você pediu para excluir (a janela de confirmação aberta). */
  protected readonly excluindo = signal<Resposta | null>(null);
  /** O que deu errado ao marcar "Ajudou" numa resposta. */
  protected readonly falha = signal<{ id: string; texto: string } | null>(null);
  protected readonly excluir = computed(() => {
    const r = this.excluindo();
    const postId = this.post().id;
    return () => (r ? this.estado.excluirResposta(postId, r.id) : Promise.resolve(null));
  });
  /** A resposta de um colega que você está denunciando (a janela da denúncia aberta). */
  protected readonly denunciando = signal<Resposta | null>(null);
  protected readonly enviarDenuncia = computed(() => {
    const r = this.denunciando();
    return (motivo: MotivoDaDenuncia, nota: string) =>
      r ? this.estado.denunciar('resposta', r.id, motivo, nota) : Promise.resolve(null);
  });

  private readonly campo = viewChild(CampoDeResposta);
  private readonly mudancas = inject(ChangeDetectorRef);
  private readonly documento = inject(DOCUMENT);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  /** O "Responder" que abriu o campo (o ✕ limpa o alvo antes de avisar). */
  private abriuEm: string | null = null;
  /** O ⋯ da resposta que você pediu para excluir (o foco volta para ele se você desistir). */
  private excluirDe: string | null = null;

  constructor() {
    // Um link para uma resposta (#resposta-12, da busca e das páginas dos líderes e dos mentores): a conversa chega
    // depois da navegação, então é aqui que a página desce até ela. Voltando, a rolagem de antes já foi devolvida.
    afterNextRender(() => {
      const ancora = this.documento.location.hash.slice(1);
      if (/^resposta-\d+$/.test(ancora) && scrollY < 8)
        this.documento.getElementById(ancora)?.scrollIntoView({ block: 'center' });
    });
  }

  protected responder(fio: Resposta, para: Resposta): void {
    this.alvo.set({ fio, para });
    this.abriuEm = para.id;
    // Desenha o campo já, ainda dentro do toque: só assim o iPhone abre o teclado com o foco.
    this.mudancas.detectChanges();
    this.campo()?.focar();
  }

  /** Desistiu (✕ ou Esc): o foco volta ao "Responder" que abriu o campo. */
  protected desistiu(): void {
    const id = this.abriuEm;
    setTimeout(() => this.documento.getElementById(`responder-${id}`)?.focus());
  }

  protected async reagir(r: Resposta): Promise<void> {
    const falha = await this.estado.reagirAResposta(this.post().id, r);
    this.falha.set(falha ? { id: r.id, texto: falha } : null);
  }

  protected alternarMenu(id: string): void {
    this.menuDe.set(this.menuDe() === id ? null : id);
  }

  /** O Esc fecha só o menu (e não a janela da conversa). */
  protected fecharMenuComEsc(evento: Event): void {
    if (!this.menuDe()) return;
    evento.preventDefault();
    evento.stopPropagation();
    const id = this.menuDe();
    this.menuDe.set(null);
    this.documento.getElementById(`mais-${id}`)?.focus();
  }

  protected fecharMenuFora(evento: Event): void {
    if (!this.menuDe()) return;
    const menu = this.elemento.nativeElement.querySelector(
      `#mais-${CSS.escape(this.menuDe()!)}`,
    )?.parentElement;
    if (!menu?.contains(evento.target as Node)) this.menuDe.set(null);
  }

  protected pedirExclusao(r: Resposta): void {
    this.menuDe.set(null);
    this.excluirDe = r.id;
    this.excluindo.set(r);
  }

  /** Os motivos graves são revistos em poucas horas; os outros, em até 24. */
  protected revisaoRapida(motivo: MotivoDaDenuncia): boolean {
    return !!motivoDe(motivo)?.grave;
  }

  protected pedirDenuncia(r: Resposta): void {
    this.menuDe.set(null);
    this.denunciando.set(r);
  }

  /** Fechou a denúncia: enviada, o foco vai para o aviso no lugar da resposta; senão, volta para o ⋯ dela. */
  protected fechouDenuncia(): void {
    const id = this.denunciando()?.id;
    this.denunciando.set(null);
    if (!id) return;
    const enviada = !!this.estado.denuncia('resposta', id);
    setTimeout(() =>
      this.documento.getElementById(enviada ? `denunciada-${id}` : `mais-${id}`)?.focus(),
    );
  }

  protected fechouExcluir(): void {
    const id = this.excluirDe;
    const excluida =
      !!id && !this.post().lista.some((r) => r.id === id || r.respostas?.some((f) => f.id === id));
    this.excluindo.set(null);
    if (excluida) {
      this.excluiu.emit();
      return;
    }
    setTimeout(() => this.documento.getElementById(`mais-${id}`)?.focus());
  }
}
