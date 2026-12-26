import { Component, computed, inject, input, linkedSignal, signal, untracked } from '@angular/core';

import { Icone } from '../icone';
import type { AtendimentoNaTela } from './atendimento-na-tela';
import { faltou, LIMITE_DO_COMENTARIO, perguntaDaNota } from './regras-do-suporte';
import { SuaAula } from './sua-aula';
import { SuporteDoPortal } from './suporte-do-portal';
import type { Resolveu } from './tipos-do-suporte';

let proxima = 0;

interface Escolhas {
  nota?: number;
  resolveu?: Resolveu;
}
/** O que não foi, dito perto de onde a pessoa clicou. */
type Falhas = Partial<Record<'nota' | 'resolveu' | 'comentario', string | null>>;

/**
 * Como foi o atendimento, no fim da conversa e sem uma janela por cima. A nota vale assim que é escolhida, e o resto é opcional.
 * Quem não ficou bem atendido continua a conversa dali mesmo, pelo botão do pé da tela.
 */
@Component({
  selector: 'app-avaliacao-do-atendimento',
  imports: [Icone, SuaAula],
  templateUrl: './avaliacao-do-atendimento.html',
  styleUrls: [
    '../mensagens/mensagens-base.css',
    './cartoes-do-fio.css',
    './avaliacao-do-atendimento.css',
  ],
})
export class AvaliacaoDoAtendimento {
  private readonly suporte = inject(SuporteDoPortal);

  readonly a = input.required<AtendimentoNaTela>();
  /** Ainda dá para voltar a esta mesma conversa. */
  readonly podeContinuar = input(false);

  protected readonly id = `avaliar-${++proxima}`;
  protected readonly limite = LIMITE_DO_COMENTARIO;
  protected readonly perguntaDaNota = perguntaDaNota;
  protected readonly notas = Array.from({ length: 11 }, (_, n) => n);
  protected readonly respostas: { id: Resolveu; nome: string }[] = [
    { id: 'sim', nome: 'Sim' },
    { id: 'em-parte', nome: 'Em parte' },
    { id: 'nao', nome: 'Não' },
  ];

  protected readonly dada = computed(() => this.a().estado()?.avaliacao ?? null);
  protected readonly ficouSemResposta = computed(
    () => this.a().estado()?.fim === 'inatividade' && this.dada()?.nota === null,
  );
  protected readonly abriu = signal(false);
  /** O que está indo: aparece na hora e, se não for, volta ao que estava. */
  protected readonly mandando = signal<Escolhas>({});
  protected readonly nota = computed(() => this.mandando().nota ?? this.dada()?.nota ?? null);
  protected readonly resolveu = computed(
    () => this.mandando().resolveu ?? this.dada()?.resolveu ?? null,
  );
  /** Quem encerrou dizendo se resolveu não precisa dizer de novo. */
  private readonly jaDisse = linkedSignal<AtendimentoNaTela, boolean>({
    source: this.a,
    computation: (a) => untracked(() => (a.estado()?.avaliacao?.resolveu ?? null) !== null),
  });
  protected readonly perguntarSeResolveu = computed(() => !this.jaDisse());
  protected readonly ficouFaltando = computed(() => faltou(this.nota(), this.resolveu()));
  protected readonly falhas = signal<Falhas>({});

  /** O que ela começou a escrever e ainda não enviou, ou o que já enviou. */
  protected readonly comentario = linkedSignal<AtendimentoNaTela, string>({
    source: this.a,
    computation: (a) =>
      untracked(
        () => this.suporte.comentarioGuardado(a) || (a.estado()?.avaliacao?.comentario ?? ''),
      ),
  });
  protected readonly enviandoComentario = signal(false);
  protected readonly comentarioFoi = computed(
    () => this.comentario().trim() === (this.dada()?.comentario ?? ''),
  );

  /** Duas escolhas seguidas vão na ordem: a última é a que fica. */
  private vez: Promise<unknown> = Promise.resolve();

  protected dar(o: Escolhas): void {
    if (o.nota === this.nota() || (o.resolveu && o.resolveu === this.resolveu())) return;
    const onde = o.resolveu ? 'resolveu' : 'nota';
    this.falhou(onde, null);
    this.mandando.update((m) => ({ ...m, ...o }));
    this.vez = this.vez.then(async () => {
      const falha = await this.suporte.avaliar(this.a(), o);
      // Só sai o que foi agora: uma escolha mais nova ainda está a caminho.
      this.mandando.update((m) => ({
        nota: m.nota === o.nota ? undefined : m.nota,
        resolveu: m.resolveu === o.resolveu ? undefined : m.resolveu,
      }));
      this.falhou(onde, falha);
    });
  }

  protected escreveu(texto: string): void {
    this.comentario.set(texto);
    this.suporte.guardarComentario(this.a(), texto);
  }

  protected async comentar(): Promise<void> {
    this.falhou('comentario', null);
    this.enviandoComentario.set(true);
    await this.vez;
    const falha = await this.suporte.avaliar(this.a(), { comentario: this.comentario().trim() });
    this.falhou('comentario', falha);
    this.enviandoComentario.set(false);
    if (!falha) this.suporte.guardarComentario(this.a(), '');
  }

  private falhou(onde: keyof Falhas, falha: string | null): void {
    this.falhas.update((f) => ({ ...f, [onde]: falha }));
  }
}
