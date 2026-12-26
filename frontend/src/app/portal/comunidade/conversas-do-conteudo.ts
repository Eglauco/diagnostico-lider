import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Titulo } from '../catalogo';
import { Icone } from '../icone';
import { ABRIR_ESCREVER_DE_FORA } from './abrir-escrever';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { SeloDoMentor } from './selo-do-mentor';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { contar, PERGUNTA_PARA_COMECAR, PostResumo } from './dados-da-comunidade';

/** Quantas conversas a página do conteúdo mostra; as outras ficam na roda do conteúdo. */
const NA_PAGINA = 3;

/**
 * As conversas sobre um conteúdo, na janela de detalhes dele: as da comunidade de todos os líderes, o
 * "Escrever sobre este conteúdo" com o conteúdo já marcado e o "Entrar na roda" (a página das conversas dele). Sem conversa ainda,
 * a pergunta para começar ocupa o lugar da lista: a seção nunca aparece vazia. Na primeira visita, ela convida a
 * entrar na comunidade (as regras vêm antes de ler e escrever). As conversas vêm do servidor (GET /mural?conteudo=, as 3
 * mais novas) e os números de GET /conteudos/{id}. Quem não é da comunidade (o gestor que não é líder) não vê a seção.
 */
@Component({
  selector: 'app-conversas-do-conteudo',
  imports: [RouterLink, Icone, AvatarDaComunidade, SeloDoMentor],
  styleUrls: ['../portal-base.css'],
  styles: `
    :host {
      display: block;
    }
    .quem-le {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: -8px 0 16px;
      color: var(--pl-texto-3);
      font-size: 14px;
      line-height: 1.45;
    }
    .quem-le app-icone {
      margin-top: 2px;
    }
    .lista {
      margin: 0;
      padding: 0;
      list-style: none;
      border-top: 1px solid var(--pl-linha);
    }
    .conversa {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 12px;
      padding: 16px 0;
      border-bottom: 1px solid var(--pl-linha);
      color: #fff;
      text-decoration: none;
    }
    .conversa:hover .resumo {
      text-decoration: underline;
    }
    .quem {
      display: block;
      font-size: 14px;
      font-weight: 700;
    }
    .tipo {
      color: var(--pl-texto-3);
      font-weight: 500;
    }
    .resumo {
      display: -webkit-box;
      overflow: hidden;
      margin-top: 2px;
      font-size: 15.5px;
      line-height: 1.45;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
    }
    .dados {
      display: block;
      margin-top: 4px;
      color: var(--pl-texto-3);
      font-size: 13px;
    }
    .comecar {
      padding: 18px 20px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.06);
    }
    .comecar small {
      display: block;
      color: var(--pl-texto-3);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .comecar p {
      margin: 6px 0 0;
      font-size: 17px;
      font-weight: 600;
      line-height: 1.4;
      text-wrap: pretty;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 20px;
    }
    .acoes .pl-botao {
      height: auto;
      min-height: 48px;
    }
    .quem-le.leitura {
      margin: 16px 0 0;
    }
    .esqueleto {
      display: block;
      height: 96px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.06);
    }
    .falha {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 0;
      color: #ffd2d2;
      font-size: 15px;
      line-height: 1.45;
    }
    .falha app-icone {
      flex: none;
      margin-top: 2px;
      color: #ff8a8a;
    }
    @media (max-width: 699px) {
      .acoes .pl-botao {
        flex: 1 1 100%;
      }
    }
  `,
  template: `
    @if (estado.semAcesso()) {
      <div class="comecar">
        <small>Comunidade</small>
        <p>
          Os líderes que fizeram o diagnóstico conversam sobre este conteúdo na comunidade deles.
        </p>
      </div>
    } @else if (!estado.pronta()) {
      @if (estado.erro(); as e) {
        <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ e }}</p>
        <div class="acoes">
          <button type="button" class="pl-botao pl-botao-cinza" (click)="estado.carregar(true)">
            Tentar de novo
          </button>
        </div>
      } @else {
        <span class="esqueleto" role="status"
          ><span class="sr-only">Abrindo as conversas…</span></span
        >
      }
    } @else {
      <p class="quem-le">
        <app-icone nome="cadeado" [tamanho]="16" />{{ estado.comunidade().quemLe }}
      </p>

      @if (estado.boasVindas()) {
        <div class="comecar">
          <small>{{
            total() ? contar(total(), 'conversa', 'conversas') : 'Para começar a conversa'
          }}</small>
          <p>Os líderes conversam sobre este conteúdo na comunidade. Entre para ler e escrever.</p>
        </div>
        <div class="acoes">
          <a class="pl-botao pl-botao-claro" routerLink="/portal-lider/comunidade"
            >Entrar na comunidade</a
          >
        </div>
      } @else {
        @if (conversas().length) {
          <ul class="lista">
            @for (p of conversas(); track p.id) {
              <li>
                <a class="conversa" [routerLink]="['/portal-lider/comunidade/conversa', p.id]">
                  @if (p.autor; as a) {
                    <app-avatar-da-comunidade
                      [nome]="a.nome"
                      [cor]="a.cor"
                      [foto]="estado.fotoDe(a)"
                      [foco]="a.foco"
                    />
                  }
                  <span>
                    <span class="quem"
                      >{{ p.autor?.nome }}
                      @if (p.autor?.mentor) {
                        <app-selo-do-mentor />
                      }
                    </span>
                    <span class="resumo">{{ p.texto }}</span>
                    <span class="dados">{{ respostas(p) }}</span>
                  </span>
                </a>
              </li>
            }
          </ul>
        } @else if (falha(); as f) {
          <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
        } @else if (!lidas()) {
          <span class="esqueleto" role="status"
            ><span class="sr-only">Abrindo as conversas…</span></span
          >
        } @else {
          <div class="comecar">
            <small>Para começar a conversa</small>
            <p>{{ paraComecar() }}</p>
          </div>
        }
        <div class="acoes">
          @if (estado.podeEscrever()) {
            <a
              class="pl-botao pl-botao-claro"
              routerLink="/portal-lider/comunidade"
              [queryParams]="{ conteudo: titulo().id, escrever: 1 }"
              [state]="abrirEscrever"
            >
              <app-icone nome="mais" [tamanho]="20" />
              Escrever sobre este conteúdo
            </a>
          }
          <!-- As conversas sobre o conteúdo: todas e as que esperam resposta. -->
          @if (total()) {
            <a
              class="pl-botao pl-botao-cinza"
              routerLink="/portal-lider/comunidade"
              [queryParams]="{ conteudo: titulo().id }"
            >
              <app-icone nome="pessoas" [tamanho]="20" />
              Ver
              {{ total() === 1 ? 'a conversa' : 'as ' + contar(total(), 'conversa', 'conversas') }}
            </a>
          }
        </div>
        @if (estado.somenteLeitura()) {
          <p class="quem-le leitura">
            <app-icone nome="olho" [tamanho]="16" /> Contas da equipe só leem a comunidade.
          </p>
        }
      }
    }
  `,
})
export class ConversasDoConteudo {
  /** O "Escrever" abre a janela no mural do conteúdo; fechar volta para cá. */
  protected readonly abrirEscrever = ABRIR_ESCREVER_DE_FORA;
  readonly titulo = input.required<Titulo>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly contar = contar;

