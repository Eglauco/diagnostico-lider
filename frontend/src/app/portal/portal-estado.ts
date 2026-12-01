import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Service, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { aulasDe, titulo, Titulo } from './catalogo';
import { ContaPortal } from './conta/conta-portal';

export type Avaliacao = 'nao' | 'gostei' | 'amei';

/** Onde a pessoa parou num título: a aula (nas trilhas) e o tempo dentro dela. */
export interface Progresso {
  aula: string | null;
  segundos: number;
  duracao: number;
  quando: number;
  concluido?: boolean;
}

interface Guardado {
  lista: string[];
  avaliacoes: Record<string, Avaliacao>;
  progresso: Record<string, Progresso>;
  lembretes: string[];
}

const VAZIO: Guardado = { lista: [], avaliacoes: {}, progresso: {}, lembretes: [] };

/** Espera um pouco depois da última mudança para mandar tudo de uma vez (vários cliques, um envio). */
const ESPERA_PARA_SALVAR = 700;

const existe = (t: Titulo | null): t is Titulo => t !== null;

/**
 * O que a pessoa faz no portal (Minha lista, avaliações, onde parou, lembretes), guardado na conta:
 * acompanha a pessoa no celular e no computador. Lê do servidor quando alguém entra e salva logo
 * depois de cada mudança; quem sai leva tudo junto (o aparelho volta a ficar vazio).
 */
@Service()
export class PortalEstado {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly dados = signal<Guardado>(VAZIO);
  private doEmail: string | null = null;
  private espera: ReturnType<typeof setTimeout> | undefined;

  readonly lista = computed(() => this.dados().lista);
  readonly avaliacoes = computed(() => this.dados().avaliacoes);
  readonly progresso = computed(() => this.dados().progresso);

  /** Começados e não terminados, do mais recente para o mais antigo. */
  readonly continuar = computed(() =>
    Object.entries(this.progresso())
      .filter(([, p]) => !p.concluido)
      .sort((a, b) => b[1].quando - a[1].quando)
      .map(([id]) => titulo(id))
      .filter(existe),
  );
  readonly minhaLista = computed(() => this.lista().map(titulo).filter(existe));
  readonly gostei = computed(() =>
    Object.entries(this.avaliacoes())
      .filter(([, a]) => a !== 'nao')
      .map(([id]) => titulo(id))
      .filter(existe),
  );
  readonly concluidos = computed(() =>
    Object.entries(this.progresso())
      .filter(([, p]) => p.concluido)
      .map(([id]) => titulo(id))
      .filter(existe),
  );

  constructor() {
    // Entrou alguém: lê o que é dele. Saiu: o aparelho volta a ficar vazio.
    effect(() => {
      const email = this.conta.pessoa()?.email ?? null;
      untracked(() => {
        if (email === this.doEmail) return;
        clearTimeout(this.espera);
        this.doEmail = email;
        this.dados.set(VAZIO);
        if (email) void this.lerDoServidor(email);
      });
    });
  }

  naLista(id: string): boolean {
    return this.lista().includes(id);
  }

  alternarLista(id: string): void {
    this.mudar((d) => ({ ...d, lista: d.lista.includes(id) ? d.lista.filter((x) => x !== id) : [id, ...d.lista] }));
  }

  avaliacao(id: string): Avaliacao | null {
    return this.avaliacoes()[id] ?? null;
  }

  /** Escolher a mesma avaliação de novo tira a avaliação. */
  avaliar(id: string, valor: Avaliacao): void {
    this.mudar((d) => {
      const avaliacoes = { ...d.avaliacoes };
      if (avaliacoes[id] === valor) delete avaliacoes[id];
      else avaliacoes[id] = valor;
      return { ...d, avaliacoes };
    });
  }

  progressoDe(id: string): Progresso | null {
    return this.progresso()[id] ?? null;
  }

  /**
   * Guarda onde a pessoa parou. Ao terminar uma aula, o ponto de retomada passa para a próxima; ao
   * terminar a última (ou uma palestra), o título vai para "Assistir novamente".
   */
  salvarProgresso(id: string, aula: string | null, segundos: number, duracao: number): void {
    const t = titulo(id);
    if (!t || !Number.isFinite(duracao) || duracao <= 0) return;
    const acabou = segundos >= duracao - 1;
    let registro: Progresso = { aula, segundos, duracao, quando: Date.now() };
    if (acabou) {
      const aulas = aulasDe(t);
      const indice = aulas.findIndex((a) => a.id === aula);
      const proxima = indice >= 0 ? aulas[indice + 1] : undefined;
      registro = proxima
        ? { aula: proxima.id, segundos: 0, duracao: 0, quando: Date.now() }
        : { ...registro, segundos: duracao, concluido: true };
    }
    this.mudar((d) => ({ ...d, progresso: { ...d.progresso, [id]: registro } }));
  }

  /** De 0 a 1, a parte vista da aula atual (ou da palestra). */
  fracao(id: string): number | null {
    const p = this.progressoDe(id);
    if (!p || p.concluido) return null;
    return p.duracao > 0 ? Math.min(1, p.segundos / p.duracao) : 0.02;
  }

  temLembrete(id: string): boolean {
    return this.dados().lembretes.includes(id);
  }

  alternarLembrete(id: string): void {
    this.mudar((d) => ({
      ...d,
      lembretes: d.lembretes.includes(id) ? d.lembretes.filter((x) => x !== id) : [...d.lembretes, id],
    }));
  }

  private async lerDoServidor(email: string): Promise<void> {
    try {
      const resposta = await firstValueFrom(this.http.get<{ dados: string | null }>('/api/portal/estado'));
      // Se a pessoa trocou (ou saiu) enquanto lia, não mistura.
      if (this.doEmail !== email || !resposta.dados) return;
      const lido = JSON.parse(resposta.dados) as Partial<Guardado>;
      this.dados.set({ ...VAZIO, ...lido });
    } catch {
      /* sem o que já estava guardado: começa vazio e o próximo clique salva */
    }
  }

  private mudar(mudanca: (d: Guardado) => Guardado): void {
    this.dados.set(mudanca(this.dados()));
    if (!this.doEmail) return;
    clearTimeout(this.espera);
    this.espera = setTimeout(() => void this.salvar(), ESPERA_PARA_SALVAR);
  }

  private async salvar(): Promise<void> {
    try {
      await firstValueFrom(this.http.put('/api/portal/estado', { dados: JSON.stringify(this.dados()) }));
    } catch {
      /* a próxima mudança tenta de novo */
    }
  }
}
