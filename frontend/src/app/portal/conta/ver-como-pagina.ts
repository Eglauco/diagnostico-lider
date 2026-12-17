import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { corDe } from '../ranking/dados-do-ranking';
import { ContaPortal, OpcaoDeVisao, OpcoesDeVisao } from './conta-portal';
import { destinoSeguro } from './guardas';

/** Com mais empresas que isto, a lista ganha a busca pelo nome. */
const BUSCA_A_PARTIR_DE = 7;

/** A escolha em andamento: o id da empresa, ou os líderes sem empresa. */
type Escolha = number | 'sem-empresa';

/**
 * A equipe do painel escolhe qual empresa quer ver no Portal do Líder (ou os líderes sem empresa): a Comunidade, o
 * Ranking e a Store passam a mostrar o que os líderes dela veem. Aparece logo depois de entrar (o portal só abre
 * depois da escolha) e no "Trocar" da faixa do alto do portal. Escolher leva de volta para onde a pessoa ia (?volta=).
 */
@Component({
  selector: 'app-ver-como-pagina',
  imports: [NgOptimizedImage, NgTemplateOutlet, RouterLink, Icone],
  templateUrl: './ver-como-pagina.html',
  styleUrl: './ver-como-pagina.css',
})
export class VerComoPagina {
  private readonly router = inject(Router);
  protected readonly conta = inject(ContaPortal);

  /** Para onde voltar depois da escolha (?volta=). */
  readonly volta = input<string | undefined>();

  protected readonly opcoes = signal<OpcoesDeVisao | null>(null);
  protected readonly falhaAoLer = signal<string | null>(null);
  protected readonly termo = signal('');
  protected readonly escolhendo = signal<Escolha | null>(null);
  protected readonly falha = signal<string | null>(null);

  /** Já escolheu antes: é uma troca (dá para voltar sem trocar). */
  protected readonly trocando = computed(() => this.conta.visao() !== null);
  protected readonly destino = computed(() => {
    const d = destinoSeguro(this.volta());
    return d.startsWith('/portal-lider/ver-como') ? '/portal-lider' : d;
  });

  protected readonly comBusca = computed(
    () => (this.opcoes()?.empresas.length ?? 0) >= BUSCA_A_PARTIR_DE,
  );
  protected readonly empresas = computed(() => {
    const todas = this.opcoes()?.empresas ?? [];
    const t = normalizar(this.termo());
    return t ? todas.filter((e) => normalizar(e.nome).includes(t)) : todas;
  });

  constructor() {
    void this.ler();
  }

  protected async ler(): Promise<void> {
    this.falhaAoLer.set(null);
    try {
      this.opcoes.set(await this.conta.opcoesDeVisao());
    } catch (e) {
      this.falhaAoLer.set(
        problemaDe(e).detail ??
          'Não deu para ler as empresas agora. Confira a internet e tente de novo.',
      );
    }
  }

  protected async escolher(escolha: Escolha): Promise<void> {
    if (this.escolhendo() !== null) return;
    this.escolhendo.set(escolha);
    this.falha.set(null);
    try {
      await this.conta.verComo(escolha === 'sem-empresa' ? null : escolha);
      await this.router.navigateByUrl(this.destino(), { replaceUrl: true });
    } catch (e) {
      this.falha.set(
        problemaDe(e).detail ??
          'Não deu para abrir o portal agora. Confira a internet e tente de novo.',
      );
      this.escolhendo.set(null);
    }
  }

  protected async sair(): Promise<void> {
    await this.conta.sair();
    void this.router.navigateByUrl('/portal-lider/entrar');
  }

  /** A empresa que a equipe está vendo agora (marcada na lista). */
  protected atual(escolha: Escolha): boolean {
    const v = this.conta.visao();
    if (!v) return false;
    return escolha === 'sem-empresa' ? v.empresaId === null : v.empresaId === escolha;
  }

  protected iniciais(nome: string): string {
    const palavras = nome
      .replace(/\(.*?\)/g, ' ')
      .split(/[\s&-]+/)
      .filter((p) => p.length > 2 || /^[A-ZÀ-Ý]/.test(p));
    const letras = (palavras.length > 1 ? [palavras[0], palavras[1]] : [nome.trim()])
      .map((p) => [...p][0] ?? '')
      .join('');
    return letras.toLocaleUpperCase('pt-BR') || '?';
  }

  protected cor(e: OpcaoDeVisao): string {
    return corDe(e.nome);
  }

  protected lideres(n: number): string {
    if (n === 0) return 'Nenhum líder no portal ainda';
    return `${numero(n)} ${n === 1 ? 'líder' : 'líderes'} no portal`;
  }
}

/** Sem acento e sem diferença de maiúsculas, para a busca pelo nome. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR').trim();
}
