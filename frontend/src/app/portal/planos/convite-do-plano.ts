import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AoAparecer } from '../../compartilhado/ao-aparecer';
import { numero } from '../../compartilhado/formatos';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { CapasAcesas } from './capas-acesas';
import { muralDe, oQueAbreJunto } from './o-que-abre';
import { PlanosDoPortal } from './planos-do-portal';

/** Quantas capas entram atrás do convite. */
const CAPAS = 16;

/**
 * O convite do plano pago, no meio das fileiras do Início e em Meu plano: as capas se acendem quando ele aparece, e o texto conta quanto há
 * para abrir. Só para quem está no gratuito. Quem tem o pagamento por acertar já vê o recado disso.
 */
@Component({
  selector: 'app-convite-do-plano',
  imports: [AoAparecer, CapasAcesas, Icone, RouterLink],
  template: `
    @if (aberto()) {
      <section
        class="convite"
        aria-labelledby="convite-titulo"
        appAoAparecer
        [margem]="-120"
        (apareceu)="acesa.set(true)"
      >
        <app-capas-acesas class="capas" [titulos]="capas()" [apagadas]="!acesa()" />
        <span class="veu"></span>
        <div class="texto">
          <p class="olho">
            <app-icone nome="cadeado-cheio" [tamanho]="14" [espessura]="2.6" />{{ plano()?.pago }}
          </p>
          <h2 id="convite-titulo">
            {{ numero(junto().titulos.length) }}
            {{ junto().titulos.length === 1 ? 'conteúdo' : 'conteúdos' }} esperando por você
          </h2>
          <p class="mais">
            {{ junto().horas > 1 ? numero(junto().horas) + ' horas de aulas' : 'Aulas' }}, materiais
            para baixar e certificados com o seu nome.
          </p>
          <a class="m-botao m-ouro" [class.brilha]="acesa()" routerLink="/portal-lider/planos"
            >Conhecer o {{ plano()?.pago }}</a
          >
          @if (plano()?.preco; as preco) {
            <p class="preco">{{ preco }}. Cancele quando quiser.</p>
          }
        </div>
      </section>
    }
  `,
  styleUrls: ['../mensagens/mensagens-base.css', './convite-do-plano.css'],
})
export class ConviteDoPlano {
  private readonly planos = inject(PlanosDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly conta = inject(ContaPortal);
  protected readonly plano = this.planos.plano;
  protected readonly numero = numero;

  /** Chegou à tela: a luz passa pelas capas. */
  protected readonly acesa = signal(false);
  protected readonly junto = computed(() => {
    const codigo = this.conta.pessoa()?.dimensaoFracaCodigo;
    return oQueAbreJunto(
      this.catalogo.titulos(),
      null,
      codigo ? this.catalogo.temasDaDimensao(codigo) : [],
    );
  });
  protected readonly capas = computed(() => muralDe(this.junto().titulos, CAPAS));
  protected readonly aberto = computed(
    () => this.planos.gratuito() && !this.planos.pausada() && !!this.capas().length,
  );
}
