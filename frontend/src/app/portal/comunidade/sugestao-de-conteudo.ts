import { Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { NomeDaCapa } from '../capa/nome-da-capa';
import { duracao } from '../catalogo';
import { Icone } from '../icone';
import { ABRIR_ESCREVER } from './abrir-escrever';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { CapaDoConteudo } from './capa-do-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { contar, ConteudoLigado, PERGUNTA_PARA_COMECAR } from './dados-da-comunidade';

/**
 * A sugestão de um conteúdo no meio do mural, com a cara de um post (a mesma folha de estilo do cartão do post): a
 * capa, o motivo da sugestão no lugar de quem escreveu, a pergunta para começar a conversa e duas ações, seguir o
 * conteúdo e escrever sobre ele. Seguir daqui mostra onde as conversas dele ficam (Conteúdos que sigo). No ⋯, "Não
 * sugerir este conteúdo" (guardado no servidor). Os números e a pergunta vêm de GET /conteudos/{id}.
 */
@Component({
  selector: 'app-sugestao-de-conteudo',
  imports: [RouterLink, Icone, AvatarDaComunidade, CapaDoConteudo, NomeDaCapa],
  template: `
    @let c = conteudo();
    @if (dispensada()) {
      <div class="oculto" role="status">
        <app-icone nome="olho-fechado" [tamanho]="20" />
        <span class="dispensada">
          Você não vai mais ver a sugestão de {{ c.titulo.nome }}.
          <button type="button" class="desfazer" (click)="desfazer()">Desfazer</button>
        </span>
      </div>
      @if (falha(); as f) {
        <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="16" /> {{ f }}</p>
      }
    } @else {
      <div class="post sugestao">
        <a
          class="capa"
          routerLink="/portal-lider/comunidade"
          [queryParams]="{ conteudo: c.titulo.id }"
          [attr.aria-label]="'Ver as conversas sobre ' + c.titulo.nome"
        >
          <app-capa-do-conteudo
            larga
            [titulo]="c.titulo"
            tamanhos="(min-width: 1024px) 50vw, 100vw"
          />
          <span class="capa-rotulo">Sugestão para você</span>
          <span class="capa-texto">
            <span class="capa-nome">{{ c.titulo.nome | nomeDaCapa }}</span>
            <span class="capa-meta">
              <span class="capa-numeros">
                {{ duracao(c.titulo) }}
                @if (info()?.conversas; as n) {
                  · {{ contar(n, 'conversa', 'conversas') }}
                }
              </span>
              <span class="capa-ver">
                @if (info()?.rostos?.length) {
                  <span class="rostos" aria-hidden="true">
                    @for (r of info()!.rostos; track r.codigo) {
                      <app-avatar-da-comunidade
                        [nome]="r.nome"
                        [cor]="r.cor"
                        [foto]="estado.fotoDe(r)"
                        [foco]="r.foco"
                        [tamanho]="22"
                      />
                    }
                  </span>
                }
                <app-icone class="capa-seta" nome="seta-direita" [tamanho]="20" />
              </span>
            </span>
          </span>
        </a>

        <div class="cabeca">
          <span class="icone-redondo" aria-hidden="true"
            ><app-icone [nome]="comecou() ? 'livro' : 'conversa'" [tamanho]="22"
          /></span>
          <div class="quem">
            <p class="nome">{{ motivo().nome }}</p>
            <p class="linha">{{ motivo().linha }}</p>
          </div>

          <div class="menu">
            <button
              type="button"
              class="mais"
              (click)="menuAberto.set(!menuAberto())"
              [attr.aria-expanded]="menuAberto()"
              aria-label="Mais opções desta sugestão"
            >
              <app-icone nome="reticencias" [tamanho]="22" />
            </button>
            @if (menuAberto()) {
              <div class="menu-painel">
                <button type="button" (click)="dispensar()">
                  <app-icone nome="olho-fechado" [tamanho]="18" />
                  Não sugerir este conteúdo
                </button>
              </div>
            }
          </div>
        </div>

        @if (falha(); as f) {
          <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="16" /> {{ f }}</p>
        }

        <p class="texto cortado"><b>Para começar:</b> {{ pergunta() }}</p>

        <div class="acoes">
          <button
            type="button"
            class="acao"
            [class.marcada]="seguindo()"
            [attr.aria-pressed]="seguindo()"
            (click)="seguir()"
          >
            <app-icone [nome]="seguindo() ? 'ok' : 'sino'" [tamanho]="20" />
            @if (seguindo()) {
              Seguindo
            } @else {
              <span>Seguir<span class="longo"> o conteúdo</span></span>
            }
          </button>
          <a
            class="acao"
            [routerLink]="[]"
            [queryParams]="{ escrever: c.titulo.id }"
            queryParamsHandling="merge"
            [state]="abrirEscrever"
          >
            <app-icone nome="lapis" [tamanho]="20" />
            Escrever sobre ele
          </a>
        </div>

        <!-- Seguiu por aqui: onde as conversas do conteúdo ficam. O status existe sempre, para o leitor de tela avisar. -->
        <p class="seguiu" role="status">
          @if (seguiuAqui() && seguindo()) {
            <app-icone nome="ok" [tamanho]="16" />
            <span
              >Pronto. As conversas sobre ele ficam em
              <a
                routerLink="/portal-lider/comunidade"
                [queryParams]="{ filtro: 'conteudos-que-sigo' }"
                [state]="manter"
                >Conteúdos que sigo</a
              >.</span
            >
          }
        </p>
      </div>
    }
  `,
  styleUrls: ['./cartao-do-post.css', './capa-grande.css'],
  styles: `
    /* No celular estreito, "Seguir o conteúdo" vira "Seguir" para as duas ações caberem numa linha. */
    @media (max-width: 29.99rem) {
      .longo {
        display: none;
      }
    }
    .texto b {
      font-weight: 700;
    }
    .seguiu {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0 0 8px;
      color: #8ee8b0;
      font-size: 14px;
      line-height: 1.45;
    }
    .seguiu:empty {
      display: none;
    }
    .seguiu app-icone {
      flex: none;
      margin-top: 2px;
    }
    /* O link no meio da frase: a área de toque cresce para cima e para baixo sem mexer nas linhas. */
    .seguiu a {
      padding: 15px 0;
      margin: -15px 0;
      color: inherit;
      font-weight: 700;
      text-underline-offset: 3px;
    }
    .dispensada {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 4px;
    }
    .desfazer {
      min-height: 48px;
      margin: -12px 0;
      padding: 0 8px;
      border: 0;
      border-radius: 999px;
      background: none;
      color: #fff;
      font: 700 14px/1 var(--pl-fonte);
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
    }
    .desfazer:hover {
      background: rgba(255, 255, 255, 0.08);
    }
  `,
  host: {
    '(keydown.escape)': 'menuAberto.set(false)',
    '(document:click)': 'fecharMenuFora($event)',
  },
})
export class SugestaoDeConteudo {
  readonly conteudo = input.required<ConteudoLigado>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly contar = contar;
  protected readonly duracao = duracao;
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly abrirEscrever = ABRIR_ESCREVER;

  protected readonly menuAberto = signal(false);
  protected readonly dispensada = signal(false);
  /** Seguiu por este cartão: o aviso de onde as conversas do conteúdo ficam. */
  protected readonly seguiuAqui = signal(false);
  /** O que deu errado ao seguir ou ao dispensar. */
  protected readonly falha = signal<string | null>(null);

  protected readonly seguindo = computed(() => this.estado.seguindoRoda(this.conteudo().titulo.id));
  protected readonly comecou = computed(() =>
    this.estado.meusConteudos().some((c) => c.titulo.id === this.conteudo().titulo.id),
  );
  /** Quantas conversas, os rostos de quem conversa sobre ele e a pergunta do mentor (nulo enquanto chega). */
  protected readonly info = computed(() => this.estado.infoDe(this.conteudo().titulo.id));
  protected readonly pergunta = computed(
    () => this.info()?.perguntaParaComecar ?? PERGUNTA_PARA_COMECAR,
  );
  /** Por que este conteúdo aparece aqui, no lugar de quem escreveu. */
  protected readonly motivo = computed(() => {
    const info = this.info();
    const conversas = info?.conversas ?? 0;
    const conversam = !info
      ? ''
      : conversas
        ? `${contar(conversas, 'conversa', 'conversas')} sobre ele na comunidade`
        : 'Ninguém conversou sobre ele ainda';
    if (this.comecou()) return { nome: 'Você está fazendo este conteúdo', linha: conversam };
    if (conversas) return { nome: 'Em conversa na comunidade', linha: conversam };
    const fazendo = info?.lideres ?? null;
    return {
      nome: 'Seja o primeiro a conversar',
      linha:
        fazendo !== null
          ? `${contar(fazendo, 'líder fazendo', 'líderes fazendo')} este conteúdo`
          : conversam,
    };
  });

  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  /** O toque fora do menu ⋯ fecha o menu. */
  protected fecharMenuFora(evento: Event): void {
    if (!this.menuAberto()) return;
    const menu = this.elemento.nativeElement.querySelector('.menu');
    if (!menu?.contains(evento.target as Node)) this.menuAberto.set(false);
  }

  protected async seguir(): Promise<void> {
    const pedido = this.estado.alternarSeguirRoda(this.conteudo().titulo.id);
    this.seguiuAqui.set(this.seguindo());
    const falha = await pedido;
    this.falha.set(falha);
    if (falha) this.seguiuAqui.set(false);
  }

  protected async dispensar(): Promise<void> {
    this.menuAberto.set(false);
    this.dispensada.set(true);
    const falha = await this.estado.dispensarSugestao(this.conteudo().titulo.id);
    if (falha) {
      this.dispensada.set(false);
      this.falha.set(falha);
    }
  }

  protected async desfazer(): Promise<void> {
    this.dispensada.set(false);
    const falha = await this.estado.dispensarSugestao(this.conteudo().titulo.id, false);
    if (falha) {
      this.dispensada.set(true);
      this.falha.set(falha);
    }
  }
}
