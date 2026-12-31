import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { telaDeComputador } from '../../compartilhado/util';
import { aulasDe, duracao, nomeDaCategoria } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';
import { andamentoDe } from '../previa/portal-previa';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { CapaDoConteudo } from './capa-do-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { contar, ConteudoLigado } from './dados-da-comunidade';

/**
 * O topo da roda de um conteúdo (?conteudo=id), de ponta a ponta acima das colunas: a capa grande com o nome, quem
 * ensina, os rostos de quem conversa ali, quantos líderes estão fazendo (só a partir de 5) e a volta à aula (escrever
 * fica no campo do alto das conversas, igual ao do mural). No canto, seguir a roda e os detalhes do conteúdo. No
 * celular, a capa em cima e o resto embaixo; no computador, tudo sobre a capa. Os números vêm de GET /conteudos/{id}.
 */
@Component({
  selector: 'app-cabeca-da-roda',
  imports: [RouterLink, Icone, AvatarDaComunidade, CapaDoConteudo],
  styleUrls: ['../jornada/jornada-base.css', './cabeca-da-roda.css'],
  template: `
    @let c = conteudo();
    @let t = c.titulo;
    <section class="heroi" aria-labelledby="mural-titulo">
      <div class="palco">
        <app-capa-do-conteudo
          class="foto"
          [titulo]="t"
          tamanhos="(min-width: 1024px) 80vw, 100vw"
          [larga]="computador()"
          [prioridade]="true"
        />
        <div class="topo">
          <span class="rotulo"
            ><app-icone nome="pessoas" [tamanho]="16" />
            <span>Conversas<span class="sobre"> sobre o conteúdo</span></span></span
          >
          <div class="topo-botoes">
            @if (estado.podeEscrever()) {
              <button
                type="button"
                class="vidro seguir"
                [attr.aria-pressed]="seguindo()"
                (click)="seguir()"
              >
                <app-icone [nome]="seguindo() ? 'ok' : 'sino'" [tamanho]="18" />
                {{ seguindo() ? 'Seguindo' : 'Seguir' }}
              </button>
            }
            <a
              class="vidro circulo"
              [routerLink]="[]"
              [queryParams]="{ t: t.id }"
              queryParamsHandling="merge"
              [state]="manter"
              aria-label="Ver os detalhes do conteúdo"
            >
              <app-icone nome="info" [tamanho]="22" />
            </a>
          </div>
        </div>
        <div class="texto">
          <h1 id="mural-titulo" class="nome">{{ t.nome }}</h1>
          <p class="meta">
            {{ categoria() }} · {{ duracao(t) }} · Nível {{ t.nivel }}
            @if (c.mentor; as m) {
              · com {{ m.nome }}
            }
          </p>
        </div>
      </div>

      <div class="corpo">
        <!-- Enquanto os números chegam, a linha guarda o lugar (a altura dos rostos), para nada pular. -->
        <p class="gente" [attr.aria-busy]="!info()">
          @if (info(); as i) {
            @if (i.rostos.length) {
              <span class="rostos" aria-hidden="true">
                @for (r of i.rostos; track r.codigo) {
                  <app-avatar-da-comunidade
                    [nome]="r.nome"
                    [cor]="r.cor"
                    [foto]="estado.fotoDe(r)"
                    [foco]="r.foco"
                    [tamanho]="32"
                  />
                }
              </span>
            }
            <span>
              @if (i.lideres !== null) {
                <b>{{ contar(i.lideres, 'líder', 'líderes') }}</b> fazendo ·
              }
              {{
                i.conversas
                  ? contar(i.conversas, 'conversa', 'conversas')
                  : 'nenhuma conversa ainda'
              }}
            </span>
          } @else {
            <span class="gente-esqueleto" aria-hidden="true"></span>
          }
        </p>
        @if (falha(); as f) {
          <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="16" /> {{ f }}</p>
        }
        <div class="acoes">
          <a
            class="j-botao j-botao-cinza"
            [routerLink]="['/portal-lider/assistir', t.id]"
            [queryParams]="continuar().aula ? { aula: continuar().aula } : {}"
          >
            <app-icone nome="play" [tamanho]="20" /> {{ continuar().rotulo }}
          </a>
        </div>
      </div>
    </section>
  `,
})
export class CabecaDaRoda {
  readonly conteudo = input.required<ConteudoLigado>();

  protected readonly estado = inject(ComunidadeDoPortal);
  private readonly portal = inject(PortalEstado);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly duracao = duracao;
  protected readonly manter = MANTER_ROLAGEM;
  /** No computador, a capa é uma faixa larga atrás de tudo. */
  protected readonly computador = telaDeComputador();

  protected readonly categoria = computed(() =>
    nomeDaCategoria(this.conteudo().titulo, this.catalogo.categorias()),
  );
  protected readonly seguindo = computed(() => this.estado.seguindoRoda(this.conteudo().titulo.id));
  /** Os rostos de quem escreveu ali, quantos líderes estão fazendo e quantas conversas há (nulo enquanto chega). */
  protected readonly info = computed(() => this.estado.infoDe(this.conteudo().titulo.id));
  protected readonly contar = contar;
  protected readonly falha = signal<string | null>(null);

  protected async seguir(): Promise<void> {
    this.falha.set(await this.estado.alternarSeguirRoda(this.conteudo().titulo.id));
  }

  /** "Continuar a aula 3 de 6" de onde você parou; "Ver de novo" no concluído; "Começar o conteúdo" no que você não começou. */
  protected readonly continuar = computed(() => {
    const t = this.conteudo().titulo;
    const andamento = andamentoDe(t, this.portal);
    if (andamento) {
      const aulas = aulasDe(t);
      const n = aulas.findIndex((a) => a.id === andamento.aulaId) + 1;
      return {
        rotulo:
          aulas.length > 1 && n > 0 ? `Continuar a aula ${n} de ${aulas.length}` : 'Continuar',
        aula: andamento.aulaId,
      };
    }
    if (this.portal.progressoDe(t.id)?.concluido) return { rotulo: 'Ver de novo', aula: null };
    return { rotulo: 'Começar o conteúdo', aula: null };
  });
}
