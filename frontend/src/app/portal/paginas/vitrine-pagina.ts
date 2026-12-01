import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { emAlta, encher, TEMAS, titulo, Tipo, TITULOS } from '../catalogo';
import { PortalDestaque } from '../destaque/portal-destaque';
import { PortalFileira } from '../fileira/portal-fileira';
import { Icone } from '../icone';
import { Fileira } from './inicio-pagina';

const DESTAQUE: Record<Tipo, string> = { trilha: 'visibilidade-sem-vaidade', palestra: 'a-curva-da-carreira' };

/** Trilhas ou Palestras (vem do data da rota): o título com o seletor de temas, o destaque e as fileiras. */
@Component({
  selector: 'app-vitrine-pagina',
  imports: [RouterLink, PortalDestaque, PortalFileira, Icone],
  template: `
    <div class="pl-topo-pagina">
      <h1>{{ nome() }}</h1>
      <div class="pl-escolha">
        <button type="button" class="pl-escolha-botao" (click)="escolhendo.set(!escolhendo())" [attr.aria-expanded]="escolhendo()">
          Temas <app-icone nome="triangulo" [tamanho]="16" />
        </button>
        @if (escolhendo()) {
          <ul class="pl-escolha-lista">
            @for (tema of temas; track tema) {
              <li><a routerLink="/portal-lider/temas" [queryParams]="{ tema, tipo: tipo() }">{{ tema }}</a></li>
            }
          </ul>
        }
      </div>
    </div>
    <app-portal-destaque [titulo]="destaque()" />
    <div class="pl-fileiras">
      @for (fileira of fileiras(); track fileira.nome) {
        <app-portal-fileira [nome]="fileira.nome" [itens]="fileira.itens" [variante]="fileira.variante ?? 'padrao'" />
      }
    </div>
  `,
  styleUrl: './paginas.css',
  host: { '(document:keydown.escape)': 'escolhendo.set(false)' },
})
export class VitrinePagina {
  readonly tipo = input.required<Tipo>();

  protected readonly temas = TEMAS;
  protected readonly escolhendo = signal(false);
  protected readonly nome = computed(() => (this.tipo() === 'trilha' ? 'Trilhas' : 'Palestras'));
  protected readonly destaque = computed(() => titulo(DESTAQUE[this.tipo()])!);

  protected readonly fileiras = computed<Fileira[]>(() => {
    const tipo = this.tipo();
    const doTipo = TITULOS.filter((t) => t.tipo === tipo);
    const plural = this.nome().toLowerCase();
    const fileiras: Fileira[] = [
      { nome: `Top 10 ${plural} da semana`, itens: emAlta(doTipo), variante: 'top10' },
      { nome: tipo === 'trilha' ? 'Novas trilhas' : 'Novas palestras', itens: encher(doTipo.filter((t) => t.ano === 2026), tipo) },
    ];
    for (const tema of TEMAS) {
      const doTema = doTipo.filter((t) => t.temas.includes(tema));
      if (doTema.length >= 2) fileiras.push({ nome: `${this.nome()} de ${tema.toLowerCase()}`, itens: encher(doTema, tema) });
    }
    return fileiras;
  });
}
