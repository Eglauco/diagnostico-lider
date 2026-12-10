import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Service, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { aulasDe, Titulo } from './catalogo';
import { CatalogoDoPortal } from './catalogo-do-portal';
import { ContaPortal } from './conta/conta-portal';

export type Avaliacao = 'nao' | 'gostei' | 'amei';

/** Onde a pessoa parou num título: a aula e o tempo dentro dela. */
export interface Progresso {
  aula: string | null;
  segundos: number;
  duracao: number;
  /** A última vez que assistiu (rever também conta). */
  quando: number;
  /** Terminou o título uma vez: continua concluído mesmo se a pessoa rever. */
  concluido?: boolean;
  /** Quando terminou pela primeira vez. Os registros de antes não têm: neles vale o quando. */
  concluidoEm?: number;
}

/**
 * Concluído e parado antes do fim: a pessoa está revendo. O ponto da revisão anda à parte (retoma
 * de onde parou), e o título continua concluído, com a data da primeira vez.
 */
export function revendo(p: Progresso): boolean {
  return !!p.concluido && !(p.duracao > 0 && p.segundos >= p.duracao - 1);
}

const NOTA = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** A nota de 0 a 10, com uma casa e vírgula ("7,5"), como a empresa vê no painel. */
export function notaDe(acertos: number, total: number): string {
  return NOTA.format(total > 0 ? Math.round((acertos * 100) / total) / 10 : 0);
}

/** A nota (com uma casa) chegou a 7,0: a avaliação do módulo está aprovada. */
export function passouCom(acertos: number, total: number): boolean {
  return total > 0 && Math.round((acertos * 100) / total) / 10 >= 7;
}

/** O resultado da avaliação de um módulo (a última vez que a pessoa fez), com a nota que o servidor deu. */
export interface Prova {
  acertos: number;
  total: number;
  quando: number;
}

/** A meta da semana em minutos, a partir da segunda-feira de `desde` (AAAA-MM-DD): cada troca vale da semana dela em diante. */
export interface MetaDaSemana {
  desde: string;
  minutos: number;
}

/** Uma pausa declarada (férias, licença): de um dia a outro, AAAA-MM-DD. As semanas em pausa não contam. */
export interface Pausa {
  de: string;
  ate: string;
}

/** O horário de estudo que a pessoa combinou com ela mesma: os dias (0: segunda … 6: domingo), a hora ("07:30") e quanto tempo. */
export interface Horario {
  dias: number[];
  hora: string;
  minutos: number;
}

/** A Minha jornada: a meta da semana (com a data de cada troca), as pausas, a contagem e o horário. Só a pessoa vê. */
export interface PreferenciasDaJornada {
  metas: MetaDaSemana[];
  pausas: Pausa[];
  /** Esconde as "semanas no ritmo" (a meta continua). */
  contagemOculta: boolean;
  horario: Horario | null;
}

/** Sem meta escolhida, vale esta: 30 minutos por semana. */
export const META_PADRAO = 30;

const JORNADA_VAZIA: PreferenciasDaJornada = { metas: [], pausas: [], contagemOculta: false, horario: null };

interface Guardado {
  lista: string[];
  avaliacoes: Record<string, Avaliacao>;
  progresso: Record<string, Progresso>;
  lembretes: string[];
  /** As avaliações dos módulos: "titulo:numero do módulo" → resultado. */
  provas: Record<string, Prova>;
  /** Os desafios práticos feitos: título → quando. */
  desafios: Record<string, number>;
  /** Os avisos que a pessoa já fechou ("uso": o de que a empresa acompanha o uso do portal). */
  avisos: string[];
  jornada: PreferenciasDaJornada;
}

const VAZIO: Guardado = {
  lista: [],
  avaliacoes: {},
  progresso: {},
  lembretes: [],
  provas: {},
  desafios: {},
  avisos: [],
  jornada: JORNADA_VAZIA,
};

const chaveDaProva = (tituloId: string, modulo: number) => `${tituloId}:${modulo}`;

/** Espera um pouco depois da última mudança para mandar tudo de uma vez (vários cliques, um envio). */
const ESPERA_PARA_SALVAR = 700;

const existe = (t: Titulo | null): t is Titulo => t !== null;

