import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { numero } from '../../compartilhado/formatos';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { ConteudoClipes } from './conteudo-clipes';
import { ConteudoEstrutura } from './conteudo-estrutura';
import { ConteudoImagens } from './conteudo-imagens';
import { QuemPodeAssistir } from './quem-pode-assistir';
import {
  aindaNoVimeo,
  ConteudoDetalhe,
  ConteudosApi,
  DadosDoConteudo,
  duracaoDoVideo,
  ESTADOS,
  EstadoDoConteudo,
  FAIXAS_DO_CONTEUDO,
  FaixaDoConteudo,
  LIMITE_DA_PERGUNTA_PARA_COMECAR,
  SeloDoConteudo,
} from './conteudos-api';

const CLIMAS = [
  'Prático',
  'Direto ao ponto',
  'Com exercícios',
  'Para aplicar amanhã',
  'Inspirador',
  'Provocador',
  'Leve',
];

function dadosDe(c: ConteudoDetalhe): DadosDoConteudo {
  return {
    nome: c.nome,
    categoria: c.categoria.id,
    slug: c.slug,
    resumo: c.resumo,
    ano: c.ano,
    nivel: c.nivel,
    temas: [...c.temas],
    clima: [...c.clima],
    faixas: [...c.faixas],
    premios: [...c.premios],
    selo: c.selo,
    original: c.original,
    popularidade: c.popularidade,
    mentores: c.mentores.map((m) => m.id),
    trailer: c.trailer,
    perguntaParaComecar: c.perguntaParaComecar || null,
  };
}

/**
 * O editor de um conteúdo: a publicação (com o que falta), quem pode assistir, as imagens, os dados que o portal mostra e usa
 * para indicar o conteúdo (a categoria entre eles), os mentores, o trailer, os clipes do app, os módulos
 * e as aulas. Qualquer categoria tem tudo isso; com uma aula só, o portal toca o vídeo direto. Cada
 * parte salva separado; o que estava sendo editado numa parte fica quando outra é salva.
 */
@Component({
  selector: 'app-conteudo-editor',
  imports: [ConteudoClipes, ConteudoEstrutura, ConteudoImagens, QuemPodeAssistir, RouterLink],
  styleUrls: ['../admin.css', './conteudos.css'],
  templateUrl: './conteudo-editor.html',
  host: { '(window:beforeunload)': 'avisarAoSair($event)' },
})
export class ConteudoEditor {
  /** O :id da rota. */
  readonly id = input.required<string>();

  private readonly api = inject(ConteudosApi);
  private readonly router = inject(Router);

  protected readonly estados = ESTADOS;
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly faixasDoConteudo = FAIXAS_DO_CONTEUDO;
  protected readonly climas = CLIMAS;
  protected readonly numero = numero;
  protected readonly limiteDaPergunta = LIMITE_DA_PERGUNTA_PARA_COMECAR;
  protected readonly duracaoDoVideo = duracaoDoVideo;
  protected readonly aindaNoVimeo = aindaNoVimeo;

  private readonly carregado = resource({
    params: () => Number(this.id()),
    loader: ({ params }) => this.api.detalhe(params),
  });
  protected readonly mentores = resource({ loader: () => this.api.mentores() });
  /** Os temas criados no painel (aba Temas), na ordem de lá: pela dimensão do diagnóstico, depois pelo nome. */
  protected readonly temas = resource({ loader: () => this.api.temas() });
  protected readonly temasDoCatalogo = computed(() =>
    this.temas.hasValue() ? this.temas.value().temas.map((t) => t.nome) : [],
  );
  /** As categorias do cadastro, na ordem de lá (enquanto não chegam, só a do conteúdo, para o campo não ficar vazio). */
  protected readonly categorias = resource({ loader: () => this.api.categorias() });
  protected readonly opcoesDeCategoria = computed(() => {
    if (this.categorias.hasValue()) return this.categorias.value();
    const c = this.conteudo();
    return c ? [{ id: c.categoria.id, nome: c.categoria.nome, plural: '', pontos: 0 }] : [];
  });
  protected readonly categoriaEscolhida = computed(() => {
    const id = this.dados()?.categoria;
    return this.categorias.hasValue()
      ? (this.categorias.value().find((k) => k.id === id) ?? null)
      : null;
  });

