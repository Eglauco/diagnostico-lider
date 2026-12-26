import { computed, DOCUMENT, inject, Service, signal } from '@angular/core';

import { primeiroNome } from '../catalogo';
import { ContaPortal } from '../conta/conta-portal';
import { corDe } from '../ranking/dados-do-ranking';
import type { Ancora } from './menu-flutuante';
import { MensagensDoPortal } from './mensagens-do-portal';
import { deOndeEATrecho, diaInteiro, emFrases } from './regras-das-mensagens';
import type { Combinado, Mensagem, NaTela, Olhares, Trecho } from './tipos-das-mensagens';

/** A janela aberta por cima da conversa. */
export type Janela =
  | { qual: 'combinado'; texto: string; trecho: Trecho | null }
  | { qual: 'aula' }
  | { qual: 'olhares' }
  | { qual: 'como-foi'; combinado: Combinado }
  | { qual: 'responder-olhares'; olhares: Olhares }
  | { qual: 'denunciar'; marcada: number | null }
  | { qual: 'apagar'; mensagem: Mensagem }
  | { qual: 'limpar' }
  | { qual: 'bloquear' };

/** O menu de uma mensagem: de onde ele sai no computador; no celular, ele sobe de baixo com a mensagem em destaque. */
export interface MenuAberto {
  mensagem: Mensagem;
  ancora: Ancora;
}

/**
 * O que está acontecendo na conversa aberta: a quem a pessoa responde, o que ela está editando, a janela e o menu
 * abertos. Uma por conversa na tela; o campo de escrever, as bolhas e os cartões falam com ela.
 */
@Service({ autoProvided: false })
export class MesaDaConversa {
  readonly mensagens = inject(MensagensDoPortal);
  private readonly documento = inject(DOCUMENT);
  private readonly conta = inject(ContaPortal);

  /** Você, para as suas respostas dentro de um cartão. */
  readonly eu = computed(() => ({
    nome: this.conta.pessoa()?.nome ?? 'Você',
    cor: corDe(this.mensagens.eu()?.codigo ?? ''),
    foto: this.conta.pessoa()?.foto ?? null,
    foco: null,
  }));

  readonly codigo = signal('');
  readonly conversa = computed(() => this.mensagens.conversa(this.codigo()));
  /** O primeiro nome da outra pessoa ("Quem saiu", quando a conta não existe mais). */
  readonly nome = computed(() => {
    const c = this.conversa();
    return c?.pessoa ? primeiroNome(c.nome) : 'Quem saiu';
  });
  /** O mesmo, no meio de uma frase: "Combinado de quem saiu". */
  readonly nomeNoMeio = computed(() => (this.conversa()?.pessoa ? this.nome() : 'quem saiu'));
  /** Dá para escrever, reagir e combinar agora. */
  readonly podeEscrever = computed(() => {
    const c = this.conversa();
    return c?.situacao === 'aceita' && !c.impedimento;
  });
  /** O seu pedido ainda espera a resposta: só ele está na conversa, e dá para corrigir o texto. */
  readonly esperando = computed(() => this.conversa()?.impedimento === 'esperando');
  /** Os seus combinados abertos aqui (até três por conversa). */
  readonly meusAbertos = computed(
    () => this.conversa()?.combinados.filter((k) => k.meu && k.situacao === 'aberto').length ?? 0,
  );

  /** O tema que a pessoa tocou no perfil: o campo vazio convida a perguntar sobre ele. */
  readonly assunto = signal<string | null>(null);
  readonly respondendo = signal<Mensagem | null>(null);
  readonly editando = signal<Mensagem | null>(null);
  readonly janela = signal<Janela | null>(null);
  readonly menu = signal<MenuAberto | null>(null);
  /** A gaveta da pessoa ou o menu do topo estão por cima da conversa; as achadas da busca também. */
  readonly porCima = signal(false);
  readonly buscando = signal(false);
  /** Algo tapa as mensagens: nada conta como lido enquanto isso. */
  readonly coberta = computed(
    () => !!this.janela() || !!this.menu() || this.porCima() || this.buscando(),
  );
  /** Para onde a lista de mensagens deve ir (a vez muda para ir de novo ao mesmo lugar). */
  readonly destino = signal<{ seq: number; vez: number; focar: boolean } | null>(null);
  /** Pede o cursor no campo de escrever. */
  readonly foco = signal(0);
  /** As mensagens cobertas que a pessoa escolheu ver. */
  private readonly vistas = signal<ReadonlySet<number>>(new Set());
  private vez = 0;

  escrever(): void {
    this.foco.update((n) => n + 1);
  }

  responder(m: Mensagem): void {
    this.editando.set(null);
    this.respondendo.set(m);
    this.escrever();
  }

  editar(m: Mensagem): void {
    this.respondendo.set(null);
    this.editando.set(m);
    this.escrever();
  }

  /** Leva a conversa até uma mensagem, com o foco nela (sem focar: o cursor fica no campo de escrever). */
  irPara(seq: number, focar = true): void {
    this.destino.set({ seq, vez: ++this.vez, focar });
  }