/**
 * O que a pessoa faz no portal (Minha lista, avaliações, onde parou, lembretes, as provas dos
 * módulos e os desafios práticos), guardado na conta:
 * acompanha a pessoa no celular e no computador. Lê do servidor quando alguém entra e salva logo
 * depois de cada mudança; quem sai leva tudo junto (o aparelho volta a ficar vazio).
 */
@Service()
export class PortalEstado {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly dados = signal<Guardado>(VAZIO);
  private doEmail: string | null = null;
  private espera: ReturnType<typeof setTimeout> | undefined;
  /** Os envios vão em fila: um nunca chega antes do anterior. */
  private enviando: Promise<void> = Promise.resolve();

  /** Já leu o que está guardado na conta (os avisos esperam por isso, para não piscar). */
  readonly carregado = signal(false);
  readonly lista = computed(() => this.dados().lista);
  readonly avaliacoes = computed(() => this.dados().avaliacoes);
  readonly progresso = computed(() => this.dados().progresso);

  /** Começados e não terminados (ou concluídos que a pessoa está revendo), do mais recente para o mais antigo. */
  readonly continuar = computed(() =>
    Object.entries(this.progresso())
      .filter(([, p]) => !p.concluido || revendo(p))
      .sort((a, b) => b[1].quando - a[1].quando)
      .map(([id]) => this.catalogo.titulo(id))
      .filter(existe),
  );
  readonly minhaLista = computed(() => this.lista().map((id) => this.catalogo.titulo(id)).filter(existe));
  readonly gostei = computed(() =>
    Object.entries(this.avaliacoes())
      .filter(([, a]) => a !== 'nao')
      .map(([id]) => this.catalogo.titulo(id))
      .filter(existe),
  );
  readonly concluidos = computed(() =>
    Object.entries(this.progresso())
      .filter(([, p]) => p.concluido)
      .map(([id]) => this.catalogo.titulo(id))
      .filter(existe),
  );