  /** O conteúdo como está no servidor (atualiza a cada parte salva). */
  protected readonly conteudo = linkedSignal<ConteudoDetalhe | null>(() =>
    this.carregado.hasValue() ? this.carregado.value() : null,
  );
  protected readonly erroAoCarregar = computed(() =>
    this.carregado.error()
      ? (problemaDe(this.carregado.error()).detail ?? 'Não deu para abrir o conteúdo.')
      : null,
  );

  // ---------------------------------------------------------------- os dados (cópia de trabalho)
  protected readonly dados = linkedSignal<ConteudoDetalhe | null, DadosDoConteudo | null>({
    source: this.conteudo,
    computation: (conteudo, anterior) => {
      if (!conteudo) return null;
      if (!anterior?.value || !anterior.source) return dadosDe(conteudo);
      // Outra parte salva: o que estava sendo editado aqui fica.
      const estavaSujo =
        JSON.stringify(anterior.value) !== JSON.stringify(dadosDe(anterior.source));
      const salvou = JSON.stringify(anterior.value) === JSON.stringify(dadosDe(conteudo));
      return estavaSujo && !salvou ? anterior.value : dadosDe(conteudo);
    },
  });
  protected readonly dadosSujos = computed(() => {
    const c = this.conteudo();
    const d = this.dados();
    return !!c && !!d && JSON.stringify(d) !== JSON.stringify(dadosDe(c));
  });
  protected readonly salvandoDados = signal(false);
  protected readonly errosDosDados = signal<Record<string, string>>({});
  protected readonly erroDosDados = signal<string | null>(null);
  /** O que a Panda Video disse do trailer que acabou de ser colado: a equipe confere se é o vídeo certo. */
  protected readonly trailerLido = signal<{ titulo: string | null; segundos: number } | null>(null);
  protected readonly lendoTrailer = signal(false);

  // ---------------------------------------------------------------- publicação
  protected readonly estreia = linkedSignal(() => this.conteudo()?.estreia ?? '');
  protected readonly publicando = signal(false);
  protected readonly erroDaPublicacao = signal<string | null>(null);
  protected readonly amanha = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  protected readonly apagando = signal(false);
  protected readonly confirmarApagar = signal(false);

  constructor() {
    // O nome do conteúdo no título da aba do navegador.
    const titulo = inject(Title);
    effect(() => {
      const c = this.conteudo();
      if (c) titulo.setTitle(`${c.nome} · Conteúdos · Administrador`);
    });
  }

  protected mudou(novo: ConteudoDetalhe): void {
    this.conteudo.set(novo);
  }

  protected alterar(mudanca: Partial<DadosDoConteudo>): void {
    this.dados.update((d) => (d ? { ...d, ...mudanca } : d));
  }

  protected alternar(campo: 'temas' | 'clima' | 'faixas', valor: string, maximo: number): void {
    const d = this.dados();
    if (!d) return;
    const atual = d[campo] as string[];
    const nova = atual.includes(valor)
      ? atual.filter((v) => v !== valor)
      : atual.length >= maximo
        ? atual
        : [...atual, valor];
    this.alterar({ [campo]: nova } as Partial<DadosDoConteudo>);
  }

  protected alternarMentor(id: number): void {
    const d = this.dados();
    if (!d) return;
    const nova = d.mentores.includes(id)
      ? d.mentores.filter((m) => m !== id)
      : d.mentores.length >= 4
        ? d.mentores
        : [...d.mentores, id];
    this.alterar({ mentores: nova });
  }

  protected alterarPremio(i: number, texto: string): void {
    const d = this.dados();
    if (!d) return;
    const premios = [...d.premios];
    premios[i] = texto;
    this.alterar({ premios });
  }

