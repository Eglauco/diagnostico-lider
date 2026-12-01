import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';

import { problemaDe } from '../api/diagnostico-api';
import { Opcao, Pergunta } from '../api/modelos';
import { Curva } from '../compartilhado/curva';
import { aplicarTema } from '../compartilhado/tema-marca';
import { armazenamento, esperar, vibrar } from '../compartilhado/util';
import { BarraProgresso } from '../diagnostico/barra-progresso';
import { Calculando } from '../diagnostico/calculando';
import { EtapaPergunta } from '../diagnostico/etapa-pergunta';
import { NaoEncontrado } from '../nao-encontrado';
import { CabecalhoPalco } from './cabecalho-palco';
import { PalcoApi, PalcoPublico, ResultadoPalco } from './palco-api';
import { ResultadoPalcoTela } from './resultado-palco';

/** O que fica no celular: a resposta (para mostrar o resultado de novo e para responder de novo). */
interface Salvo {
  id: string;
}

/**
 * O Modo Palco no celular da plateia (/p/{codigo}): abertura, as perguntas (um toque escolhe e
 * avança) e, depois da última, a faixa da pessoa, com o convite para olhar o telão. Sem cadastro:
 * ninguém se identifica, e o celular guarda a resposta para não contar a pessoa duas vezes.
 */
@Component({
  selector: 'app-palco-pagina',
  imports: [BarraProgresso, CabecalhoPalco, Calculando, Curva, EtapaPergunta, NaoEncontrado, ResultadoPalcoTela],
  templateUrl: './palco-pagina.html',
})
export class PalcoPagina {
  /** Do endereço /p/{codigo}. */
  readonly codigo = input.required<string>();

  private readonly api = inject(PalcoApi);
  private readonly titulo = inject(Title);

  protected readonly palco = signal<PalcoPublico | null>(null);
  protected readonly falha = signal<'nao-existe' | 'rede' | null>(null);
  protected readonly carregando = signal(true);
  protected readonly resultado = signal<ResultadoPalco | null>(null);
  /** O palco fechou antes de a pessoa terminar. */
  protected readonly fechou = signal(false);
  /** A pausa curta depois da última resposta, com o ponto percorrendo a curva. */
  protected readonly calculando = signal(false);

  /** 0: abertura; 1..n: as perguntas. */
  protected readonly passo = signal(0);
  protected readonly direcao = linkedSignal<number, 'frente' | 'tras'>({
    source: this.passo,
    computation: (atual, anterior) => (anterior && atual < anterior.source ? 'tras' : 'frente'),
  });

  protected readonly perguntas = computed(() => this.palco()?.perguntas ?? []);
  protected readonly total = computed(() => this.perguntas().length);
  protected readonly escolhas = signal<Record<number, number>>({});
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** A resposta que este celular já deu neste palco: responder de novo troca, não soma. */
  private anterior: string | null = null;

  /** A etapa na tela, num array de um item: o @for com track troca a etapa com animação. */
  protected readonly etapa = computed(() => {
    const passo = this.passo();
    if (passo === 0) return [{ chave: 'inicio', tipo: 'inicio' as const, numero: 0, pergunta: null }];
    return [{ chave: `p${passo}`, tipo: 'pergunta' as const, numero: passo, pergunta: this.perguntas()[passo - 1] }];
  });

  constructor() {
    effect(() => {
      const codigo = this.codigo();
      untracked(() => void this.carregar(codigo));
    });
    // As cores da empresa na página inteira, como no diagnóstico.
    effect((onCleanup) => {
      const marca = this.palco()?.empresa;
      if (marca?.personalizada) onCleanup(aplicarTema(marca.tema));
    });
  }

  protected tentarDeNovo() {
    void this.carregar(this.codigo());
  }

  protected comecar() {
    this.erro.set(null);
    this.irPara(1);
  }

  protected voltar() {
    this.irPara(Math.max(0, this.passo() - 1));
  }

  protected escolhida(pergunta: Pergunta): number[] {
    const id = this.escolhas()[pergunta.id];
    return id ? [id] : [];
  }

  /** Um toque escolhe e, depois de um instante para ver a marca, avança; na última, já envia. */
  protected async escolher(pergunta: Pergunta, opcao: Opcao) {
    if (this.enviando()) return;
    const mesma = this.escolhas()[pergunta.id] === opcao.id;
    this.escolhas.update((e) => ({ ...e, [pergunta.id]: opcao.id }));
    this.erro.set(null);
    vibrar();
    this.enviando.set(true);
    await esperar(mesma ? 220 : 420);
    this.enviando.set(false);
    this.avancar();
  }

  protected avancar() {
    if (this.passo() < this.total()) this.irPara(this.passo() + 1);
    else void this.enviar();
  }

  /** Outra pessoa no mesmo celular, ou a mesma respondendo de novo: a resposta nova troca a anterior. */
  protected responderDeNovo() {
    this.anterior = this.resultado()?.id ?? this.anterior;
    this.resultado.set(null);
    this.escolhas.set({});
    this.erro.set(null);
    this.passo.set(0);
    window.scrollTo({ top: 0 });
  }

  private async enviar() {
    const faltando = this.perguntas().findIndex((p) => !this.escolhas()[p.id]);
    if (faltando >= 0) {
      this.irPara(faltando + 1);
      return;
    }
    if (this.enviando()) return;
    this.enviando.set(true);
    this.calculando.set(true);
    this.erro.set(null);
    try {
      const [resultado] = await Promise.all([
        this.api.responder(this.codigo(), {
          respostas: this.perguntas().map((p) => ({ perguntaId: p.id, opcaoId: this.escolhas()[p.id] })),
          substitui: this.anterior,
        }),
        esperar(1400),
      ]);
      armazenamento.gravar(this.chave(), { id: resultado.id } satisfies Salvo);
      this.anterior = resultado.id;
      vibrar(30);
      this.resultado.set(resultado);
      window.scrollTo({ top: 0 });
    } catch (e) {
      const problema = problemaDe(e);
      if (problema.status === 409) this.fechou.set(true);
      else this.erro.set(problema.detail ?? 'Não foi possível enviar agora. Tente de novo.');
    } finally {
      this.enviando.set(false);
      this.calculando.set(false);
    }
  }

  private irPara(passo: number) {
    this.passo.set(Math.min(Math.max(passo, 0), this.total()));
    window.scrollTo({ top: 0 });
  }

  private chave(codigo = this.codigo()): string {
    return `palco:${codigo.toLowerCase()}`;
  }

  private async carregar(codigo: string) {
    this.carregando.set(true);
    this.falha.set(null);
    try {
      const palco = await this.api.abrir(codigo);
      this.palco.set(palco);
      this.titulo.setTitle(`${palco.titulo} · ${palco.empresa.nome}`);
      const salvo = armazenamento.ler<Salvo>(this.chave(codigo));
      if (salvo?.id) {
        try {
          this.resultado.set(await this.api.resultado(codigo, salvo.id));
          this.anterior = salvo.id;
        } catch {
          armazenamento.remover(this.chave(codigo));
        }
      }
    } catch (e) {
      this.falha.set(e instanceof HttpErrorResponse && e.status === 404 ? 'nao-existe' : 'rede');
    } finally {
      this.carregando.set(false);
    }
  }
}
