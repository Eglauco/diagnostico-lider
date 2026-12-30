import { afterNextRender, Component, inject, Injector, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { nomeEmPartes } from '../catalogo';
import { Icone } from '../icone';
import { falhaDe } from './falhas-da-comunidade';
import { CartaoDaPergunta } from './pergunta-ao-mentor';
import { MinhaPergunta, PerguntasDoPortal } from './perguntas-do-portal';

/**
 * Minhas perguntas (/portal-lider/minhas-perguntas): o que você perguntou em todas as aulas, com as respostas (e as antigas à
 * equipe, de antes do Suporte). O que é sobre a plataforma vai para o Suporte. ?pergunta= (o link do aviso) leva até ela.
 */
@Component({
  selector: 'app-minhas-perguntas-pagina',
  imports: [RouterLink, Icone, CartaoDaPergunta],
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css'],
  template: `
    <header class="cabeca">
      <h1>Minhas perguntas</h1>
      <p>O que você perguntou nas aulas, com as respostas.</p>
    </header>

    <div class="duas">
      @if (servico.podeEscrever()) {
        <section class="j-cartao equipe" aria-labelledby="suporte-titulo">
          <h2 id="suporte-titulo" class="j-titulo">É sobre a plataforma?</h2>
          <p class="j-texto">
            Acesso, certificado, vídeo que não abre: converse ao vivo com o Suporte. A dúvida sobre
            uma aula você faz ao mentor, dentro dela.
          </p>
          <a class="j-botao j-botao-cinza abrir" routerLink="/portal-lider/suporte">
            <app-icone nome="suporte" [tamanho]="20" />Falar com o Suporte
          </a>
        </section>
      }

      <section class="lista" aria-label="Suas perguntas">
        @if (servico.minhas(); as minhas) {
          @for (p of minhas; track p.id) {
            <article [id]="'pergunta-' + p.id" tabindex="-1" [class.pedida]="p.id === pergunta()">
              @if (p.conteudoNome && p.conteudo) {
                <a
                  class="de-onde"
                  [routerLink]="['/portal-lider/assistir', p.conteudo]"
                  [queryParams]="{ aula: p.aula, em: p.noVideo }"
                  ><app-icone nome="play" [tamanho]="14" /><span
                    >{{ nomeEmPartes(p.conteudoNome)[0] }} · {{ p.aulaNome }}</span
                  ></a
                >
              } @else {
                <p class="de-onde">Sobre a plataforma</p>
              }
              <app-pergunta-ao-mentor
                [pergunta]="p"
                [conteudo]="p.conteudo"
                [comPontoNoVideo]="!!p.conteudo"
                (irPara)="verNoVideo(p, $event)"
                (excluiu)="excluiu()"
              />
            </article>
          } @empty {
            <div class="vazio">
              <p class="j-titulo">Você ainda não fez nenhuma pergunta.</p>
              <p class="j-texto">
                Durante uma aula, abra “Perguntas” no player para tirar uma dúvida com o mentor.
              </p>
            </div>
          }
        } @else if (erro(); as e) {
          <div class="falha" role="alert">
            <p>{{ e }}</p>
            <button type="button" class="j-botao j-botao-verde" (click)="ler()">
              Tentar de novo
            </button>
          </div>
        } @else {
          <p class="sr-only" role="status">Carregando as suas perguntas</p>
          <div class="esqueleto" aria-hidden="true"></div>
          <div class="esqueleto" aria-hidden="true"></div>
        }
        <p class="sr-only" role="status">{{ anuncio() }}</p>
      </section>
    </div>
  `,
  styles: `
    .duas {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
      padding: 0 var(--pl-margem);
    }
    .equipe {
      height: auto;
    }
    .equipe .j-titulo {
      margin: 0;
    }
    .abrir {
      margin-top: 16px;
    }
    .lista {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-content: start;
      gap: 20px;
      min-width: 0;
    }
    /* No computador, as perguntas à esquerda e o Suporte à direita. */
    @media (min-width: 64rem) {
      .duas {
        grid-template-columns: minmax(0, 1fr) 360px;
        align-items: start;
        gap: 28px;
        max-width: calc(1180px + 2 * var(--pl-margem));
      }
      .equipe {
        grid-column: 2;
        grid-row: 1;
        position: sticky;
        top: 96px;
      }
      .lista {
        grid-column: 1;
        grid-row: 1;
      }
    }
    article {
      scroll-margin-top: 96px;
    }
    article:focus {
      outline: none;
    }
    article.pedida app-pergunta-ao-mentor {
      box-shadow: 0 0 0 2px var(--pl-destaque);
    }
    .de-onde {
      display: flex;
      align-items: center;
      gap: 6px;
      min-height: 40px;
      margin: 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      font-weight: 600;
      line-height: 1.35;
      text-decoration: none;
    }
    a.de-onde {
      min-height: 48px;
    }
    a.de-onde:hover {
      color: #fff;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    a.de-onde:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .vazio {
      padding: 28px 20px;
      border: 1px dashed rgba(255, 255, 255, 0.22);
      border-radius: 20px;
    }
    .vazio .j-titulo {
      margin: 0;
    }
    .lista .falha,
    .lista .esqueleto {
      margin-inline: 0;
    }
  `,
})
export class MinhasPerguntasPagina {
  readonly pergunta = input<string | undefined>();

  protected readonly nomeEmPartes = nomeEmPartes;
  protected readonly servico = inject(PerguntasDoPortal);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  protected readonly erro = signal<string | null>(null);
  protected readonly anuncio = signal('');

  constructor() {
    void this.ler();
  }

  protected async ler(): Promise<void> {
    this.erro.set(null);
    try {
      await this.servico.lerMinhas();
      afterNextRender(
        () => {
          const alvo = document.getElementById(`pergunta-${this.pergunta()}`);
          alvo?.scrollIntoView({ block: 'start' });
          alvo?.focus({ preventScroll: true });
        },
        { injector: this.injector },
      );
    } catch (e) {
      this.erro.set(
        falhaDe(e, 'Não deu para abrir as suas perguntas. Confira a internet e tente de novo.'),
      );
    }
  }

  protected verNoVideo(p: MinhaPergunta, em: number): void {
    void this.router.navigate(['/portal-lider/assistir', p.conteudo], {
      queryParams: { aula: p.aula, em },
    });
  }

  protected excluiu(): void {
    this.anuncio.set('Sua pergunta foi excluída.');
  }
}