  protected faixaMarcada(f: FaixaDoConteudo): boolean {
    return this.dados()?.faixas.includes(f) ?? false;
  }

  protected escolherSelo(selo: SeloDoConteudo | null): void {
    this.alterar({ selo });
  }

  /** Mudou o link: o que se sabia do outro vídeo não vale mais. */
  protected mudarTrailer(link: string): void {
    this.alterar({ trailer: link });
    this.trailerLido.set(null);
    this.errosDosDados.update(({ trailer: _, ...resto }) => resto);
  }

  protected async lerTrailer(): Promise<void> {
    const link = this.dados()?.trailer?.trim();
    if (!link) return;
    const aindaEhEste = () => this.dados()?.trailer?.trim() === link;
    this.lendoTrailer.set(true);
    try {
      const info = await this.api.video(link, false);
      if (!aindaEhEste()) return;
      this.alterar({ trailer: info.link });
      this.trailerLido.set(info);
    } catch (e) {
      if (!aindaEhEste()) return;
      const m = problemaDe(e).detail ?? 'Não deu para ler esse vídeo na Panda Video.';
      this.errosDosDados.update((erros) => ({ ...erros, trailer: m }));
    } finally {
      this.lendoTrailer.set(false);
    }
  }

  protected descartarDados(): void {
    const c = this.conteudo();
    if (c) this.dados.set(dadosDe(c));
    this.trailerLido.set(null);
    this.errosDosDados.set({});
    this.erroDosDados.set(null);
  }

  protected async salvarDados(): Promise<void> {
    const c = this.conteudo();
    const d = this.dados();
    if (!c || !d) return;
    this.salvandoDados.set(true);
    this.errosDosDados.set({});
    this.erroDosDados.set(null);
    try {
      const novo = await this.api.salvarDados(c.id, {
        ...d,
        premios: d.premios.map((p) => p.trim()).filter(Boolean),
        trailer: d.trailer?.trim() || null,
        perguntaParaComecar: d.perguntaParaComecar?.trim() || null,
      });
      this.dados.set(dadosDe(novo));
      this.conteudo.set(novo);
    } catch (e) {
      const p = problemaDe(e);
      if (p.campos) this.errosDosDados.set(p.campos);
      this.erroDosDados.set(p.detail ?? 'Não deu para salvar. Tente de novo.');
    } finally {
      this.salvandoDados.set(false);
    }
  }

  protected async publicar(estado: EstadoDoConteudo): Promise<void> {
    const c = this.conteudo();
    if (!c) return;
    this.publicando.set(true);
    this.erroDaPublicacao.set(null);
    try {
      this.conteudo.set(
        await this.api.publicar(
          c.id,
          estado,
          estado === 'EM_BREVE' ? this.estreia() || null : null,
        ),
      );
    } catch (e) {
      this.erroDaPublicacao.set(problemaDe(e).detail ?? 'Não deu para mudar a publicação.');
    } finally {
      this.publicando.set(false);
    }
  }

  protected async apagar(): Promise<void> {
    const c = this.conteudo();
    if (!c) return;
    this.apagando.set(true);
    try {
      await this.api.apagar(c.id);
      void this.router.navigate(['/administrador/conteudos']);
    } catch (e) {
      this.erroDaPublicacao.set(problemaDe(e).detail ?? 'Não deu para apagar o conteúdo.');
      this.apagando.set(false);
    }
  }

  protected dataPorExtenso(iso: string | null): string {
    if (!iso) return '';
    return new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  protected quando(iso: string): string {
    const d = new Date(iso);
    const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
    if (dias <= 0)
      return `hoje, às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    if (dias === 1) return 'ontem';
    return `há ${dias} dias`;
  }

  /** Fechar a aba com algo por salvar pergunta antes. */
  protected avisarAoSair(evento: BeforeUnloadEvent): void {
    if (this.dadosSujos()) evento.preventDefault();
  }
}
