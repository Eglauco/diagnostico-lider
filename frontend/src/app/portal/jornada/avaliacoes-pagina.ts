import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { aulasDe, Titulo } from '../catalogo';
import { Icone } from '../icone';
import { quemVeAsNotas } from './cartao-das-avaliacoes';
import { dataDe, diaEMes, ModuloAvaliado, notaDe, textoDaNota } from './contas-da-jornada';
import { VisaoDaJornada } from './visao-da-jornada';

interface Grupo {
  titulo: Titulo;
  modulos: ModuloAvaliado[];
}

/**
 * Suas avaliações: as notas módulo a módulo (da 1ª tentativa à melhor), o que vale rever, o que falta
 * fazer e como a nota funciona. A pessoa vê só a nota: o gabarito fica guardado.
 */
@Component({
  selector: 'app-avaliacoes-pagina',
  imports: [RouterLink, Icone],
  template: `
    <a class="voltar" routerLink="/portal-lider/minha-jornada"
      ><app-icone nome="seta-esquerda" [tamanho]="20" />Minha jornada</a
    >
    <header class="cabeca">
      <h1>Suas avaliações</h1>
      <p>
        Você vê a sua nota de cada tentativa. As respostas certas ficam guardadas para a avaliação
        continuar valendo para todos.
      </p>
    </header>

    @if (v.jornada(); as j) {
      @let a = v.avaliacoes();
      @if (a.modulos.length) {
        <dl class="numeros">
          <div>
            <dt>{{ a.modulos.length === 1 ? 'módulo com nota' : 'módulos com nota' }}</dt>
            <dd>{{ numero(a.modulos.length) }}</dd>
          </div>
          <div>
            <dt>com 7,0 ou mais</dt>
            <dd>{{ numero(a.passaram) }}</dd>
          </div>
          <div>
            <dt>{{ j.notas.length === 1 ? 'tentativa' : 'tentativas' }}</dt>
            <dd>{{ numero(j.notas.length) }}</dd>
          </div>
        </dl>
      }

      @if (a.paraRever.length) {
        <section class="secao" aria-labelledby="rever-titulo">
          <h2 id="rever-titulo" class="secao-titulo">Vale rever</h2>
          <p class="secao-texto">
            Abaixo de 7,0 na melhor tentativa. Reveja as aulas do módulo e refaça quando quiser: a
            melhor nota é a que fica.
          </p>
          <ul class="linhas">
            @for (m of a.paraRever; track m.titulo.id + m.modulo.numero) {
              <li class="linha">
                <span class="linha-nome">
                  <strong>{{ m.titulo.nome }}</strong>
                  <span>Módulo {{ m.modulo.numero }} · {{ m.modulo.nome }}</span>
                </span>
                <span class="nota abaixo"
                  ><span class="sr-only">Melhor nota: </span>{{ textoDaNota(m.melhor) }}</span
                >
                <span class="linha-acoes">
                  <a
                    class="j-botao j-botao-cinza"
                    [routerLink]="['/portal-lider/assistir', m.titulo.id]"
                    [queryParams]="{ aula: primeiraAula(m) }"
                  >
                    Rever as aulas<span class="sr-only">
                      do módulo {{ m.modulo.numero }} de {{ m.titulo.nome }}</span
                    >
                  </a>
                  <a
                    class="j-botao j-botao-verde"
                    [routerLink]="['/portal-lider/avaliacao', m.titulo.id, m.modulo.numero]"
                  >
                    Refazer<span class="sr-only">
                      a avaliação do módulo {{ m.modulo.numero }} de {{ m.titulo.nome }}</span
                    >
                  </a>
                </span>
              </li>
            }
          </ul>
        </section>
      }

      @if (a.semNota.length) {
        <section class="secao" aria-labelledby="fazer-titulo">
          <h2 id="fazer-titulo" class="secao-titulo">Por fazer</h2>
          <p class="secao-texto">
            Você assistiu a estes módulos inteiros. A avaliação leva poucos minutos e mostra o que
            ficou.
          </p>
          <ul class="linhas">
            @for (s of a.semNota; track s.titulo.id + s.modulo.numero) {
              <li class="linha">
                <span class="linha-nome">
                  <strong>{{ s.titulo.nome }}</strong>
                  <span
                    >Módulo {{ s.modulo.numero }} · {{ s.modulo.nome }} ·
                    {{ s.modulo.perguntas?.length ?? 0 }} perguntas</span
                  >
                </span>
                <span class="linha-acoes">
                  <a
                    class="j-botao j-botao-verde"
                    [routerLink]="['/portal-lider/avaliacao', s.titulo.id, s.modulo.numero]"
                  >
                    Fazer a avaliação<span class="sr-only">
                      do módulo {{ s.modulo.numero }} de {{ s.titulo.nome }}</span
                    >
                  </a>
                </span>
              </li>
            }
          </ul>
        </section>
      }

      @if (grupos().length) {
        <section class="secao" aria-labelledby="todas-titulo">
          <h2 id="todas-titulo" class="secao-titulo">Todas as notas</h2>
          <div class="grade">
            @for (g of grupos(); track g.titulo.id) {
              <div class="j-cartao">
                <h3 class="j-titulo">{{ g.titulo.nome }}</h3>
                <ul class="notas">
                  @for (m of g.modulos; track m.modulo.numero) {
                    <li>
                      <span class="linha-nome">
                        <strong>Módulo {{ m.modulo.numero }} · {{ m.modulo.nome }}</strong>
                        <span>{{ textoDasTentativas(m) }}</span>
                      </span>
                      <span class="nota" [class.abaixo]="!m.passou"
                        ><span class="sr-only">Melhor nota: </span>{{ textoDaNota(m.melhor) }}</span
                      >
                    </li>
                  }
                </ul>
              </div>
            }
          </div>
        </section>
      }

      @if (!a.modulos.length && !a.semNota.length) {
        <div class="grade">
          <section class="j-cartao largo" aria-labelledby="vazio-titulo">
            <h2 id="vazio-titulo" class="j-titulo">Sua primeira nota vem no fim de um módulo</h2>
            <p class="j-texto">
              Ao terminar as aulas de um módulo, a avaliação mostra o que ficou. Você vê a sua nota,
              de 0 a 10, e pode refazer quando quiser.
            </p>
            <div class="j-acoes">
              <a class="j-botao j-botao-verde" routerLink="/portal-lider/minha-jornada"
                >Ver o seu próximo passo</a
              >
            </div>
          </section>
        </div>
      }

      <section class="secao" aria-labelledby="como-titulo">
        <div class="grade">
          <details class="j-cartao largo como">
            <summary><h2 id="como-titulo" class="j-titulo">Como a nota funciona</h2></summary>
            <ul>
              <li>
                Cada módulo com avaliação tem perguntas sobre as aulas dele. A nota vai de 0 a 10,
                com uma casa: 7 acertos em 10 perguntas dão 7,0.
              </li>
              <li>
                Com 7,0 ou mais, o módulo está aprovado. Abaixo disso, vale rever as aulas e
                refazer.
              </li>
              <li>
                Você pode refazer quantas vezes quiser. A melhor nota é a que fica em destaque; a 1ª
                mostra o que você sabia ao terminar as aulas.
              </li>
              <li>
                As respostas certas não aparecem, nem depois de refazer: assim a avaliação continua
                valendo para todos.
              </li>
            </ul>
          </details>
        </div>
      </section>
      <p class="quem"><app-icone nome="olho" [tamanho]="16" />{{ quemVe() }}</p>
    } @else if (v.erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar as suas avaliações agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="v.atualizar()">
          Tentar de novo
        </button>
      </div>
    } @else {
      <div class="grade" aria-busy="true">
        <p class="sr-only" role="status">Carregando as suas avaliações</p>
        <div class="esqueleto" aria-hidden="true"></div>
      </div>
    }
  `,
  styleUrls: ['./jornada-base.css', './pagina-de-detalhe.css', './avaliacoes-pagina.css'],
})
export class AvaliacoesPagina {
  protected readonly v = inject(VisaoDaJornada);
  protected readonly numero = numero;
  protected readonly textoDaNota = textoDaNota;

