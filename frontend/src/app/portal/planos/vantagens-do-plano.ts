import { Component, computed, inject } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { NumeroQueSobe } from './numero-que-sobe';
import { contasDe } from './o-que-abre';

/** Os números sobem junto com a luz da parede (ms). */
const COM_A_LUZ = 620;

/**
 * Todas as vantagens do plano pago, de uma vez: o que ele abre, com os números do catálogo, que sobem do que a pessoa tem hoje até o que
 * ela passa a ter. Nenhum número daqui é escrito à mão, e o que o catálogo não tem não aparece.
 */
@Component({
  selector: 'app-vantagens-do-plano',
  imports: [Icone, NumeroQueSobe],
  template: `
    @let h = hoje();
    @let t = tudo();
    @if (t.conteudos) {
      <ul role="list">
        <li>
          <span class="i"><app-icone nome="play" [tamanho]="20" /></span>
          <p>
            <b
              >Os
              <app-numero-que-sobe
                class="n"
                [de]="h.conteudos"
                [ate]="t.conteudos"
                [atraso]="atraso"
              />
              conteúdos, inteiros</b
            >
            @if (t.horas > 1) {
              <span
                >{{ numero(t.horas) }} horas de aulas.
                {{ !tudoAberto() && h.horas ? 'No gratuito, ' + numero(h.horas) + '.' : '' }}</span
              >
            } @else {
              <span>Todas as aulas, do começo ao fim</span>
            }
          </p>
        </li>
        @if (t.materiais > h.materiais || (tudoAberto() && t.materiais)) {
          <li>
            <span class="i"><app-icone nome="baixar" [tamanho]="20" /></span>
            <p>
              <b
                ><app-numero-que-sobe
                  class="n"
                  [de]="h.materiais"
                  [ate]="t.materiais"
                  [atraso]="atraso"
                />
                {{ t.materiais === 1 ? 'material' : 'materiais' }} para baixar</b
              >
              <span>Para guardar e usar com o seu time</span>
            </p>
          </li>
        }
        <li>
          <span class="i"><app-icone nome="selo" [tamanho]="21" /></span>
          <p>
            <b>Certificados com o seu nome</b>
            <span>Um por conteúdo concluído</span>
          </p>
        </li>
        @if (t.avaliacoes > h.avaliacoes || (tudoAberto() && t.avaliacoes)) {
          <li>
            <span class="i"><app-icone nome="prova" [tamanho]="20" /></span>
            <p>
              <b
                ><app-numero-que-sobe
                  class="n"
                  [de]="h.avaliacoes"
                  [ate]="t.avaliacoes"
                  [atraso]="atraso"
                />
                avaliações com a nota na hora</b
              >
              <span>Para saber o que ficou e o que rever</span>
            </p>
          </li>
        }
        <li>
          <span class="i"><app-icone nome="conversa" [tamanho]="20" /></span>
          <p>
            <b>Perguntas aos mentores</b>
            <span>De dentro de qualquer aula</span>
          </p>
        </li>
        <li>
          <span class="i"><app-icone nome="raio" [tamanho]="20" /></span>
          <p>
            <b>Lançamentos no dia da estreia</b>
            <span>Todo conteúdo novo já entra no seu plano</span>
          </p>
        </li>
      </ul>
    }
  `,
  styles: `
    ul {
      display: grid;
      gap: 13px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr);
      align-items: center;
      gap: 13px;
    }
    .i {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      background: rgba(242, 166, 90, 0.17);
      color: var(--pl-ouro-claro);
    }
    p {
      display: flex;
      flex-direction: column;
      gap: 1px;
      margin: 0;
    }
    b {
      font-size: 17px;
      font-weight: 700;
      line-height: 1.25;
      letter-spacing: -0.005em;
    }
    .n {
      color: var(--pl-ouro-claro);
    }
    p > span {
      color: rgba(255, 255, 255, 0.76);
      font-size: 14.5px;
      line-height: 1.35;
    }
    @media (min-width: 700px) {
      ul {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 22px 28px;
      }
      li {
        grid-template-columns: 46px minmax(0, 1fr);
        gap: 14px;
      }
      .i {
        width: 46px;
        height: 46px;
      }
      b {
        font-size: 18px;
      }
      p > span {
        font-size: 15px;
      }
    }
    /* No celular deitado sobra largura e falta altura: as seis aparecem de uma vez, só com o nome. */
    @media (max-height: 480px) and (min-width: 640px) {
      ul {
        gap: 12px 18px;
      }
      li {
        grid-template-columns: 36px minmax(0, 1fr);
        gap: 11px;
      }
      .i {
        width: 36px;
        height: 36px;
      }
      b {
        font-size: 15.5px;
        line-height: 1.2;
      }
      p > span {
        display: none;
      }
    }
  `,
})
export class VantagensDoPlano {
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly atraso = COM_A_LUZ;
  protected readonly numero = numero;
  protected readonly hoje = computed(() =>
    contasDe(this.catalogo.disponiveis().filter((t) => !t.bloqueado)),
  );
  protected readonly tudo = computed(() => contasDe(this.catalogo.disponiveis()));
  /** Nada fechado para ela: a lista vira o que ela já tem. */
  protected readonly tudoAberto = computed(() => this.hoje().conteudos === this.tudo().conteudos);
}
