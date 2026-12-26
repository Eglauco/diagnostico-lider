import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { numero } from '../../compartilhado/formatos';
import { ContaPortal } from '../conta/conta-portal';
import { AvisoDeDemonstracao } from '../conta/demonstracao';
import { Icone } from '../icone';
import { AvatarDoRanking } from './avatar-do-ranking';
import { ComoFuncionaDialogo } from './como-funciona-dialogo';
import { CurvaDoMes } from './curva-do-mes';
import {
  Colocado,
  COR_ANONIMA,
  corDe,
  extrato,
  ICONE,
  iniciais,
  Lider,
  LinhaDoExtrato,
  Oportunidade,
  mesSeguinte,
  nomeCurto,
  nomeDoDia,
  Placar,
  REGRA,
  RankingDoMes,
  REGRAS,
  TipoDePonto,
  valeDe,
} from './dados-do-ranking';

/** Quantos dias o "Dia a dia" mostra antes do "Ver os outros dias". */
/** O que fazer para ganhar uma oportunidade, como verbo: "Emita o certificado de…", "Termine…". */
function acaoDe(o: Oportunidade): string {
  switch (o.tipo) {
    case 'certificado':
      return `Emita o c${o.titulo.slice(1)}`;
    case 'avaliacao':
      return `Faça a a${o.titulo.slice(1)}`;
    case 'conteudo':
      return o.titulo.startsWith('Terminar ')
        ? `Termine ${o.titulo.slice(9)}`
        : 'Conclua um conteúdo inteiro';
    default:
      return 'Conclua uma aula';
  }
}

const DIAS_VISIVEIS = 4;

/**
 * O Ranking do Portal do Líder: a sua posição e a sua curva do mês, o Top 10 de todos os líderes (num ranking só,
 * sem empresa ao lado do nome), o do mês ou o do ano, cada nome levando ao perfil na comunidade, como você chegou aos
 * seus pontos, o que ainda dá para ganhar e quem vê o quê. Os créditos ficam só na Loja (desde 20/12/2026), para não
 * misturar a competição com a moeda.
 */
