import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { numero } from '../../compartilhado/formatos';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { LojaDoPortal } from '../loja/loja-do-portal';
import { AvatarDoRanking } from './avatar-do-ranking';
import { ComoFuncionaDialogo } from './como-funciona-dialogo';
import { CurvaDoMes } from './curva-do-mes';
import {
  Colocado,
  COR_ANONIMA,
  corDe,
  extrato,
  ICONE,
  Lider,
  LinhaDoExtrato,
  Oportunidade,
  mesSeguinte,
  nomeCurto,
  nomeDoDia,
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
 * O Ranking do Portal do Líder: a sua posição e a sua curva do mês, o Top 10 de todos os líderes (das empresas e
 * os sem empresa, num ranking só, com a empresa ao lado de quem mostra o nome), como você chegou aos seus pontos, o
 * que ainda dá para ganhar, os créditos da Loja e quem vê o quê.
 */
@Component({
  selector: 'app-ranking-pagina',
  imports: [RouterLink, Icone, AvatarDoRanking, CurvaDoMes, ComoFuncionaDialogo],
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
  private readonly loja = inject(LojaDoPortal);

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

  protected readonly ver = signal<'tipo' | 'dia'>('tipo');
  protected readonly mesInteiro = signal(false);

  constructor() {
    void this.carregar();
    void this.loja.carregar(false);
  }

  async carregar(): Promise<void> {
    this.erro.set(null);
    try {
      this.dados.set(await firstValueFrom(this.http.get<RankingDoMes>('/api/portal/ranking')));
    } catch (e) {
      this.erro.set(e instanceof HttpErrorResponse && e.status === 403 ? 'sem-ranking' : 'conexao');
    }
  }

  /** Mostrar o seu nome (e a empresa, se não a escondeu) no Top 10. Desligado: "Líder". */
  protected readonly comNome = computed(
    () => this.nomeEscolhido() ?? this.dados()?.mostrarNome ?? false,
  );

  /** Como aparece no Top 10 quem não mostra o nome: sem nome e sem empresa. */
  protected readonly anonimo = 'Líder';

  /** A sua empresa ao lado do seu nome no Top 10 (nula: sem empresa ou escondida no Meu perfil). */
  private readonly minhaEmpresa = computed(() => {
    const d = this.dados();
    return d?.empresaVisivel ? d.empresa : null;
  });

  /** O que a chave do nome muda, com a sua empresa quando ela aparece. */
  protected readonly textoDoNome = computed(() => {
    const d = this.dados();
    const desligado =
      'Desligado, você continua pontuando e vendo a sua posição, mas no Top 10 aparece só como "Líder".';
    if (!d?.empresa)
      return `Ligado, aparecem o seu primeiro nome e a inicial do sobrenome. ${desligado}`;
    return d.empresaVisivel
      ? `Ligado, aparecem o seu primeiro nome, a inicial do sobrenome e a sua empresa (${d.empresa}). ${desligado}`
      : `Ligado, aparecem o seu primeiro nome e a inicial do sobrenome (a sua empresa está escondida no Meu perfil). ${desligado}`;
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
    };
  });

  /** O Top 10 como os outros veem (você com ou sem o nome, como escolheu). */
  protected readonly top = computed<Lider[]>(() =>
    (this.dados()?.top ?? []).map((c) => this.lider(c)),
  );
  protected readonly podio = computed(() => this.top().slice(0, 3));
  protected readonly resto = computed(() => this.top().slice(3));

  /** Você no Top 10 (o cartão de cima fica dourado). */
  protected readonly noTop = computed(() => {
    const p = this.dados()?.voce?.posicao;
    return p != null && p <= 10;
  });
  /** Você fora do Top 10: a linha embaixo da lista. */
  protected readonly foraDoTop = computed(() => {
    const v = this.dados()?.voce;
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
    if (this.conta.equipe()) {
      return {
        titulo: 'Você está vendo o ranking de todos os líderes',
        texto:
          'A equipe do painel não entra no ranking: aqui você vê o Top 10 como os líderes veem. Seus pontos e créditos contam do mesmo jeito.',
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
          'A equipe do painel e os gestores das empresas não aparecem no ranking dos líderes. Seus pontos e créditos contam do mesmo jeito.',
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
    'Os líderes de todas as empresas e os que vieram sem empresa veem o Top 10. A equipe do Portal do Líder vê o ranking completo, com a sua posição e os seus pontos. Nenhuma empresa vê o ranking nem os seus pontos.';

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

  /** Os três itens da Loja logo acima do seu saldo (ou os três mais caros, se o saldo já alcança todos). */
  protected readonly itensDaStore = computed(() => {
    const saldo = this.dados()?.creditos.saldo ?? 0;
    const itens = this.loja.escada();
    if (itens.length <= 3) return itens;
    const acima = itens.findIndex((i) => i.preco > saldo);
    const inicio = acima < 0 ? itens.length - 3 : Math.min(acima, itens.length - 3);
    return itens.slice(inicio, inicio + 3);
  });

  protected progressoDoItem(preco: number): number {
    return Math.min(100, ((this.dados()?.creditos.saldo ?? 0) / preco) * 100);
  }

  /** Guarda a escolha do nome no Top 10; se não der, volta a chave como estava. */
  protected async escolherNome(mostrar: boolean): Promise<void> {
    this.erroDoNome.set(null);
    this.nomeEscolhido.set(mostrar);
    this.salvandoNome.set(true);
    try {
      await firstValueFrom(this.http.put('/api/portal/ranking/nome', { mostrar }));
      this.dados.update(
        (d) =>
          d && {
            ...d,
            mostrarNome: mostrar,
            top: d.top.map((c) =>
              c.voce
                ? {
                    ...c,
                    nome: mostrar ? nomeCurto(this.conta.pessoa()?.nome ?? '') : null,
                    empresa: mostrar && d.empresaVisivel ? d.empresa : null,
                  }
                : c,
            ),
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
      return this.comNome()
        ? { ...eu, posicao: c.posicao, pontos: c.pontos, empresa: this.minhaEmpresa() }
        : {
            ...eu,
            posicao: c.posicao,
            pontos: c.pontos,
            nome: this.anonimo,
            foto: null,
            inicial: 'L',
            cor: COR_ANONIMA,
          };
    }
    if (!c.nome) {
      return {
        posicao: c.posicao,
        nome: this.anonimo,
        pontos: c.pontos,
        voce: false,
        inicial: 'L',
        foto: null,
        cor: COR_ANONIMA,
      };
    }
    return {
      posicao: c.posicao,
      nome: c.nome,
      empresa: c.empresa,
      pontos: c.pontos,
      voce: false,
      inicial: c.nome[0].toUpperCase(),
      foto: null,
      cor: corDe(c.nome),
    };
  }
}
