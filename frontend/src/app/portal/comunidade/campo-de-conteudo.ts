import { httpResource } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { duracao, nomeDaCategoria, normalizar, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { CapaDoConteudo } from './capa-do-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';

/** O que /api/portal/conteudos/busca devolve: os conteúdos que um post pode citar, os mais parecidos primeiro. */
interface ConteudoAchado {
  id: string;
  nome: string;
  /** O nome de um item da categoria: "Trilha", "Palestra". */
  categoria: string;
}

/** Um pedaço do nome, marcado quando é o que a pessoa digitou. */
interface Pedaco {
  texto: string;
  marcado: boolean;
}

/** Uma linha da lista: o conteúdo, com a capa e a duração do catálogo já lido (quando ele está lá). */
interface Sugestao {
  id: string;
  nome: string;
  pedacos: Pedaco[];
  detalhe: string;
  titulo: Titulo | null;
}

const API = '/api/portal/conteudos/busca';
/** Quanto esperar depois da última tecla para buscar no servidor (ms). */
const ESPERA = 250;
/** Com o campo vazio, os que você está fazendo (no máximo estes). */
const DOS_SEUS = 5;

let proximo = 0;

/**
 * O "Sobre qual conteúdo" do Escrever: em vez de uma lista com todos os conteúdos, um campo de busca. Enquanto a
 * pessoa digita, o servidor procura no nome, nos temas, nos mentores e na categoria (sem ligar para acentos) e a
 * lista mostra os mais parecidos, com o pedaço digitado em destaque. Com o campo vazio, ela sugere os conteúdos que a
 * pessoa está fazendo. Setas, Enter e Esc funcionam como num combobox (o padrão de acessibilidade). Escolhido, o
 * conteúdo vira um cartão com a capa e o ✕ para tirar.
 */
@Component({
  selector: 'app-campo-de-conteudo',
  imports: [Icone, CapaDoConteudo],
  host: { '[class.com-lista]': 'aberta()', '(focusout)': 'saiu($event)' },
  templateUrl: './campo-de-conteudo.html',
  styleUrl: './campo-de-conteudo.css',
})
export class CampoDeConteudo {
  /** O id do conteúdo escolhido ('' para nenhum). */
  readonly conteudo = model('');
  /** O id do campo, o do "for" do rótulo da página. */
  readonly idDoCampo = input('campo-conteudo');
  /** Fixo: o cartão do conteúdo sem o ✕ (na roda de um conteúdo, a conversa é sempre sobre ele). */
  readonly fixo = input(false);

  private readonly estado = inject(ComunidadeDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly documento = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');
  private readonly tirarBotao = viewChild<ElementRef<HTMLButtonElement>>('tirarBotao');

  protected readonly idDaLista = `lista-de-conteudos-${++proximo}`;
  protected readonly termo = signal('');
  protected readonly aberta = signal(false);

  /** O termo que foi ao servidor: o digitado, depois de uma pausa. */
  private readonly buscado = signal('');
  private espera: ReturnType<typeof setTimeout> | undefined;

  private readonly busca = httpResource<ConteudoAchado[]>(() => {
    const q = this.buscado();
    return q.length >= 2 ? { url: API, params: { q } } : undefined;
  });
  /** O último resultado fica na tela enquanto o próximo chega (a lista não pisca a cada tecla). */
  private readonly achados = linkedSignal<
    ConteudoAchado[] | undefined,
    ConteudoAchado[] | undefined
  >({
    source: () => (this.busca.hasValue() ? this.busca.value() : undefined),
    computation: (novo, anterior) => novo ?? anterior?.value,
  });

  /** Até 2 letras, a lista mostra os seus conteúdos; daí em diante, o que o servidor achou. */
  protected readonly buscando = computed(() => this.termo().trim().length >= 2);
  protected readonly carregando = computed(
    () => this.buscando() && (this.buscado() !== this.termo().trim() || this.busca.isLoading()),
  );

  protected readonly sugestoes = computed<Sugestao[]>(() => {
    if (!this.buscando()) {
      return this.estado
        .meusConteudos()
        .slice(0, DOS_SEUS)
        .map((c) =>
          this.sugestao(
            c.titulo.id,
            c.titulo.nome,
            nomeDaCategoria(c.titulo, this.catalogo.categorias()),
            '',
          ),
        );
    }
    return (this.achados() ?? []).map((a) =>
      this.sugestao(a.id, a.nome, a.categoria, this.termo()),
    );
  });
  /** A opção marcada pelas setas (-1: nenhuma). Volta a nenhuma quando a lista muda. */
  protected readonly ativa = linkedSignal({ source: this.sugestoes, computation: () => -1 });

  protected readonly mensagem = computed(() => {
    if (!this.buscando()) return 'Digite o nome do conteúdo, um tema ou o nome do mentor.';
    if (this.carregando()) return 'Buscando…';
    if (this.busca.error()) return 'Não deu para buscar agora. Confira a internet e tente de novo.';
    return `Nenhum conteúdo com "${this.termo().trim()}". Tente outra palavra do nome, um tema ou o nome do mentor.`;
  });
  /** O que o leitor de tela diz quando a busca termina. */
  protected readonly anuncio = computed(() => {
    if (!this.aberta() || !this.buscando() || this.carregando()) return '';
    const n = this.sugestoes().length;
    return n
      ? `${numero(n)} ${n === 1 ? 'conteúdo encontrado' : 'conteúdos encontrados'}.`
      : 'Nenhum conteúdo encontrado.';
  });

  /** O último escolhido na lista: o cartão aparece mesmo se o catálogo lido ainda não tiver o conteúdo. */
  private readonly ultimaEscolha = signal<Sugestao | null>(null);
  protected readonly escolhido = computed<Sugestao | null>(() => {
    const id = this.conteudo();
    if (!id) return null;
    const local = this.estado.conteudos().find((c) => c.titulo.id === id);
    if (local)
      return this.sugestao(
        id,
        local.titulo.nome,
        nomeDaCategoria(local.titulo, this.catalogo.categorias()),
        '',
      );
    const ultima = this.ultimaEscolha();
    return ultima?.id === id ? ultima : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.espera));
  }

  protected digitou(valor: string): void {
    this.termo.set(valor);
    this.aberta.set(true);
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.buscado.set(valor.trim()), ESPERA);
  }

  protected entrou(): void {
    this.aberta.set(true);
    // No celular, o campo sobe para o topo: a lista cabe acima do teclado.
    if (!this.documento.defaultView?.matchMedia('(min-width: 64rem)').matches) {
      setTimeout(
        () => this.host.nativeElement.scrollIntoView({ block: 'start', behavior: 'smooth' }),
        300,
      );
    }
  }

  /** O foco saiu do campo (e não foi para o ✕ de limpar): a lista fecha. */
  protected saiu(evento: FocusEvent): void {
    const para = evento.relatedTarget as Node | null;
    if (!para || !this.host.nativeElement.contains(para)) this.aberta.set(false);
  }

  protected tecla(evento: KeyboardEvent): void {
    const n = this.sugestoes().length;
    switch (evento.key) {
      case 'ArrowDown':
        evento.preventDefault();
        if (!this.aberta()) this.aberta.set(true);
        else if (n) this.marcar((this.ativa() + 1) % n);
        break;
      case 'ArrowUp':
        evento.preventDefault();
        if (n) this.marcar(this.ativa() <= 0 ? n - 1 : this.ativa() - 1);
        break;
      case 'Enter': {
        // Nunca publica daqui: o Enter escolhe a marcada (ou a primeira, buscando).
        evento.preventDefault();
        const escolha =
          this.sugestoes()[this.ativa()] ??
          (this.buscando() && !this.carregando() ? this.sugestoes()[0] : undefined);
        if (this.aberta() && escolha) this.escolher(escolha);
        break;
      }
      case 'Escape':
        if (this.aberta()) {
          evento.preventDefault();
          evento.stopPropagation();
          this.aberta.set(false);
        } else if (this.termo()) {
          evento.preventDefault();
          this.limpar();
        }
        break;
    }
  }

  protected escolher(s: Sugestao): void {
    this.ultimaEscolha.set(s);
    this.conteudo.set(s.id);
    this.aberta.set(false);
    this.termo.set('');
    this.buscado.set('');
    // O campo sai da tela: o foco vai para o ✕ do cartão (no celular, o teclado fecha).
    setTimeout(() => this.tirarBotao()?.nativeElement.focus());
  }

  /** Limpa o que foi digitado e continua no campo (a lista volta aos seus conteúdos). */
  protected limpar(): void {
    this.termo.set('');
    clearTimeout(this.espera);
    this.buscado.set('');
    this.campo()?.nativeElement.focus();
  }

  /** Tira o conteúdo escolhido e devolve o campo de busca, já com o foco. */
  protected tirar(): void {
    this.conteudo.set('');
    setTimeout(() => this.campo()?.nativeElement.focus());
  }

  private marcar(i: number): void {
    this.ativa.set(i);
    this.documento.getElementById(`${this.idDaLista}-${i}`)?.scrollIntoView({ block: 'nearest' });
  }

  private sugestao(id: string, nome: string, categoria: string, termo: string): Sugestao {
    const titulo = this.estado.conteudos().find((c) => c.titulo.id === id)?.titulo ?? null;
    return {
      id,
      nome,
      pedacos: destacar(nome, termo),
      detalhe: titulo ? `${categoria} · ${duracao(titulo)}` : categoria,
      titulo,
    };
  }
}

/** O nome em pedaços, com as palavras digitadas marcadas, sem ligar para acentos nem maiúsculas. */
function destacar(nome: string, termo: string): Pedaco[] {
  const letras = [...nome];
  const plano = letras.map((l) => normalizar(l).charAt(0) || l).join('');
  const marcadas = letras.map(() => false);
  for (const parte of normalizar(termo).split(/\s+/).filter(Boolean)) {
    for (let i = plano.indexOf(parte); i >= 0; i = plano.indexOf(parte, i + parte.length)) {
      marcadas.fill(true, i, i + parte.length);
    }
  }
  const pedacos: Pedaco[] = [];
  letras.forEach((letra, i) => {
    const ultimo = pedacos.at(-1);
    if (ultimo && ultimo.marcado === marcadas[i]) ultimo.texto += letra;
    else pedacos.push({ texto: letra, marcado: marcadas[i] });
  });
  return pedacos;
}
