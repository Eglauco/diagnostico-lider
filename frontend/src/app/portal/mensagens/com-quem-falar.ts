import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { falhaDe } from '../comunidade/falhas-da-comunidade';
import { Icone } from '../icone';
import { MensagensDoPortal } from './mensagens-do-portal';
import { PessoasParaFalar } from './pessoas-para-falar';
import type { ParaQuem } from './tipos-das-mensagens';

/** Esperar a pessoa parar de digitar antes de buscar (ms). */
const ESPERA_DA_BUSCA = 300;

/**
 * Com quem falar: os assuntos que os líderes topam ajudar, quem ajuda no assunto escolhido (com o motivo de ser uma boa
 * pessoa para isso) e quem já conversou com você no mural. É o convite de quem ainda não tem conversas e a tela Nova
 * mensagem (com a busca por nome ou tema).
 */
@Component({
  selector: 'app-com-quem-falar',
  imports: [RouterLink, Icone, PessoasParaFalar],
  templateUrl: './com-quem-falar.html',
  styleUrls: [
    './mensagens-base.css',
    './com-quem-falar.css',
    '../comunidade/estados-da-comunidade.css',
  ],
})
export class ComQuemFalar {
  /** Com o campo de busca (Nova mensagem). Sem ele, é o convite do primeiro acesso. */
  readonly comBusca = input(false);

  protected readonly mensagens = inject(MensagensDoPortal);

  protected readonly dados = signal<ParaQuem | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly tema = signal<string | null>(null);
  protected readonly termo = signal('');
  /** O termo da última resposta (as achadas são dele). */
  protected readonly buscado = signal('');
  protected readonly lendo = signal(false);
  private espera: ReturnType<typeof setTimeout> | undefined;
  private vez = 0;
  /** Os assuntos já chegaram uma vez (uma busca rápida pode ter passado na frente deles). */
  private comAssuntos = false;

  protected readonly temConversas = computed(() => this.mensagens.conversas().length > 0);
  /** Não dá para começar conversa nenhuma agora (a equipe pausou, ou o limite do dia): só a frase aparece. */
  protected readonly parada = computed(() => {
    const d = this.dados();
    return d?.impedimento && d.impedimento !== 'so-conhecidos' ? d.frase : null;
  });
  /** Dá para começar só com quem já se falou no mural. */
  protected readonly soConhecidos = computed(() => {
    const d = this.dados();
    return d?.impedimento === 'so-conhecidos' ? d.frase : null;
  });
  protected readonly buscando = computed(() => this.termo().trim().length >= 2);
  /** Para o leitor de tela: "3 pessoas encontradas". */
  protected readonly quantas = computed(() => {
    if (!this.buscado()) return 'Buscando';
    const n = this.dados()?.achadas.length ?? 0;
    if (!n) return 'Nenhuma pessoa encontrada';
    return n === 1 ? '1 pessoa encontrada' : `${numero(n)} pessoas encontradas`;
  });
  /** No convite, poucos cartões por assunto: é um começo, não uma lista. */
  protected readonly doTema = computed(() => {
    const todos = this.dados()?.doTema ?? [];
    return this.comBusca() ? todos : todos.slice(0, 6);
  });

  constructor() {
    void this.ler(null, '');
  }

  protected escolher(tema: string): void {
    if (this.tema() === tema) return;
    this.tema.set(tema);
    void this.ler(tema, '');
  }

  protected digitou(texto: string): void {
    this.termo.set(texto);
    clearTimeout(this.espera);
    if (texto.trim().length < 2) {
      // Voltou aos assuntos: a busca que ainda vinha, ou que falhou, não vale mais.
      this.vez++;
      this.lendo.set(false);
      this.erro.set(null);
      this.buscado.set('');
      // Sem os assuntos ainda, ou com as pessoas de outro (a busca passou na frente da leitura deste): lê de novo.
      if (!this.comAssuntos || this.dados()?.tema !== this.tema()) void this.ler(this.tema(), '');
      return;
    }
    this.espera = setTimeout(() => void this.ler(null, texto), ESPERA_DA_BUSCA);
  }

  protected limparBusca(campo: HTMLInputElement): void {
    this.digitou('');
    campo.focus();
  }

  protected tentarDeNovo(): void {
    if (this.buscando()) void this.ler(null, this.termo());
    else void this.ler(this.tema(), '');
  }

  private async ler(tema: string | null, busca: string): Promise<void> {
    const vez = ++this.vez;
    this.lendo.set(true);
    this.erro.set(null);
    try {
      const r = await this.mensagens.paraQuem(tema, busca);
      if (vez !== this.vez) return;
      this.buscado.set(busca.trim());
      if (busca) this.dados.update((d) => ({ ...(d ?? r), achadas: r.achadas }));
      else {
        this.comAssuntos = true;
        this.dados.set(r);
        this.tema.set(r.tema);
      }
    } catch (e) {
      if (vez === this.vez)
        this.erro.set(
          falhaDe(e, 'Não deu para buscar os líderes agora. Confira a internet e tente de novo.'),
        );
    } finally {
      if (vez === this.vez) this.lendo.set(false);
    }
  }
}