  constructor() {
    // Entrou alguém: lê o que é dele. Saiu: o aparelho volta a ficar vazio.
    effect(() => {
      const email = this.conta.pessoa()?.email ?? null;
      untracked(() => {
        if (email === this.doEmail) return;
        clearTimeout(this.espera);
        this.espera = undefined;
        this.doEmail = email;
        this.dados.set(VAZIO);
        this.carregado.set(false);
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
   * terminar a última (no conteúdo de um vídeo só, a única), o título vai para os Concluídos.
   * Rever um concluído guarda o ponto da revisão sem tirar a conclusão nem mudar a data dela.
   */
  salvarProgresso(id: string, aula: string | null, segundos: number, duracao: number): void {
    const t = this.catalogo.titulo(id);
    if (!t || !Number.isFinite(duracao) || duracao <= 0) return;
    const agora = Date.now();
    const antes = this.progressoDe(id);
    // Os concluídos de antes não guardavam a data: era o quando, que só mudava até concluir.
    const concluidoEm = antes?.concluido ? (antes.concluidoEm ?? antes.quando) : undefined;
    let registro: Progresso = { aula, segundos, duracao, quando: agora };
    if (segundos >= duracao - 1) {
      const aulas = aulasDe(t);
      const indice = aulas.findIndex((a) => a.id === aula);
      const proxima = indice >= 0 ? aulas[indice + 1] : undefined;
      registro = proxima ? { aula: proxima.id, segundos: 0, duracao: 0, quando: agora } : { ...registro, segundos: duracao, concluido: true };
    }
    if (registro.concluido || concluidoEm !== undefined) registro = { ...registro, concluido: true, concluidoEm: concluidoEm ?? agora };
    this.mudar((d) => ({ ...d, progresso: { ...d.progresso, [id]: registro } }));
  }

  /** De 0 a 1, a parte vista da aula atual (na revisão, a da aula que está revendo). */
  fracao(id: string): number | null {
    const p = this.progressoDe(id);
    if (!p || (p.concluido && !revendo(p))) return null;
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

  provaDe(tituloId: string, modulo: number): Prova | null {
    return this.dados().provas[chaveDaProva(tituloId, modulo)] ?? null;
  }

  /** A nota da última vez que a pessoa fez a avaliação do módulo ("7,5"; nula: ainda não fez). */
  notaDaProva(tituloId: string, modulo: number): string | null {
    const p = this.provaDe(tituloId, modulo);
    return p ? notaDe(p.acertos, p.total) : null;
  }

  salvarProva(tituloId: string, modulo: number, acertos: number, total: number): void {
    const prova: Prova = { acertos, total, quando: Date.now() };
    this.mudar((d) => ({ ...d, provas: { ...d.provas, [chaveDaProva(tituloId, modulo)]: prova } }));
  }

  /** Quando a pessoa marcou o desafio prático do título como feito (nulo: ainda não). */
  desafioFeito(tituloId: string): number | null {
    return this.dados().desafios[tituloId] ?? null;
  }

  alternarDesafio(tituloId: string): void {
    this.mudar((d) => {
      const desafios = { ...d.desafios };
      if (desafios[tituloId]) delete desafios[tituloId];
      else desafios[tituloId] = Date.now();
      return { ...d, desafios };
    });
  }

  /** A meta, as pausas, a contagem e o horário da Minha jornada. */
  readonly jornada = computed(() => ({ ...JORNADA_VAZIA, ...this.dados().jornada }));

  /** Troca a meta a partir da semana desta segunda-feira (AAAA-MM-DD): as semanas de antes ficam com a meta delas. */
  definirMeta(minutos: number, segunda: string): void {
    this.mudarJornada((j) => ({ ...j, metas: [...j.metas.filter((m) => m.desde < segunda), { desde: segunda, minutos }] }));
  }

  /** Pausa a meta de um dia a outro (AAAA-MM-DD). Guarda as últimas 24 pausas. */
  pausar(de: string, ate: string): void {
    this.mudarJornada((j) => ({ ...j, pausas: [...j.pausas.filter((p) => p.ate < de), { de, ate }].slice(-24) }));
  }

  /** Volta antes do fim da pausa: a de hoje acaba ontem (ou some, se começou hoje). */
  voltarDaPausa(hoje: string, ontem: string): void {
    this.mudarJornada((j) => ({
      ...j,
      pausas: j.pausas
        .map((p) => (p.de <= hoje && hoje <= p.ate ? (p.de >= hoje ? null : { ...p, ate: ontem }) : p))
        .filter((p): p is Pausa => p !== null),
    }));
  }

  mostrarContagem(mostrar: boolean): void {
    this.mudarJornada((j) => ({ ...j, contagemOculta: !mostrar }));
  }

  guardarHorario(horario: Horario | null): void {
    this.mudarJornada((j) => ({ ...j, horario }));
  }

  private mudarJornada(mudanca: (j: PreferenciasDaJornada) => PreferenciasDaJornada): void {
    this.mudar((d) => ({ ...d, jornada: mudanca({ ...JORNADA_VAZIA, ...d.jornada }) }));
  }

  avisoVisto(chave: string): boolean {
    return this.dados().avisos.includes(chave);
  }

  fecharAviso(chave: string): void {
    if (!this.avisoVisto(chave)) this.mudar((d) => ({ ...d, avisos: [...d.avisos, chave] }));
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
    } finally {
      if (this.doEmail === email) this.carregado.set(true);
    }
  }

  /**
   * Manda já o que esperava para ser salvo e espera os envios terminarem. Para antes de perguntar ao
   * servidor algo que depende do que a pessoa acabou de fazer (o certificado de quem acabou de concluir).
   */
  async salvarAgora(): Promise<void> {
    if (this.espera !== undefined) {
      clearTimeout(this.espera);
      this.espera = undefined;
      this.salvar();
    }
    await this.enviando;
  }

  private mudar(mudanca: (d: Guardado) => Guardado): void {
    this.dados.set(mudanca(this.dados()));
    if (!this.doEmail) return;
    clearTimeout(this.espera);
    this.espera = setTimeout(() => {
      this.espera = undefined;
      this.salvar();
    }, ESPERA_PARA_SALVAR);
  }

  /** Põe um envio na fila. Ele leva o que estiver guardado na hora de sair (o mais novo). */
  private salvar(): void {
    const email = this.doEmail;
    this.enviando = this.enviando.then(async () => {
      if (!email || this.doEmail !== email) return;
      try {
        await firstValueFrom(this.http.put('/api/portal/estado', { dados: JSON.stringify(this.dados()) }));
      } catch {
        /* a próxima mudança tenta de novo */
      }
    });
  }
}