  /** As notas por conteúdo, o de tentativa mais recente primeiro, e os módulos na ordem. */
  protected readonly grupos = computed<Grupo[]>(() => {
    const porTitulo = new Map<string, Grupo>();
    for (const m of this.v.avaliacoes().modulos) {
      const g = porTitulo.get(m.titulo.id) ?? { titulo: m.titulo, modulos: [] };
      g.modulos.push(m);
      porTitulo.set(m.titulo.id, g);
    }
    return [...porTitulo.values()].map((g) => ({
      ...g,
      modulos: [...g.modulos].sort((a, b) => a.modulo.numero - b.modulo.numero),
    }));
  });
  protected readonly quemVe = computed(() => quemVeAsNotas(this.v.empresas()));

  /** "1ª 6,0 → 7,5 → 9,0 · 3 tentativas · a última em 2/12". */
  protected textoDasTentativas(m: ModuloAvaliado): string {
    const notas = m.tentativas.map((t) => textoDaNota(notaDe(t.acertos, t.total)));
    const data = dataDe(m.ultimaEm);
    // De outro ano, com o ano ("8/6/2025").
    const quando = `em ${diaEMes(data)}${data.slice(0, 4) === this.v.hoje().slice(0, 4) ? '' : '/' + data.slice(0, 4)}`;
    if (notas.length === 1) return `Uma tentativa, ${quando}`;
    const sequencia = notas.length > 4 ? [notas[0], '…', ...notas.slice(-2)] : notas;
    const subiu = m.melhor - m.primeira;
    const ganho = subiu > 0 ? ` (+${textoDaNota(subiu)})` : '';
    return `${sequencia.join(' → ')}${ganho} · ${notas.length} tentativas · a última ${quando}`;
  }

  /** A primeira aula do módulo (para "Rever as aulas"). */
  protected primeiraAula(m: ModuloAvaliado): string | null {
    return m.modulo.aulas[0]?.id ?? aulasDe(m.titulo)[0]?.id ?? null;
  }

  constructor() {
    this.v.atualizar();
  }
}