@Component({
  selector: 'app-ranking-pagina',
  imports: [
    RouterLink,
    Icone,
    AvatarDoRanking,
    AvisoDeDemonstracao,
    CurvaDoMes,
    ComoFuncionaDialogo,
  ],
  templateUrl: './ranking-pagina.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    '../jornada/pagina-de-detalhe.css',
    './ranking-pagina.css',
    './ranking-pontos.css',
  ],
})
export class RankingPagina {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);

  protected readonly fmt = numero;
  protected readonly regra = REGRA;
  protected readonly icone = ICONE;

  protected readonly dados = signal<RankingDoMes | null>(null);
  /** O que deu errado ao carregar: 'conexao' ou 'sem-ranking' (a conta não é de líder). */
  protected readonly erro = signal<'conexao' | 'sem-ranking' | null>(null);
  /** A escolha do nome enquanto o servidor guarda (nula: vale a do servidor). */
  private readonly nomeEscolhido = signal<boolean | null>(null);
  protected readonly salvandoNome = signal(false);
  protected readonly erroDoNome = signal<string | null>(null);

  /** Da equipe do painel: não entra no ranking, só vê. */
  protected readonly equipe = computed(() => this.conta.equipe());

  protected readonly ver = signal<'tipo' | 'dia'>('tipo');
  /** O Top 10 aberto: o do mês (o primeiro) ou o do ano. */
  protected readonly periodo = signal<'mes' | 'ano'>('mes');
  protected readonly mesInteiro = signal(false);

  constructor() {
    void this.carregar();
  }

  async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      this.dados.set(await firstValueFrom(this.http.get<RankingDoMes>('/api/portal/ranking')));
    } catch (e) {
      this.erro.set(e instanceof HttpErrorResponse && e.status === 403 ? 'sem-ranking' : 'conexao');
    }
  }

  /** Mostrar o seu nome no ranking (vem ligado). Desligado: só as iniciais. */
  protected readonly comNome = computed(
    () => this.nomeEscolhido() ?? this.dados()?.mostrarNome ?? true,
  );

  /** O que a chave do nome muda, com o seu nome e as suas iniciais. */
  protected readonly textoDoNome = computed(() => {
    const nome = this.conta.pessoa()?.nome ?? '';
    return `Ligado, aparece "${nomeCurto(nome)}", com o link para o seu perfil na comunidade. Desligado, você continua no ranking, mas só com as iniciais: "${iniciais(nome)}".`;
  });

  /** Você, para o avatar: o seu nome e a sua foto. */
  protected readonly eu = computed<Lider>(() => {
    const pessoa = this.conta.pessoa();
    const nome = pessoa?.nome ?? '';
    const d = this.dados();
    return {
      posicao: d?.voce?.posicao ?? 0,
      nome: nomeCurto(nome),
      pontos: d?.voce?.pontos ?? 0,
      voce: true,
      inicial: (nome.trim()[0] ?? 'V').toUpperCase(),
      foto: pessoa?.foto ?? null,
      cor: '#2f6e62',
      perfil: null,
    };
  });

  /** O ranking do Top 10 aberto: o do mês ou o do ano. */
  protected readonly placar = computed<Placar | null>(() => {
    const d = this.dados();
    if (!d) return null;
    if (this.periodo() === 'ano') return d.anual;
    return {
      ano: d.ano,
      participantes: d.participantes ?? 0,
      top: d.top,
      voce: d.voce,
      corte: d.corte,
      proximo: d.proximo,
    };
  });
  /** "dezembro" ou "2026": o período do Top 10 aberto. */
  protected readonly nomeDoPeriodo = computed(() => {
    const d = this.dados();
    if (!d) return '';
    return this.periodo() === 'ano' ? String(d.anual.ano) : d.mes;
  });
  /** "Dezembro", para o botão do mês. */
  protected readonly mesDoBotao = computed(() => {
    const mes = this.dados()?.mes ?? '';
    return mes.charAt(0).toLocaleUpperCase('pt-BR') + mes.slice(1);
  });

  /** O Top 10 como os outros veem (você com o nome ou só as iniciais, como escolheu). */
  protected readonly top = computed<Lider[]>(() =>
    (this.placar()?.top ?? []).map((c) => this.lider(c)),
  );
  protected readonly podio = computed(() => this.top().slice(0, 3));
  protected readonly resto = computed(() => this.top().slice(3));

  /** Você no Top 10 (o cartão de cima fica dourado). */
  protected readonly noTop = computed(() => {
    const p = this.dados()?.voce?.posicao;
    return p != null && p <= 10;
  });
  /** Você fora do Top 10 aberto (o do mês ou o do ano): a linha embaixo da lista. */
  protected readonly foraDoTop = computed(() => {
    const v = this.placar()?.voce;
    return v && v.posicao !== null && v.posicao > 10
      ? { posicao: v.posicao, pontos: v.pontos }
      : null;
  });

  protected readonly total = computed(() =>
    (this.dados()?.lancamentos ?? []).reduce((s, l) => s + l.pontos, 0),
  );
  protected readonly diasQueFaltam = computed(() => {
    const d = this.dados();
    return d ? d.diasNoMes - d.hoje : 0;
  });
  protected readonly proximoMes = computed(() => {
    const d = this.dados();
    return d ? mesSeguinte(d) : '';
  });

  /** "48 líderes pontuaram neste mês. O ranking fecha em 19 dias e, em janeiro, todos começam do zero." */
  protected readonly cabecaTexto = computed(() => {
    const d = this.dados();
    if (!d) return '';
    const quantos = d.participantes ?? 0;
    const quem =
      quantos === 0
        ? 'Ninguém pontuou ainda neste mês.'
        : quantos === 1
          ? '1 líder pontuou neste mês.'
          : `${numero(quantos)} líderes pontuaram neste mês.`;
    const faltam = this.diasQueFaltam();
    const fecha =
      faltam === 0
        ? 'O ranking fecha hoje, às 23h59'
        : faltam === 1
          ? 'O ranking fecha amanhã'
          : `O ranking fecha em ${faltam} dias`;
    return `${quem} ${fecha} e, em ${this.proximoMes()}, todos começam do zero.`;
  });

  /** O próximo passo e quanto ele vale: o primeiro "ainda dá para ganhar" (sem nenhum, uma aula). */
  private readonly passo = computed(() => {
    const d = this.dados();
    if (!d) return { acao: '', vale: 0 };
    const o = d.oportunidades[0];
    if (o) return { acao: acaoDe(o), vale: o.pontos };
    return { acao: 'Conclua uma aula', vale: d.regras.aula };
  });

  /** O título e o texto do cartão de cima: sempre o próximo passo, em tom neutro. */
  protected readonly mensagem = computed(() => {
    const d = this.dados();
    if (!d) return { titulo: '', texto: '' };
    const v = d.voce;
    const passo = this.passo();
    const meta = `${passo.acao}: vale ${numero(passo.vale)} pontos`;
    if (this.conta.mentor() && !this.conta.equipe()) {
      return {
        titulo: 'Você está vendo o ranking de todos os líderes',
        texto: 'Os mentores não entram no ranking: aqui você vê o Top 10 como os líderes veem.',
      };
    }
    if (this.conta.equipe()) {
      return {
        titulo: 'Você está vendo o ranking de todos os líderes',
        texto:
          'A equipe do painel não entra no ranking: aqui você vê o Top 10 como os líderes veem. Seus pontos contam do mesmo jeito.',
      };
    }
    if (!v) {
      return {
        titulo: `Você ainda não pontuou em ${d.mes}`,
        texto: `Sua primeira aula concluída já vale ${d.regras.aula} pontos e coloca você no ranking.`,
      };
    }
    if (v.posicao === null) {
      return {
        titulo: 'Você não entra neste ranking',
        texto:
          'A equipe do painel não aparece no ranking dos líderes. Seus pontos contam do mesmo jeito.',
      };
    }
    if (v.posicao === 1) {
      return {
        titulo: `Você lidera o ranking de ${d.mes}`,
        texto: `O ranking fecha no dia ${d.diasNoMes}. ${meta}.`,
      };
    }
    const p = d.proximo;
    if (v.posicao <= 10 || d.corte === null) {
      if (!p) return { titulo: 'Você está no Top 10', texto: `${meta}.` };
      return {
        titulo: `Mais ${numero(p.faltam)} pontos e você passa para ${p.posicao}º`,
        texto: passo.vale >= p.faltam ? `${meta}, o bastante para subir.` : `${meta}.`,
      };
    }
    const faltam = d.corte - v.pontos + d.regras.aula;
    return {
      titulo: `Faltam ${numero(faltam)} pontos para o Top 10`,
      texto:
        passo.vale >= faltam
          ? `${meta}, o bastante para entrar no Top 10.`
          : p
            ? `${meta}. Antes disso, mais ${numero(p.faltam)} pontos levam você ao ${numero(p.posicao)}º.`
            : `${meta}.`,
    };
  });

  private readonly linhas = computed(() => extrato(this.dados()?.lancamentos ?? []));

  /** Os pontos por tipo, do que mais rendeu ao que menos rendeu, com as linhas do extrato de cada um. */
  protected readonly porTipo = computed(() => {
    const d = this.dados();
    if (!d) return [];
    const tipos = REGRAS.map((regra) => {
      const itens = this.linhas()
        .filter((l) => l.tipo === regra.tipo)
        .sort((a, b) => b.dia - a.dia);
      const total = itens.reduce((s, l) => s + l.pontos, 0);
      const quantidade = itens.reduce((s, l) => s + l.quantidade, 0);
      return { regra, vale: valeDe(regra.tipo, d.regras), itens, total, quantidade };
    })
      .filter((t) => t.quantidade > 0)
      .sort((a, b) => b.total - a.total);
    const maior = Math.max(1, ...tipos.map((t) => t.total));
    return tipos.map((t) => ({ ...t, parte: (t.total / maior) * 100 }));
  });

  /** Os pontos dia a dia, do mais recente ao mais antigo. */
  protected readonly porDia = computed(() => {
    const dias = new Map<number, LinhaDoExtrato[]>();
    for (const l of this.linhas()) dias.set(l.dia, [...(dias.get(l.dia) ?? []), l]);
    return [...dias.entries()]
      .sort(([a], [b]) => b - a)
      .map(([dia, itens]) => ({ dia, itens, total: itens.reduce((s, l) => s + l.pontos, 0) }));
  });
  protected readonly diasVisiveis = computed(() =>
    this.mesInteiro() ? this.porDia() : this.porDia().slice(0, DIAS_VISIVEIS),
  );
  protected readonly diasEscondidos = computed(
    () => this.porDia().length - this.diasVisiveis().length,
  );

  /** Quem vê o quê, sem rodeio. */
  protected readonly quemVe =
    'Todos os líderes do portal veem o Top 10 do mês e do ano. A equipe do Portal do Líder vê o ranking completo, com a sua posição e os seus pontos. Nenhuma empresa vê o ranking nem os seus pontos.';

  protected dia(dia: number): string {
    const d = this.dados();
    return d ? nomeDoDia(dia, d) : '';
  }

  /** "Aulas concluídas" vira "3 aulas concluídas" no Dia a dia. */
  protected tituloDaLinha(l: LinhaDoExtrato): string {
    const rotulos: Record<TipoDePonto, string> = {
      certificado: 'Certificado',
      conteudo: 'Conteúdo concluído',
      avaliacao: 'Avaliação aprovada',
      aula: 'Aulas concluídas',
    };
    if (l.tipo !== 'aula') return rotulos[l.tipo];
    return l.quantidade === 1 ? '1 aula concluída' : `${l.quantidade} aulas concluídas`;
  }

  protected unidade(tipo: TipoDePonto, n: number): string {
    const [um, varios] = REGRA[tipo].unidade;
    return `${numero(n)} ${n === 1 ? um : varios}`;
  }

  /** Guarda a escolha do nome no ranking; se não der, volta a chave como estava. */
  protected async escolherNome(mostrar: boolean): Promise<void> {
    this.erroDoNome.set(null);
    this.nomeEscolhido.set(mostrar);
    this.salvandoNome.set(true);
    try {
      await firstValueFrom(this.http.put('/api/portal/ranking/nome', { mostrar }));
      const nome = this.conta.pessoa()?.nome ?? '';
      const trocar = (c: Colocado): Colocado =>
        c.voce ? { ...c, comNome: mostrar, nome: mostrar ? nomeCurto(nome) : iniciais(nome) } : c;
      this.dados.update(
        (d) =>
          d && {
            ...d,
            mostrarNome: mostrar,
            top: d.top.map(trocar),
            anual: { ...d.anual, top: d.anual.top.map(trocar) },
          },
      );
    } catch {
      this.erroDoNome.set('Não deu para guardar agora. Confira a conexão e tente de novo.');
    } finally {
      this.nomeEscolhido.set(null);
      this.salvandoNome.set(false);
    }
  }

  private lider(c: Colocado): Lider {
    if (c.voce) {
      const eu = this.eu();
      if (this.comNome()) return { ...eu, posicao: c.posicao, pontos: c.pontos, perfil: c.perfil };
      const so = iniciais(this.conta.pessoa()?.nome ?? '');
      return {
        ...eu,
        posicao: c.posicao,
        pontos: c.pontos,
        nome: so,
        foto: null,
        inicial: so[0],
        cor: COR_ANONIMA,
        perfil: null,
      };
    }
    if (!c.comNome) {
      return {
        posicao: c.posicao,
        nome: c.nome,
        pontos: c.pontos,
        voce: false,
        inicial: c.nome[0] ?? 'L',
        foto: null,
        cor: COR_ANONIMA,
        perfil: null,
      };
    }
    return {
      posicao: c.posicao,
      nome: c.nome,
      pontos: c.pontos,
      voce: false,
      inicial: c.nome[0].toUpperCase(),
      foto: c.foto,
      cor: corDe(c.nome),
      perfil: c.perfil,
    };
  }
}
