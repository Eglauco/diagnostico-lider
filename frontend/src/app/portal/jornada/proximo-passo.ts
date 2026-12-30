import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { PortalCapa } from '../capa/portal-capa';
import { duracao, nomeEmPartes, umVideoSo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { diasAtras, faltaTempo, ProximoPasso, textoDaNota } from './contas-da-jornada';

/** O que cada passo diz e para onde leva. */
interface PassoNaTela {
  passo: ProximoPasso;
  sobre: string;
  nome: string;
  linha: string;
  botao: string;
  link: string[];
  progresso: number | null;
}

/**
 * O próximo passo (um só, grande, com a capa) e os dois de depois, numa lista curta. A ordem vem de
 * proximosPassos: o que está em andamento, a avaliação de um módulo assistido, o que foi indicado para a pessoa,
 * o que o diagnóstico pede e o mais visto do portal.
 */
@Component({
  selector: 'app-proximo-passo',
  imports: [RouterLink, PortalCapa, Icone],
  template: `
    <section class="j-cartao passo" aria-labelledby="passo-titulo">
      <h2 id="passo-titulo" class="j-sobre">
        {{ deVolta() ? 'Que bom ter você de volta' : 'Seu próximo passo' }}
      </h2>
      @if (principal(); as p) {
        <div class="principal">
          <a
            class="capa"
            [routerLink]="[]"
            [queryParams]="{ t: p.passo.titulo.id }"
            queryParamsHandling="merge"
            [state]="manter"
            tabindex="-1"
            aria-hidden="true"
          >
            <app-portal-capa
              [titulo]="p.passo.titulo"
              [progresso]="p.progresso"
              [mostrarNome]="false"
              [prioridade]="true"
              tamanhos="(min-width: 1024px) 26vw, 92vw"
            />
          </a>
          <div class="texto">
            <p class="tipo">{{ p.sobre }}</p>
            <h3 class="j-titulo">{{ p.nome }}</h3>
            <p class="linha">{{ p.linha }}</p>
            @if (deVolta()) {
              <p class="j-texto">
                Recomece com uma aula curta: 10 minutos já contam para a sua semana.
              </p>
            }
            <div class="j-acoes">
              <a class="j-botao j-botao-verde" [routerLink]="p.link">
                <app-icone
                  [nome]="p.passo.tipo === 'avaliacao' ? 'prova' : 'play'"
                  [tamanho]="20"
                />{{ p.botao }}
              </a>
              <a
                class="j-botao j-botao-cinza"
                [routerLink]="[]"
                [queryParams]="{ t: p.passo.titulo.id }"
                queryParamsHandling="merge"
                [state]="manter"
              >
                Detalhes<span class="sr-only"> de {{ p.passo.titulo.nome }}</span>
              </a>
            </div>
          </div>
        </div>
        @if (depois().length) {
          <h3 class="depois-titulo">Depois</h3>
          <ul class="depois">
            @for (d of depois(); track d.passo.titulo.id + d.passo.tipo) {
              <li>
                <a [routerLink]="d.link">
                  <span class="mini" aria-hidden="true">
                    <app-portal-capa
                      [titulo]="d.passo.titulo"
                      [mostrarNome]="false"
                      tamanhos="(min-width: 1024px) 8vw, 25vw"
                    />
                  </span>
                  <span class="mini-texto">
                    <span class="tipo">{{ d.sobre }}</span>
                    <span class="mini-nome">{{ d.botao }}: {{ nomeEmPartes(d.nome)[0] }}</span>
                  </span>
                  <app-icone nome="seta-direita" [tamanho]="20" />
                </a>
              </li>
            }
          </ul>
        }
      } @else {
        <p class="j-texto">
          Você está em dia com tudo o que começou. Escolha um conteúdo novo no início do portal.
        </p>
        <div class="j-acoes">
          <a class="j-botao j-botao-verde" routerLink="/portal-lider">Ir para o início</a>
        </div>
      }
    </section>
  `,
  styleUrls: ['./jornada-base.css', './proximo-passo.css'],
})
export class ProximoPassoCartao {
  readonly passos = input.required<ProximoPasso[]>();
  readonly hoje = input.required<string>();
  /** Voltou depois de semanas sem estudar: o cartão dá as boas-vindas. */
  readonly deVolta = input(false);

  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly nomeEmPartes = nomeEmPartes;

  private readonly naTela = computed(() => this.passos().map((p) => this.montar(p)));
  protected readonly principal = computed(() => this.naTela()[0] ?? null);
  protected readonly depois = computed(() => this.naTela().slice(1));

  private montar(passo: ProximoPasso): PassoNaTela {
    const t = passo.titulo;
    const assistir = ['/portal-lider/assistir', t.id];
    const sobreOConteudo = `${this.catalogo.nomeDaCategoria(t)} · ${duracao(t)}`;
    switch (passo.tipo) {
      case 'continuar': {
        const aula =
          passo.aula && !umVideoSo(t) ? `Aula ${passo.aula.numero} · ${passo.aula.nome} · ` : '';
        return {
          passo,
          sobre: passo.revendo ? 'Você está revendo' : 'Continue de onde parou',
          nome: t.nome,
          linha: `${aula}${faltaTempo(passo.faltam)}`,
          botao: 'Continuar',
          link: assistir,
          progresso: passo.fracao,
        };
      }
      case 'avaliacao':
        return {
          passo,
          sobre: passo.melhor === null ? 'Avaliação do módulo' : 'Vale refazer a avaliação',
          nome: t.nome,
          linha:
            passo.melhor === null
              ? `Módulo ${passo.modulo.numero} · ${passo.modulo.nome} · ${passo.modulo.perguntas?.length ?? 0} perguntas`
              : `Módulo ${passo.modulo.numero} · sua melhor nota até agora: ${textoDaNota(passo.melhor)}`,
          botao: passo.melhor === null ? 'Fazer a avaliação' : 'Refazer a avaliação',
          link: ['/portal-lider/avaliacao', t.id, String(passo.modulo.numero)],
          progresso: null,
        };
      case 'indicado': {
        const dias = diasAtras(passo.em, this.hoje());
        const quando = dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`;
        return {
          passo,
          sobre: `Indicado para você ${quando}`,
          nome: t.nome,
          linha: sobreOConteudo,
          botao: 'Começar',
          link: assistir,
          progresso: null,
        };
      }
      case 'diagnostico':
        return {
          passo,
          sobre: `Para o seu foco: ${passo.dimensao}`,
          nome: t.nome,
          linha: sobreOConteudo,
          botao: 'Começar',
          link: assistir,
          progresso: null,
        };
      default:
        return {
          passo,
          sobre: 'O mais visto do portal',
          nome: t.nome,
          linha: sobreOConteudo,
          botao: 'Começar',
          link: assistir,
          progresso: null,
        };
    }
  }
}
