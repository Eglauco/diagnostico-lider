import {
  afterNextRender,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
} from '@angular/core';

import { DIAGNOSTICO_INDIVIDUAL } from '../compartilhado/nomes';
import {
  adiantarOSistema,
  apresentarAMarca,
  dizerOEndereco,
} from '../compartilhado/tags-da-pagina';
import { CabecalhoDoInicio } from './cabecalho/cabecalho';
import { ComecePorVoce } from './comece/comece-por-voce';
import { PassosDoDiagnostico } from './comece/passos';
import { Cuidados } from './cuidados/cuidados';
import { Duvidas } from './duvidas/duvidas';
import { ParaEmpresas } from './empresas/para-empresas';
import { Portas } from './fim/portas';
import { Amanhecer } from './manha/amanhecer';
import { MesaDaManha } from './manha/mesa';
import { calcularAosPoucos } from './motor/aos-poucos';
import { ficarNoMesmoLugar } from './motor/mesmo-lugar';
import { Noite } from './noite/noite';
import { PortalNaPagina } from './portal/portal';
import { QuemEOAle } from './quem/quem-e-o-ale';
import { QuantasCriancas } from './roda/quantas-criancas';
import { RodapeDoInicio } from './rodape/rodape';
import { Som } from './som/som';

/**
 * A página inicial da Liderança Adulta: um filme numa sala só, de uma noite até a manhã seguinte, que anda com a rolagem. Às
 * 22h47, há um urso de pelúcia na cadeira do presidente. A pessoa passa pelos cuidados que não cuidam, tira as nove crianças
 * da sala, e amanhece: a mesma mesa, do jeito adulto. Depois vêm o portal, a curva da carreira, o Alê, as empresas e as
 * dúvidas. No fim, quem está na cadeira é quem lê, e as portas se abrem. Os três passos do diagnóstico individual só aparecem
 * com ele ligado (compartilhado/nomes.ts).
 */
@Component({
  selector: 'app-inicio-pagina',
  host: { class: 'pagina-aberta block' },
  providers: [Som],
  imports: [
    Amanhecer,
    CabecalhoDoInicio,
    ComecePorVoce,
    Cuidados,
    Duvidas,
    MesaDaManha,
    Noite,
    ParaEmpresas,
    PassosDoDiagnostico,
    PortalNaPagina,
    Portas,
    QuantasCriancas,
    QuemEOAle,
    RodapeDoInicio,
  ],
  styles: `
    /* A lista de --font-display (styles.css), com a letra de reserva na largura dos títulos desta página. */
    :host {
      --font-display:
        'Bricolage Grotesque Variable', 'Reserva dos titulos largos',
        'Reserva dos titulos largos no Android', ui-sans-serif, system-ui, sans-serif;
    }
    /* A altura de cada parte, numa conta que serve para telas de 360 a 2.560 px: só vale até ela ser calculada
       (motor/aos-poucos.ts). */
    .depois {
      content-visibility: auto;
      contain-intrinsic-height: auto var(--altura);
    }
    app-cuidados {
      --altura: calc(829svh - 27vw + 758px);
    }
    app-quantas-criancas {
      --altura: calc(100svh - 9vw + 562px);
    }
    app-amanhecer {
      --altura: 280svh;
    }
    app-mesa-da-manha {
      --altura: calc(373svh - 40vw + 320px);
    }
    app-portal-na-pagina {
      --altura: calc(560svh + 12vw + 1338px);
    }
    app-comece-por-voce {
      --altura: 470svh;
    }
    app-passos-do-diagnostico {
      --altura: 340svh;
    }
    app-quem-e-o-ale {
      --altura: 520svh;
    }
    app-para-empresas {
      --altura: calc(226svh - 307vw + 2651px);
    }
    app-duvidas {
      --altura: calc(29svh + 23vw + 713px);
    }
    app-portas {
      --altura: 290svh;
    }
    app-rodape-do-inicio {
      --altura: calc(9svh + 108vw + 322px);
    }
    @media (orientation: portrait) and (min-width: 700px) {
      app-cuidados {
        --altura: calc(825svh + 1vw + 868px);
      }
      app-quantas-criancas {
        --altura: calc(100svh + 460px);
      }
      app-mesa-da-manha {
        --altura: calc(336svh - 26vw + 719px);
      }
      app-portal-na-pagina {
        --altura: calc(485svh + 52vw + 1548px);
      }
      app-para-empresas {
        --altura: calc(11svh - 25vw + 3406px);
      }
      app-duvidas {
        --altura: calc(25svh - 48vw + 1214px);
      }
      app-rodape-do-inicio {
        --altura: calc(69vw + 522px);
      }
    }
    @media (orientation: landscape) and (min-width: 700px) {
      app-cuidados {
        --altura: calc(830svh + 36vw + 285px);
      }
      app-quantas-criancas {
        --altura: calc(100svh + 109px);
      }
      app-mesa-da-manha {
        --altura: calc(343svh + 11vw + 241px);
      }
      app-portal-na-pagina {
        --altura: calc(528svh + 17vw + 980px);
      }
      app-para-empresas {
        --altura: calc(201svh - 5vw + 1440px);
      }
      app-duvidas {
        --altura: calc(24svh + 9vw + 664px);
      }
      app-rodape-do-inicio {
        --altura: calc(14svh + 22vw + 327px);
      }
    }
    @media (orientation: landscape) and (min-width: 700px) and (max-height: 500px) {
      app-cuidados {
        --altura: calc(966svh - 39vw + 295px);
      }
      app-quantas-criancas {
        --altura: 629px;
      }
      app-mesa-da-manha {
        --altura: calc(337svh - 17vw + 444px);
      }
      app-portal-na-pagina {
        --altura: calc(688svh - 86vw + 1191px);
      }
      app-para-empresas {
        --altura: calc(333svh - 14vw + 528px);
      }
      app-duvidas {
        --altura: calc(1000px - 13vw);
      }
      app-rodape-do-inicio {
        --altura: calc(27vw + 480px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .depois {
        content-visibility: visible;
      }
    }
  `,
  template: `
    <app-cabecalho-do-inicio [comBotao]="botaoFora()" />
    <main>
      <app-noite (botaoFora)="botaoFora.set($event)" />
      <app-cuidados class="depois" />
      <app-quantas-criancas class="depois" />
      <app-amanhecer class="depois" />
      <app-mesa-da-manha class="depois" />
      <app-portal-na-pagina class="depois" />
      <app-comece-por-voce class="depois" />
      @if (comDiagnostico) {
        <app-passos-do-diagnostico class="depois" />
      }
      <app-quem-e-o-ale class="depois" />
      <app-para-empresas class="depois" />
      <app-duvidas class="depois" />
      <app-portas class="depois" />
    </main>
    <app-rodape-do-inicio class="depois" />
  `,
})
export class InicioPagina {
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly botaoFora = signal(false);

  constructor() {
    dizerOEndereco('/');
    apresentarAMarca();
    adiantarOSistema();
    const raiz = inject(DOCUMENT).documentElement;
    raiz.classList.add('pagina-da-noite');
    const destruir = inject(DestroyRef);
    destruir.onDestroy(() => raiz.classList.remove('pagina-da-noite'));
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      destruir.onDestroy(calcularAosPoucos(el.querySelectorAll<HTMLElement>('.depois')));
      destruir.onDestroy(ficarNoMesmoLugar(el));
    });
  }
}