  private readonly ids = signal<string[]>([]);
  protected readonly lidas = signal(false);
  protected readonly falha = signal<string | null>(null);

  /** As mais novas (só as com autor: o ritual da comunidade não fala de um conteúdo). */
  protected readonly conversas = computed(() =>
    this.ids()
      .map((id) => this.estado.post(id))
      .filter((p): p is PostResumo => !!p && !!p.autor)
      .slice(0, NA_PAGINA),
  );
  private readonly info = computed(() => this.estado.infoDe(this.titulo().id));
  /** Quantas conversas o conteúdo tem nesta comunidade. */
  protected readonly total = computed(() => this.info()?.conversas ?? this.conversas().length);
  protected readonly paraComecar = computed(
    () => this.info()?.perguntaParaComecar ?? PERGUNTA_PARA_COMECAR,
  );

  constructor() {
    void this.estado.carregar();
    effect(() => {
      const id = this.titulo().id;
      this.estado.versao();
      if (this.estado.pronta() && !this.estado.boasVindas()) untracked(() => void this.ler(id));
    });
  }

  private async ler(id: string): Promise<void> {
    this.falha.set(null);
    try {
      const p = await this.estado.lerMural({ conteudo: id, limite: NA_PAGINA + 1 });
      if (id !== this.titulo().id) return;
      this.ids.set(p.posts.map((x) => x.id));
    } catch {
      this.falha.set(
        'Não deu para abrir as conversas deste conteúdo agora. Tente de novo daqui a pouco.',
      );
    } finally {
      this.lidas.set(true);
    }
  }

  protected respostas(p: PostResumo): string {
    return p.respostas === 0 ? 'Sem resposta ainda' : contar(p.respostas, 'resposta', 'respostas');
  }
}
