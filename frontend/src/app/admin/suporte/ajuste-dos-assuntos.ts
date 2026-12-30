import { Component, computed, inject, input, signal } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../../portal/icone';
import type { Ajustes, Assunto } from './dados-do-suporte';
import { seOFocoSumir } from './foco';
import { DesenhoDoAssunto } from './icone-do-assunto';
import { JanelaDoAssunto } from './janela-do-assunto';
import { OsAjustes } from './os-ajustes';

/** O mesmo limite do servidor (PainelDosAjustes.java). */
const MAXIMO = 12;

/** Os assuntos que o líder escolhe ao pedir ajuda, na ordem da tela dele, cada um com as suas dicas. */
@Component({
  selector: 'app-ajuste-dos-assuntos',
  imports: [DesenhoDoAssunto, Icone, JanelaDoAssunto],
  styleUrls: ['./suporte.css', './formulario-da-central.css', './ajustes.css'],
  styles: `
    .desenho {
      display: grid;
      width: 44px;
      height: 44px;
      flex: none;
      place-items: center;
      border-radius: 14px;
      background: var(--color-nevoa);
    }
    .fora .desenho {
      background: none;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      color: var(--color-abeto-2);
    }
    .ordem {
      display: flex;
      flex: none;
    }
    .sobre strong {
      margin-right: 6px;
    }
    @media (width < 40rem) {
      .itens > li {
        flex-wrap: wrap;
      }
      .itens .sobre {
        flex-basis: calc(100% - 60px);
      }
      .ordem {
        margin-left: auto;
      }
    }
  `,
  template: `
    <section class="quadro" aria-labelledby="ajuste-assuntos">
      <div class="cabeca">
        <div>
          <h3 id="ajuste-assuntos">Assuntos e dicas</h3>
          <p class="explica">
            Ao pedir ajuda, o líder escolhe um assunto e vê as dicas dele antes de escrever. Uma boa
            dica resolve na hora, sem fila.
          </p>
        </div>
        @if (t().assuntos.length < maximo) {
          <button type="button" class="botao-mesa forte" (click)="abrir(null)">
            <app-icone nome="mais" [tamanho]="18" />
            Novo assunto
          </button>
        }
      </div>
      <ol class="itens">
        @for (s of t().assuntos; track s.id; let i = $index, primeiro = $first, ultimo = $last) {
          <li [class.fora]="!s.ativo" [attr.data-assunto]="s.id">
            <span class="desenho"><app-icone-do-assunto [icone]="s.icone" /></span>
            <div class="sobre">
              <strong>{{ s.nome }}</strong>
              @if (!s.ativo) {
                <span class="etiqueta">Fora do ar</span>
              } @else if (s.esperaOPlano) {
                <span class="etiqueta">Ainda não aparece</span>
              }
              <small>{{ resumo(s) }}</small>
              @if (s.ativo && s.esperaOPlano) {
                <small>O líder vê quando os conteúdos exclusivos forem ligados, em Planos.</small>
              }
            </div>
            <div class="ordem">
              <button
                type="button"
                class="botao-icone"
                data-passo="-1"
                [attr.aria-label]="'Subir ' + s.nome"
                [class.invisible]="primeiro"
                (click)="mover(i, -1)"
              >
                <app-icone nome="seta-cima" [tamanho]="19" />
              </button>
              <button
                type="button"
                class="botao-icone"
                data-passo="1"
                [attr.aria-label]="'Descer ' + s.nome"
                [class.invisible]="ultimo"
                (click)="mover(i, 1)"
              >
                <app-icone nome="seta-baixo" [tamanho]="19" />
              </button>
            </div>
            <button type="button" class="botao-mesa" (click)="abrir(s)">
              Mudar<span class="sr-only"> {{ s.nome }}</span>
            </button>
          </li>
        } @empty {
          <li class="sobre">Sem assuntos, o líder vai direto para a conversa.</li>
        }
      </ol>
      @if (a.falha('ordem'); as e) {
        <p class="falha" role="alert">{{ e }}</p>
      }
      @if (a.gravado() === 'assunto' || a.gravado() === 'ordem') {
        <p class="gravado" role="status">
          <app-icone nome="ok" [tamanho]="17" />{{
            a.gravado() === 'ordem' ? mudouDeLugar() : salvo()
          }}
        </p>
      }
    </section>
    @if (janela(); as j) {
      <app-janela-do-assunto
        [assunto]="j.assunto"
        (fechou)="janela.set(null); focar('.cabeca button')"
      />
    }
  `,
})
export class AjusteDosAssuntos {
  protected readonly a = inject(OsAjustes);
  protected readonly focar = seOFocoSumir();
  readonly t = input.required<Ajustes>();

  protected readonly maximo = MAXIMO;
  protected readonly janela = signal<{ assunto: Assunto | null } | null>(null);
  protected readonly mudouDeLugar = signal('');
  private readonly mexido = signal<number | null>(null);
  protected readonly salvo = computed(() =>
    this.t().assuntos.find((s) => s.id === this.mexido())?.esperaOPlano
      ? 'Salvo. É assim que o líder vai ver quando os exclusivos forem ligados.'
      : 'Salvo. Os líderes já veem assim.',
  );

  protected resumo(s: Assunto): string {
    const dicas = s.dicas.length === 1 ? '1 dica' : `${s.dicas.length || 'Sem'} dicas`;
    if (!s.usos) return `${dicas} · ainda sem atendimentos`;
    return `${dicas} · ${s.usos === 1 ? '1 atendimento' : `${numero(s.usos)} atendimentos`}`;
  }

  protected abrir(assunto: Assunto | null): void {
    this.a.semFalha();
    this.mexido.set(assunto?.id ?? null);
    this.janela.set({ assunto });
  }

  protected async mover(de: number, passo: 1 | -1): Promise<void> {
    const { id, nome } = this.t().assuntos[de];
    const para = de + passo;
    const ids = this.t().assuntos.map((s) => s.id);
    [ids[de], ids[para]] = [ids[para], ids[de]];
    this.mudouDeLugar.set(`Salvo. “${nome}” agora é o ${para + 1}º da lista.`);
    if (!(await this.a.gravar('ordem', (api) => api.ordenarAssuntos(ids)))) return;
    // O item mudou de lugar na página, e o botão perdeu o foco. Na ponta da lista, sobra só o outro.
    const naPonta = para === 0 || para === ids.length - 1;
    this.focar(`[data-assunto="${id}"] [data-passo="${naPonta ? -passo : passo}"]`);
  }
}
