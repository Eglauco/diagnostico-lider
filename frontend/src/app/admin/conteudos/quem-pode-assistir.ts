import { Component, computed, inject, input, output, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { PlanosApi } from '../planos/planos-api';
import { ConteudoDetalhe, ConteudosApi } from './conteudos-api';

/** Quem assiste a um conteúdo, inteiro: todos, ou só quem assina. Vale na hora. */
@Component({
  selector: 'app-quem-pode-assistir',
  imports: [RouterLink],
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    .opcao {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 18px;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      cursor: pointer;
    }
    .opcao:has(:checked) {
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 2px var(--color-abeto);
    }
    .opcao:has(:focus-visible) {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .opcao input {
      width: 20px;
      height: 20px;
      margin-top: 2px;
      flex: none;
      accent-color: var(--color-abeto);
      outline: none;
    }
  `,
  template: `
    <section class="bloco" aria-labelledby="titulo-acesso">
      <h2 id="titulo-acesso" class="bloco-titulo">Quem pode assistir</h2>
      <div class="mt-3 grid gap-2" role="radiogroup" aria-labelledby="titulo-acesso">
        @for (o of opcoes; track o.nome) {
          <label class="opcao">
            <input
              type="radio"
              name="quem-pode-assistir"
              [checked]="conteudo().exclusivo === o.exclusivo"
              [disabled]="salvando()"
              (change)="mudar(o.exclusivo)"
            />
            <span class="min-w-0">
              <span class="block text-[15.5px] font-semibold">{{ o.nome }}</span>
              <span class="block text-[13.5px] leading-snug text-abeto-2">{{ o.texto }}</span>
            </span>
          </label>
        }
      </div>
      @if (conteudo().exclusivo && !conteudo().trailer) {
        <p class="mt-3 text-[14px] leading-snug text-abeto-2">
          Falta o trailer. É o único vídeo que quem está no plano gratuito vê deste conteúdo, e é
          ele que dá vontade de assinar.
        </p>
      }
      @if (desligado()) {
        <p class="mt-3 rounded-2xl bg-[#FBF0DC] px-4 py-3 text-[14px] leading-snug text-[#6b4300]">
          Os exclusivos estão desligados: por enquanto, todos assistem a tudo.
          <a
            routerLink="/administrador/planos/ajustes"
            class="font-semibold underline underline-offset-2"
            >Abrir os ajustes</a
          >
        </p>
      }
      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }
    </section>
  `,
})
export class QuemPodeAssistir {
  private readonly api = inject(ConteudosApi);
  private readonly planos = inject(PlanosApi);

  readonly conteudo = input.required<ConteudoDetalhe>();
  readonly mudou = output<ConteudoDetalhe>();

  protected readonly opcoes = [
    { nome: 'Todos', texto: 'Também quem está no plano gratuito.', exclusivo: false },
    {
      nome: 'Só quem assina',
      texto: 'Os outros abrem a tela e veem o trailer, as aulas, os materiais e a avaliação.',
      exclusivo: true,
    },
  ];
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);

  private readonly painel = resource({ loader: () => this.planos.painel() });
  protected readonly desligado = computed(
    () =>
      this.conteudo().exclusivo &&
      this.painel.hasValue() &&
      !this.painel.value().configuracao.exclusivosValem,
  );

  protected async mudar(exclusivo: boolean): Promise<void> {
    this.salvando.set(true);
    this.erro.set(null);
    try {
      this.mudou.emit(await this.api.mudarAcesso(this.conteudo().id, exclusivo));
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para mudar. Tente de novo.');
    } finally {
      this.salvando.set(false);
    }
  }
}
