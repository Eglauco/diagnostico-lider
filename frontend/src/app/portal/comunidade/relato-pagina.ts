import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { ComunidadeDoPrototipo } from './comunidade-do-prototipo';
import { MolduraDaComunidade } from './moldura-da-comunidade';

/** Contar ao trio como foi a prática: o que fiz, o que aconteceu e o que ajusto na próxima. */
@Component({
  selector: 'app-relato-pagina',
  imports: [RouterLink, FormField, Icone, MolduraDaComunidade],
  template: `
    <app-moldura-da-comunidade [cabeca]="false">
    <form class="escrever" novalidate (submit)="contar($event)">
      <div class="corpo">
        <a class="voltar" routerLink="/portal-lider/comunidade/trio"><app-icone nome="seta-esquerda" [tamanho]="20" /> Voltar ao trio</a>
        <p class="c-sobre">Semana {{ trio().semana }} de {{ trio().semanas }}</p>
        <h1 class="c-titulo">Conte ao trio como foi</h1>
        <p class="c-texto">{{ trio().pratica }}</p>

        <label class="c-rotulo" for="campo-fiz">O que você fez <span class="c-dica">Com quem (o cargo, não o nome) e como.</span></label>
        <textarea id="campo-fiz" class="c-campo" rows="3" [formField]="campos.fiz"></textarea>

        <label class="c-rotulo" for="campo-aconteceu">O que aconteceu <span class="c-dica">Como a pessoa reagiu. Vale contar o que não deu certo.</span></label>
        <textarea id="campo-aconteceu" class="c-campo" rows="3" [formField]="campos.aconteceu"></textarea>

        <label class="c-rotulo" for="campo-ajusto">O que você ajusta na próxima</label>
        <textarea id="campo-ajusto" class="c-campo" rows="2" [formField]="campos.ajusto"></textarea>

        <p class="c-aviso"><app-icone nome="cadeado" [tamanho]="16" /> Só você, {{ colegas() }} leem.</p>
      </div>
      <div class="rodape">
        <button type="submit" class="j-botao j-botao-verde" [disabled]="!pronto()">Contar ao trio</button>
      </div>
    </form>

    <div lado>
      <section class="dicas" aria-labelledby="dicas-titulo">
        <h2 id="dicas-titulo" class="c-titulo-pequeno">Como contar bem</h2>
        <ol>
          <li>Seja concreto: o que você disse e o que a pessoa respondeu.</li>
          <li>Vale contar o que não deu certo. O trio aprende mais com isso.</li>
          <li>Na sexta, um de vocês traz um caso e cada um faz um combinado.</li>
        </ol>
      </section>
    </div>
    </app-moldura-da-comunidade>
  `,
  styleUrls: ['../jornada/jornada-base.css', './comunidade-base.css', './escrever-pagina.css'],
})
export class RelatoPagina {
  protected readonly estado = inject(ComunidadeDoPrototipo);
  private readonly router = inject(Router);

  protected readonly trio = computed(() => this.estado.comunidade().trio);
  protected readonly colegas = computed(() =>
    this.trio()
      .colegas.map((c) => c.nome.split(' ')[0])
      .join(' e '),
  );

  private readonly modelo = signal({ fiz: '', aconteceu: '', ajusto: '' });
  protected readonly campos = form(this.modelo, (c) => {
    maxLength(c.fiz, 1000);
    maxLength(c.aconteceu, 1000);
    maxLength(c.ajusto, 600);
  });
  protected readonly pronto = computed(() => {
    const m = this.modelo();
    return m.fiz.trim().length > 4 && m.aconteceu.trim().length > 4;
  });

  protected contar(evento: Event): void {
    evento.preventDefault();
    if (!this.pronto()) return;
    const m = this.modelo();
    this.estado.contarRelato(m.fiz.trim(), m.aconteceu.trim(), m.ajusto.trim());
    void this.router.navigate(['/portal-lider/comunidade/trio'], { queryParams: { contou: 1 }, fragment: 'contou', replaceUrl: true });
  }
}