  /** O cartão de um combinado. Se for antigo, a conversa busca as mensagens até ele. */
  irParaOCombinado(k: Combinado, focar = true): void {
    this.irPara(k.seq, focar);
  }

  podeEditar(m: Mensagem): boolean {
    return (
      m.minha &&
      m.tipo === 'texto' &&
      !m.apagada &&
      (this.podeEscrever() || this.esperando()) &&
      !!m.editavelAte &&
      Date.parse(m.editavelAte) > Date.now()
    );
  }

  vista(m: Mensagem): boolean {
    return m.alerta !== 'ofensa' || this.vistas().has(m.seq);
  }

  mostrar(m: Mensagem): void {
    this.vistas.update((v) => new Set(v).add(m.seq));
  }

  async reagir(m: Mensagem, reacao: string): Promise<void> {
    const falha = await this.mensagens.reagir(this.codigo(), m.seq, reacao);
    if (falha) this.mensagens.dizer(falha);
  }

  async copiar(m: Mensagem): Promise<void> {
    const texto = this.textoDe(m);
    try {
      await this.documento.defaultView!.navigator.clipboard.writeText(texto);
      this.mensagens.dizer('Mensagem copiada.');
    } catch {
      this.mensagens.dizer('O navegador não deixou copiar. Selecione o texto e copie.');
    }
  }

  async estouJunto(c: Combinado, junto: boolean): Promise<void> {
    const falha = await this.mensagens.estouJunto(this.codigo(), c, junto);
    if (falha) this.mensagens.dizer(falha);
  }

  /** O que dá para copiar de uma mensagem ('' quando não há texto). */
  textoDe(m: Mensagem): string {
    if (m.apagada) return '';
    if (m.tipo === 'combinado') return m.combinado?.texto ?? '';
    if (m.tipo === 'como-foi')
      return [m.comoFoi?.aconteceu, m.comoFoi?.diferente].filter(Boolean).join('\n\n');
    if (m.tipo === 'olhares') return m.olhares?.pergunta ?? '';
    return m.texto ?? '';
  }

  /** Uma linha do que a mensagem diz, para a citação: igual ao resumo que o servidor escreve. */
  resumoDe(m: Mensagem | NaTela): string {
    if (m.apagada) return 'Mensagem apagada';
    if (!this.vista(m)) return 'Mensagem que pode ofender';
    switch (m.tipo) {
      case 'trecho':
        return m.texto || m.trecho?.nome || m.trecho?.conteudoNome || 'Uma aula';
      case 'combinado':
        return m.combinado?.texto ?? '';
      case 'como-foi': {
        const f = m.comoFoi;
        const contou = f?.aconteceu ? `: ${f.aconteceu}` : '';
        if (f?.como === 'feito') return `Combinado feito${contou}`;
        if (f?.como === 'ainda-nao') return `Ainda não deu${contou}`;
        if (f?.como === 'desfeito') return 'Combinado desfeito';
        return f?.dia ? `Combinado remarcado para ${diaInteiro(f.dia)}` : 'Combinado remarcado';
      }
      case 'olhares':
        return m.olhares?.pergunta ?? '';
      default:
        return m.texto ?? '';
    }
  }

  /** O que uma mensagem é e o que ela diz, sem o cartão à vista: para o leitor de tela e para a denúncia. */
  descricaoDe(m: Mensagem | NaTela): string {
    if (m.apagada) return 'Mensagem apagada';
    if (!this.vista(m)) return 'Mensagem que pode ofender';
    switch (m.tipo) {
      case 'trecho': {
        const aula = m.trecho?.nome ?? m.trecho?.conteudoNome ?? 'uma aula';
        return m.texto ? `${m.texto} (${aula})` : `Aula: ${aula}`;
      }
      case 'combinado':
        return `Combinado: ${m.combinado?.texto ?? ''}`;
      case 'como-foi':
        return this.descricaoDoComoFoi(m);
      case 'olhares':
        return `Dois olhares: ${m.olhares?.pergunta ?? ''}`;
      default:
        return m.texto ?? '';
    }
  }

  private descricaoDoComoFoi(m: Mensagem): string {
    const o = m.combinado?.texto ?? '';
    const f = m.comoFoi;
    const diferente = f?.diferente ? `Faria diferente: ${f.diferente}` : null;
    switch (f?.como) {
      case 'feito':
        return emFrases(`Combinado feito: ${o}`, f.aconteceu, diferente);
      case 'ainda-nao':
        return emFrases(`Ainda não deu: ${o}`, f.aconteceu, diferente);
      case 'remarcado':
        return `Combinado remarcado para ${f.dia ? diaInteiro(f.dia) : 'outro dia'}: ${o}`;
      default:
        return `Combinado desfeito: ${o}`;
    }
  }

  /** "Fatos, não rótulos (Conversas difíceis · aula 3)", para o leitor de tela. */
  aulaPorExtenso(t: Trecho): string {
    return `${t.nome ?? t.conteudoNome ?? 'Conteúdo'} (${deOndeEATrecho(t)})`;
  }
}
