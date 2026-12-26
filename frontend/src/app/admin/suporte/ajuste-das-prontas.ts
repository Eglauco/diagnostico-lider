import { Component, computed, inject, input, signal } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import type { Ajustes, Pronta } from './dados-do-suporte';
import { seOFocoSumir } from './foco';
import { JanelaDaPronta } from './janela-da-pronta';
import { OsAjustes } from './os-ajustes';

/** A partir de quantas vale a pena procurar. */
const MUITAS = 8;

/** As respostas prontas da equipe. Na conversa, a barra "/" abre a lista. */
@Component({
  selector: 'app-ajuste-das-prontas',
  imports: [Icone, JanelaDaPronta],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  styles: `
    .atalho {
      margin-left: 7px;
      color: var(--color-abeto-2);
      font-weight: 550;
    }
    .itens .texto {
      display: -webkit-box;
      overflow: hidden;
      margin-top: 2px;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      color: var(--color-abeto-2);
      font-size: 14.5px;
      line-height: 1.45;
    }
    .itens > li {
      align-items: flex-start;
      padding: 14px 0;
    }
    .busca {
      max-width: 26rem;
      margin-top: 14px;
    }
  `,
  template: `
    <section class="quadro" aria-labelledby="ajuste-prontas">
      <div class="cabeca">
        <div>
          <h3 id="ajuste-prontas">Respostas prontas</h3>
          <p class="explica">
            Na conversa, digite <strong>/</strong> e o atalho. O texto entra no campo, e quem atende
            ainda pode mudar antes de mandar. A lista é a mesma para toda a equipe.
          </p>
        </div>
        <button type="button" class="botao-mesa forte" (click)="abrir(null)">
          <app-icone nome="mais" [tamanho]="18" />
          Nova resposta
        </button>
      </div>
      @if (t().prontas.length > muitas || busca()) {
        <input
          type="search"
          class="linha busca"
          placeholder="Procurar"
          aria-label="Procurar nas respostas prontas"
          [value]="busca()"
          (input)="busca.set($any($event.target).value)"
        />
      }
      <ul class="itens">
        @for (p of achadas(); track p.id) {
          <li>
            <div class="sobre">
              <strong>{{ p.titulo }}</strong><span class="atalho">/{{ p.atalho }}</span>
              <p class="texto">{{ p.texto }}</p>
              <small>{{ usos(p) }}</small>
            </div>
            <button type="button" class="botao-mesa" (click)="abrir(p)">
              Mudar<span class="sr-only"> {{ p.titulo }}</span>
            </button>
          </li>
        } @empty {
          <li class="sobre">
            {{ busca() ? 'Nenhuma resposta com isso.' : 'Nenhuma resposta pronta ainda.' }}
          </li>
        }
      </ul>
      @if (a.gravado() === 'pronta') {
        <p class="gravado" role="status"><app-icone nome="ok" [tamanho]="17" />Salvo</p>
      }
    </section>
    @if (janela(); as j) {
      <app-janela-da-pronta
        [pronta]="j.pronta"
        (fechou)="janela.set(null); focar('.cabeca button')"
      />
    }
  `,
})
export class AjusteDasProntas {
  protected readonly a = inject(OsAjustes);
  protected readonly focar = seOFocoSumir();
  readonly t = input.required<Ajustes>();

  protected readonly muitas = MUITAS;
  protected readonly busca = signal('');
  protected readonly janela = signal<{ pronta: Pronta | null } | null>(null);
  protected readonly achadas = computed(() => {
    const busca = simples(this.busca());
    if (!busca) return this.t().prontas;
    return this.t().prontas.filter((p) =>
      simples(`${p.atalho} ${p.titulo} ${p.texto}`).includes(busca),
    );
  });

  protected usos(p: Pronta): string {
    if (!p.usos) return 'Ainda não foi usada';
    return p.usos === 1 ? 'Usada 1 vez' : `Usada ${numero(p.usos)} vezes`;
  }

  protected abrir(pronta: Pronta | null): void {
    this.a.semFalha();
    this.janela.set({ pronta });
  }
}

function simples(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}
