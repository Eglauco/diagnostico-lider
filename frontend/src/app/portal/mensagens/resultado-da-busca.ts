import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { Icone } from '../icone';
import { marcar, pertoDaPalavra } from '../texto-achado';
import { TextoMarcado } from '../comunidade/texto-marcado';
import { LinhaDaConversa } from './linha-da-conversa';
import { MensagensDoPortal } from './mensagens-do-portal';
import { ACHADAS, quandoNaLista } from './regras-das-mensagens';
import type { ResultadoDaBusca } from './tipos-das-mensagens';

/** O que a busca achou, com o que foi buscado (para marcar a palavra certa enquanto a pessoa digita outra). */
interface Achados extends ResultadoDaBusca {
  q: string;
}

/**
 * O que a busca da lista achou: primeiro as pessoas com quem você conversa, depois as mensagens, com a palavra marcada.
 * Escolher uma mensagem abre a conversa nela.
 */
@Component({
  selector: 'app-resultado-da-busca',
  imports: [RouterLink, Icone, AvatarDaComunidade, LinhaDaConversa, TextoMarcado],
  template: `
    <p class="sr-only" role="status">{{ resumo() }}</p>
    @if (erro(); as e) {
      <div class="nada falhou" role="alert">
        <p>{{ e }}</p>
        <button type="button" class="m-texto" (click)="buscar(q())">Tentar de novo</button>
      </div>
    } @else if (resultado(); as r) {
      @if (pessoas().length) {
        <h2>Pessoas</h2>
        <ul>
          @for (i of pessoas(); track i.codigo) {
            <li><app-linha-da-conversa [item]="i" /></li>
          }
        </ul>
      }
      @if (mensagensAchadas().length) {
        <h2>Mensagens</h2>
        <ul>
          @for (a of mensagensAchadas(); track a.codigo + a.seq) {
            <li>
              <a
                class="achada"
                [routerLink]="['/portal-lider/mensagens', a.codigo]"
                [queryParams]="{ mensagem: a.seq }"
              >
                <app-avatar-da-comunidade
                  [nome]="a.nome"
                  [cor]="a.pessoa?.cor ?? '#4a4d55'"
                  [foto]="a.pessoa?.foto ?? null"
                  [foco]="a.pessoa?.foco ?? null"
                  [tamanho]="40"
                />
                <span class="meio">
                  <span class="cima"
                    ><b>{{ a.nome }}</b
                    ><span class="quando">{{ a.quando }}</span></span
                  >
                  <span class="texto"
                    >{{ a.minha ? 'Você: ' : '' }}<app-texto-marcado [pedacos]="a.pedacos"
                  /></span>
                </span>
              </a>
            </li>
          }
        </ul>
      }
      @if (temMais()) {
        <p class="nada">
          Estas são as {{ maximo }} mais novas. Escreva mais uma palavra para achar as antigas.
        </p>
      }
      @if (!r.pessoas.length && !r.mensagens.length) {
        <p class="nada">Nada com “{{ r.q }}” nas suas conversas.</p>
      }
      <a class="nova" routerLink="/portal-lider/mensagens/nova">
        <app-icone nome="nova-mensagem" [tamanho]="20" [espessura]="1.8" /> Falar com alguém novo
      </a>
    } @else {
      <p class="nada"><span class="m-girando" aria-hidden="true"></span> Buscando…</p>
    }
  `,
  styleUrls: ['./mensagens-base.css'],
  styles: `
    :host {
      display: block;
      padding: 0 8px;
    }
    h2 {
      margin: 10px 12px 4px;
      color: rgba(255, 255, 255, 0.66);
      font: 600 13.5px/1.4 var(--pl-fonte);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .achada {
      display: flex;
      gap: 12px;
      min-height: 64px;
      padding: 10px 12px;
      border-radius: 14px;
      color: #fff;
      text-decoration: none;
    }
    .achada:hover {
      background: rgba(255, 255, 255, 0.05);
    }
    .meio {
      display: grid;
      flex: 1;
      min-width: 0;
      align-content: center;
    }
    .cima {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 10px;
    }
    .cima b {
      overflow: hidden;
      font-size: 15px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .quando {
      flex: none;
      color: rgba(255, 255, 255, 0.56);
      font-size: 12.5px;
    }
    .texto {
      display: -webkit-box;
      overflow: hidden;
      color: rgba(255, 255, 255, 0.7);
      font-size: 14.5px;
      line-height: 1.42;
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    .nada {
      display: flex;
      align-items: center;
      gap: 12px;
      margin: 0;
      padding: 16px 14px;
      color: rgba(255, 255, 255, 0.7);
      font-size: 15px;
      line-height: 1.45;
    }
    .falhou {
      flex-direction: column;
      align-items: flex-start;
      gap: 0;
    }
    .falhou .m-texto {
      margin-left: -10px;
    }
    .nova {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      margin-top: 6px;
      padding: 0 14px;
      border-radius: 12px;
      color: #7fe3a7;
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
    }
    .nova:hover {
      background: rgba(255, 255, 255, 0.05);
    }
  `,
})
export class ResultadoDaBuscaNasMensagens {
  /** Vazio enquanto a pessoa ainda digita. */
  readonly q = input.required<string>();

  private readonly mensagens = inject(MensagensDoPortal);
  protected readonly resultado = signal<Achados | null>(null);
  protected readonly erro = signal<string | null>(null);
  private vez = 0;

  /** A linha da lista quando ela existe: fixar ou silenciar daqui aparece na hora. */
  protected readonly pessoas = computed(() =>
    (this.resultado()?.pessoas ?? []).map((i) => this.mensagens.item(i.codigo) ?? i),
  );
  protected readonly mensagensAchadas = computed(() =>
    (this.resultado()?.mensagens ?? []).map((a) => ({
      ...a,
      quando: quandoNaLista(a.em, this.mensagens.agora()),
      pedacos: pertoDaPalavra(marcar(a.texto, this.resultado()?.q ?? '')),
    })),
  );
  protected readonly maximo = ACHADAS;
  protected readonly temMais = computed(() => (this.resultado()?.mensagens.length ?? 0) >= ACHADAS);
  protected readonly resumo = computed(() => {
    const r = this.resultado();
    if (!r) return '';
    const n = r.pessoas.length + r.mensagens.length;
    return n ? `${n} ${n === 1 ? 'resultado' : 'resultados'}.` : 'Nenhum resultado.';
  });

  constructor() {
    effect(() => {
      const q = this.q();
      if (q) untracked(() => void this.buscar(q));
    });
  }

  protected async buscar(q: string): Promise<void> {
    const vez = ++this.vez;
    this.erro.set(null);
    try {
      const r = await this.mensagens.buscar(q);
      if (vez === this.vez) this.resultado.set({ ...r, q });
    } catch (e) {
      if (vez === this.vez)
        this.erro.set(falhaDe(e, 'Não deu para buscar agora. Confira a internet e tente de novo.'));
    }
  }
}
