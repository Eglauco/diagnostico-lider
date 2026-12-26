import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { CentralDoSuporte } from './central-do-suporte';
import { primeiroNome } from './contas-do-suporte';
import type { ConversaAberta } from './conversa-aberta';
import { Colega, LIMITES } from './dados-do-suporte';
import { JanelaDaCentral } from './janela-da-central';
import { Rosto } from './rosto';

/** Passar a conversa: para quem está atendendo agora, com uma nota que o líder não vê, ou de volta para a fila. */
@Component({
  selector: 'app-janela-de-passar',
  imports: [JanelaDaCentral, Rosto],
  styleUrls: ['./suporte.css', './formulario-da-central.css'],
  template: `
    <app-janela-da-central
      titulo="Passar a conversa"
      [ocupada]="!!conversa().fazendo()"
      [porSalvar]="!!nota().trim()"
      (fechou)="fechou.emit()"
    >
      @if (colegas().length) {
        <fieldset>
          <legend>Para quem?</legend>
          @for (c of colegas(); track c.id) {
            <label class="escolha">
              <input
                type="radio"
                name="passar-para"
                [checked]="para() === c.id"
                (change)="para.set(c.id)"
              />
              <app-rosto
                [nome]="c.nomeNoPainel"
                [foto]="c.foto"
                [lado]="36"
                [equipe]="true"
                [situacao]="c.situacao"
              />
              <span>
                {{ c.nome }}
                <small>
                  {{ c.conversas === 1 ? '1 conversa' : c.conversas + ' conversas'
                  }}{{ c.situacao === 'pausa' ? ' · em pausa' : '' }}
                </small>
              </span>
            </label>
          }
        </fieldset>
      } @else {
        <p class="vazio">
          Ninguém mais está atendendo agora. Você pode devolver a conversa para a fila:
          {{ nome() }} volta com prioridade, e quem assumir vê tudo o que já foi escrito.
        </p>
      }
      <label class="nome-do-campo" for="nota-de-quem-passa"
        >O que quem continuar precisa saber? <small>Opcional</small></label
      >
      <textarea
        id="nota-de-quem-passa"
        rows="3"
        autocapitalize="sentences"
        [attr.maxlength]="limite"
        [value]="nota()"
        (input)="nota.set($any($event.target).value)"
      ></textarea>
      <p class="ajuda">
        O líder não vê esta nota: só o aviso de que outra pessoa assumiu, já com o histórico.
      </p>
      @if (falha(); as f) {
        <p class="falha" role="alert">{{ f }}</p>
      }
      <div pe class="botoes">
        @if (colegas().length) {
          <button
            type="button"
            class="botao-mesa forte grande"
            [attr.aria-busy]="conversa().fazendo() === 'transferir'"
            [disabled]="para() === null || !!conversa().fazendo()"
            (click)="passar()"
          >
            {{ conversa().fazendo() === 'transferir' ? 'Passando…' : 'Passar a conversa' }}
          </button>
        }
        <button
          type="button"
          class="botao-mesa grande"
          [disabled]="!!conversa().fazendo()"
          (click)="devolver()"
        >
          {{ conversa().fazendo() === 'devolver' ? 'Devolvendo…' : 'Devolver para a fila' }}
        </button>
      </div>
    </app-janela-da-central>
  `,
})
export class JanelaDePassar {
  private readonly central = inject(CentralDoSuporte);
  private readonly janela = viewChild.required(JanelaDaCentral);

  readonly conversa = input.required<ConversaAberta>();
  readonly fechou = output();

  protected readonly limite = LIMITES.nota;
  protected readonly nota = signal('');
  /** A mesma enquanto o texto não muda: repetir não grava a nota duas vezes. */
  private readonly chave = linkedSignal({
    source: this.nota,
    computation: () => crypto.randomUUID(),
  });
  protected readonly falha = signal<string | null>(null);
  protected readonly nome = computed(() =>
    primeiroNome(this.conversa().dados()?.resumo.nome ?? 'O líder'),
  );
  /** Quem está atendendo, menos quem já está com a conversa; disponível vem antes, e depois quem tem menos conversas. */
  private readonly podem = computed(() => {
    const com = this.conversa().dados()?.resumo.atendente?.id;
    return (this.central.mesa()?.equipe ?? [])
      .filter((c) => c.id !== com && c.situacao !== 'fora')
      .sort((a, b) => a.situacao.localeCompare(b.situacao) || a.conversas - b.conversas);
  });
  /** A ordem é a de quando a janela abriu, com quem chegou depois no fim: ninguém troca de lugar na hora do clique. */
  protected readonly colegas = linkedSignal<readonly Colega[], readonly Colega[]>({
    source: this.podem,
    computation: (agora, antes) => {
      const ordem = antes?.value.map((c) => c.id) ?? [];
      const lugar = (c: Colega) => (ordem.includes(c.id) ? ordem.indexOf(c.id) : ordem.length);
      return [...agora].sort((a, b) => lugar(a) - lugar(b));
    },
  });
  /** Com uma pessoa só para receber, ela já vem marcada; e a escolha fica enquanto a pessoa estiver na lista. */
  protected readonly para = linkedSignal<readonly number[], number | null>({
    source: () => this.colegas().map((c) => c.id),
    computation: (ids, antes) => {
      const quer = antes ? antes.value : ids.length === 1 ? ids[0] : null;
      return quer !== null && ids.includes(quer) ? quer : null;
    },
  });

  protected async passar(): Promise<void> {
    const para = this.para();
    if (para === null) return;
    this.terminar(await this.central.transferir(this.conversa(), para, this.nota()));
  }

  protected async devolver(): Promise<void> {
    const c = this.conversa();
    const nota = this.nota().trim();
    const falha = nota ? await this.central.anotar(c, nota, this.chave()) : null;
    this.terminar(falha ?? (await this.central.agir(c, 'devolver')));
  }

  private terminar(falha: string | null): void {
    this.falha.set(falha);
    if (!falha) this.janela().fechar();
  }
}
