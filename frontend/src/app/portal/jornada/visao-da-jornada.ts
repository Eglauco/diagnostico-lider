import { computed, inject, Service } from '@angular/core';

import { disponivel, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Horario, PortalEstado } from '../portal-estado';
import {
  avaliacoesDaJornada,
  constancia,
  dataDe,
  diasDaJornada,
  diasSemEstudar,
  fraseDoRitmo,
  horariosDaJornada,
  proximosPassos,
  semanaAtual,
  semanasDaJornada,
} from './contas-da-jornada';
import { DadosDaJornada } from './dados-da-jornada';

const existe = <T>(x: T | null): x is T => x !== null;

/** Voltou depois de tanto tempo sem estudar: a jornada recebe a pessoa de volta. */
const DIAS_PARA_DE_VOLTA = 14;

/**
 * A Minha jornada já calculada, para a página principal e as de detalhe dividirem as mesmas contas: os
 * dias e as semanas, a meta, os horários, as notas, as indicações e o próximo passo. Junta o que veio
 * do servidor (DadosDaJornada) com o que está na conta da pessoa (PortalEstado) e o catálogo.
 */
@Service()
export class VisaoDaJornada {
  private readonly fonte = inject(DadosDaJornada);
  private readonly estado = inject(PortalEstado);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly conta = inject(ContaPortal);

  readonly jornada = this.fonte.dados;
  readonly erro = this.fonte.erro;
  readonly hoje = computed(() => this.jornada()?.hoje ?? dataDe(Date.now()));
  readonly empresas = computed(() => this.jornada()?.empresas ?? []);

  readonly dias = computed(() => {
    const j = this.jornada();
    return j ? diasDaJornada(j) : [];
  });
  readonly semanas = computed(() => {
    const p = this.estado.jornada();
    return semanasDaJornada(this.dias(), this.hoje(), p.metas, p.pausas);
  });
  readonly constancia = computed(() => constancia(this.semanas()));
  readonly semana = computed(() => {
    const p = this.estado.jornada();
    return semanaAtual(this.dias(), this.hoje(), p.metas, p.pausas);
  });
  readonly horarios = computed(() => {
    const j = this.jornada();
    return j ? horariosDaJornada(j, this.dias()) : null;
  });
  readonly frase = computed(() => {
    const h = this.horarios();
    return h ? fraseDoRitmo(h) : null;
  });
  readonly minutosTotais = computed(() => this.dias().reduce((t, d) => t + d.minutos, 0));
  /** As últimas 12 semanas (84 dias, contando hoje). */
  readonly minutosEm12Semanas = computed(() =>
    this.dias()
      .slice(0, 84)
      .reduce((t, d) => t + d.minutos, 0),
  );
  readonly diasSemEstudar = computed(() => diasSemEstudar(this.dias()));
  readonly deVolta = computed(() => (this.diasSemEstudar() ?? 0) >= DIAS_PARA_DE_VOLTA);

  readonly avaliacoes = computed(() =>
    avaliacoesDaJornada(
      this.jornada()?.notas ?? [],
      (id) => this.catalogo.titulo(id),
      this.estado.progresso(),
    ),
  );

  /** O que o gestor indicou (do servidor, com a data; antes de ler, o que veio com a conta). Só os publicados. */
  readonly indicacoes = computed(() => {
    const j = this.jornada();
    const lista = j
      ? j.indicacoes
      : (this.conta.pessoa()?.indicados ?? []).map((conteudo) => ({ conteudo, em: '' }));
    return lista
      .map((i) => {
        const titulo = this.catalogo.titulo(i.conteudo);
        return titulo && disponivel(titulo) ? { titulo, em: i.em } : null;
      })
      .filter(existe);
  });
  readonly indicados = computed<Titulo[]>(() => this.indicacoes().map((i) => i.titulo));

  /** Os conteúdos dos temas ligados à dimensão em que a pessoa foi mais baixo no diagnóstico. */
  readonly daDimensao = computed(() => {
    const codigo = this.conta.pessoa()?.dimensaoFracaCodigo;
    if (!codigo) return [];
    const temas = this.catalogo.temasDaDimensao(codigo);
    return this.catalogo.disponiveis().filter((t) => t.temas.some((tema) => temas.includes(tema)));
  });

  readonly passos = computed(() =>
    proximosPassos({
      continuar: this.estado.continuar(),
      progresso: this.estado.progresso(),
      avaliacoes: this.avaliacoes(),
      indicacoes: this.jornada() ? this.indicacoes() : [],
      daDimensao: this.daDimensao(),
      dimensao: this.conta.pessoa()?.dimensaoFraca ?? null,
      disponiveis: this.catalogo.disponiveis(),
    }),
  );

  /**
   * O horário sugerido para a agenda: o dia e a hora em que a pessoa mais estuda. Só com estudo
   * bastante para dizer (a mesma regra da frase do ritmo): uma aula de 2 minutos à 1h da manhã
   * não é um ritmo, e a sugestão saía "quintas, às 1h".
   */
  readonly sugestaoDeHorario = computed<Horario | null>(() => {
    const h = this.horarios();
    if (!h?.pico || !fraseDoRitmo(h)) return null;
    const hora = h.horaDoPico ?? 8;
    return { dias: [h.pico.dia], hora: `${String(hora).padStart(2, '0')}:00`, minutos: 30 };
  });

  atualizar(): void {
    this.fonte.atualizar();
  }
}
