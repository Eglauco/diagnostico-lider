import { computed, signal } from '@angular/core';

import type { ImagemReduzida } from '../../compartilhado/reduzir-imagem';
import type { MensagemNaMesa, NaMinhaMesa } from './dados-do-suporte';

/** A imagem escolhida, com a prévia que aparece antes de mandar. */
export interface ImagemEscolhida extends ImagemReduzida {
  previa: string;
}

/** Uma mensagem da equipe que o servidor ainda não confirmou. */
export interface MensagemSaindo {
  /** A mesma em toda tentativa: repetir não manda duas vezes. */
  chave: string;
  texto: string | null;
  imagem: ImagemEscolhida | null;
  /** A última mensagem que estava na tela ao escrever: o que o líder mandou depois dela continua esperando resposta. */
  lidaAte: number;
  em: string;
  estado: 'enviando' | 'falhou';
  /** O que o servidor explicou (nula: foi a internet). */
  falha: string | null;
}

/** Tudo do atendimento menos as mensagens, que se juntam às que a tela já tem. */
export type SemAsMensagens = Omit<NaMinhaMesa, 'mensagens'>;

/** Um atendimento aberto nesta aba: o que o servidor contou e o que ainda está saindo. */
export class ConversaAberta {
  readonly dados = signal<SemAsMensagens | null>(null);
  readonly mensagens = signal<readonly MensagemNaMesa[]>([]);
  readonly saindo = signal<readonly MensagemSaindo[]>([]);
  /** Alguma ainda está a caminho: as que falharam esperam a pessoa. */
  readonly enviando = computed(() => this.saindo().some((m) => m.estado === 'enviando'));
  /** Pronta no campo, esperando a pessoa mandar: trocar de conversa não a perde. */
  readonly imagem = signal<ImagemEscolhida | null>(null);
  /** A última mensagem, da janela de encerrar: fechar a janela para reler a conversa não a perde. */
  readonly despedida = signal('');
  /** Por que não abriu (nula: abriu, ou ainda está abrindo). */
  readonly falha = signal<string | null>(null);
  /** O que está sendo feito agora: um botão por vez. */
  readonly fazendo = signal<string | null>(null);
  /** O que não deu certo na última ação: fica nesta conversa, mesmo que a pessoa já esteja em outra. */
  readonly naoDeu = signal<string | null>(null);

  /** Sou eu quem atende e a conversa está aberta: dá para escrever. */
  readonly minha = computed(() => {
    const d = this.dados();
    return !!d && d.meu && d.resumo.situacao === 'conversa';
  });

  /** Tem algo da pessoa que ainda não foi: não sai da memória, e o navegador pergunta antes de fechar a aba. */
  readonly temOQueMandar = computed(
    () => this.saindo().length > 0 || (this.minha() && this.imagem() !== null),
  );

  /** Mudou no servidor e ainda não foi lida de novo. */
  velha = true;
  /** A versão mais nova de que esta aba ouviu falar. */
  versao = 0;
  buscando = false;
  buscarDeNovo = false;
  mandando = false;
  /** Até onde a equipe já leu, pelo que o servidor contou e pelo que passou por esta tela. */
  lidaAte = 0;

  constructor(readonly id: number) {}

  /** As que o líder mandou depois desta. */
  doLiderDepoisDe(seq: number): readonly MensagemNaMesa[] {
    return this.mensagens().filter((m) => m.de === 'lider' && m.seq > seq);
  }

  /** O número da última mensagem que a tela tem: o servidor manda só as de depois. */
  get ultima(): number {
    return this.mensagens().at(-1)?.seq ?? 0;
  }

  /** Junta o que chegou ao que já estava. Uma resposta que demorou não leva nada para trás. */
  receber(r: NaMinhaMesa): void {
    const { mensagens, ...resto } = r;
    const antes = this.dados();
    this.lidaAte = Math.max(this.lidaAte, r.detalhes.lidaPelaEquipe);
    this.versao = Math.max(this.versao, r.resumo.versao);
    if (!antes || r.resumo.versao >= antes.resumo.versao) {
      this.dados.set(resto);
      // A resposta a um envio pode chegar depois do aviso de que algo mais mudou.
      this.velha = r.resumo.versao < this.versao;
    }
    if (mensagens.length) {
      const porSeq = new Map(this.mensagens().map((m) => [m.seq, m]));
      for (const m of mensagens) porSeq.set(m.seq, m);
      this.mensagens.set([...porSeq.values()].sort((a, b) => a.seq - b.seq));
      const chegaram = new Set(mensagens.map((m) => m.chave));
      if (this.saindo().some((m) => chegaram.has(m.chave))) {
        this.saindo.update((l) => l.filter((m) => !this.saiu(m, chegaram)));
      }
    }
  }

  private saiu(m: MensagemSaindo, chegaram: Set<string>): boolean {
    const foi = chegaram.has(m.chave);
    if (foi && m.imagem) URL.revokeObjectURL(m.imagem.previa);
    return foi;
  }
}
