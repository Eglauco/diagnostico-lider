import { Location } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import {
  aulasDe,
  disponivel,
  primeiroNome,
  principalDoMentor,
  rotaDoMentor,
  Titulo,
} from '../catalogo';
import { NomeDaCapa } from '../capa/nome-da-capa';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { BuscaNaComunidade } from '../comunidade/busca-na-comunidade';
import { ComunidadeDoPortal, PaginaDoMentor } from '../comunidade/comunidade-do-portal';
import { DenunciaDialogo } from '../comunidade/denuncia-dialogo';
import { EditarPerfil } from '../comunidade/editar-perfil';
import { MotivoDaDenuncia, recadoDaDenuncia } from '../comunidade/motivos-da-denuncia';
import { PerguntasDoPortal } from '../comunidade/perguntas-do-portal';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone, NomeDoIcone } from '../icone';
import { Confirmar } from '../mensagens/confirmar';
import { recebeMensagens, situacaoDaPessoa } from '../mensagens/mandar-mensagem';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { MentorMidia } from '../mentor-midia/mentor-midia';
import { PortalEstado } from '../portal-estado';
import { PortalVideo } from '../video/portal-video';
import { MentorComunidade } from './mentor-comunidade';
import { MentorConteudos } from './mentor-conteudos';
import { MentorDuvidas } from './mentor-duvidas';
import { MentorIndice, ParteDaPagina } from './mentor-indice';
import { MentorOutros } from './mentor-outros';
import { TrailersDoMentor } from './mentor-trailers';
import { PerguntarAoMentor } from './perguntar-ao-mentor';

interface Link {
  rotulo: string;
  url: string;
  icone: NomeDoIcone;
}

/**
 * A página de um mentor (/mentores/{id}-{nome}), a única dele no portal (decisão do dono, 22/12/2026): a capa com os
 * trailers dos conteúdos passando depois do rosto (mentor-trailers.ts), o botão de assistir e o de perguntar; o índice
 * fixo; os conteúdos, com o caminho da pessoa por eles; as dúvidas que ele respondeu nas aulas; o que ele faz na
 * comunidade; o "Sobre", com a bio e os links do cadastro; e os outros mentores. Quem toca no mentor na comunidade chega
 * aqui, já na parte dela (#comunidade).
 *
 * O "Mandar mensagem" (no ⋯ da capa e na parte da comunidade) só aparece se o mentor ligou as mensagens: as dúvidas das
 * aulas continuam no "Perguntar".
 *
 * A capa, os conteúdos e o "Sobre" vêm do catálogo; as dúvidas e a comunidade, de GET /comunidade/mentores/{id}. Uma
 * parte sem nada não aparece, nem no índice: o mentor sem acesso fica sem a comunidade e sem o "Perguntar". Um endereço
 * com o nome antigo vira o de agora (vale o id).
 */
@Component({
  selector: 'app-mentor-pagina',
  imports: [
    RouterLink,
    Confirmar,
    DenunciaDialogo,
    EditarPerfil,
    Icone,
    MentorComunidade,
    MentorConteudos,
    MentorDuvidas,
    MentorIndice,
    MentorMidia,
    MentorOutros,
    NomeDaCapa,
    PerguntarAoMentor,
    PortalVideo,
    SeloDoMentor,
  ],
  templateUrl: './mentor-pagina.html',
  styleUrls: [
    '../portal-base.css',
    './paginas.css',
    './mentor-partes.css',
    './mentor-pagina.css',
    './mentor-trailers.css',
    './mentor-sobre.css',
  ],
  host: {
    '(keydown.escape)': 'menuAberto.set(false)',
    '(document:click)': 'fecharMenuFora($event)',
  },
})
export class MentorPagina {
  /** O fim do endereço: "3-ale-prates". */
  readonly mentor = input<string>();
  /** ?perguntar=1: a janela de perguntar aberta. */
  readonly perguntarNaUrl = input<string | undefined>(undefined, { alias: 'perguntar' });
  /** ?editar=1: a janela dos temas do "Pergunte-me sobre" aberta (só na página do próprio mentor). */
  readonly editarNaUrl = input<string | undefined>(undefined, { alias: 'editar' });

  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly injetor = inject(Injector);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly estado = inject(PortalEstado);
  private readonly comunidade = inject(ComunidadeDoPortal);
  private readonly perguntas = inject(PerguntasDoPortal);
  private readonly busca = inject(BuscaNaComunidade);
  protected readonly mensagens = inject(MensagensDoPortal);
  private readonly capa = viewChild<ElementRef<HTMLElement>>('capa');
  private readonly menu = viewChild<ElementRef<HTMLElement>>('menu');

  protected readonly m = computed(() => this.catalogo.mentorDaRota(this.mentor()));
  private readonly idDoMentor = computed(() => this.m()?.id ?? null);
  protected readonly primeiro = computed(() => primeiroNome(this.m()?.nome ?? ''));
  protected readonly conteudos = computed(() => {
    const m = this.m();
    return m ? this.catalogo.conteudosDoMentor(m) : [];
  });
  protected readonly contagem = computed(() =>
    this.conteudos().length === 1 ? '1 conteúdo' : `${this.conteudos().length} conteúdos`,
  );

  // ——— A capa ———

  /** O conteúdo principal dele: o que a pessoa começou; senão, o mais visto. O trailer dele passa primeiro. */
  protected readonly principal = computed(() =>
    principalDoMentor(this.conteudos(), this.estado.continuar()),
  );

  /** Os trailers dos conteúdos dele na capa, depois do rosto (o do conteúdo principal primeiro). */
  protected readonly trailers = new TrailersDoMentor({
    conteudos: this.conteudos,
    principal: this.principal,
    mentor: this.idDoMentor,
    capa: computed(() => this.capa()?.nativeElement),
  });

  /** O mouse ou o foco do teclado no botão de assistir: enquanto a pessoa está nele, ele não troca. */
  protected readonly mouseNoBotao = signal(false);
  protected readonly focoNoBotao = signal(false);

  /**
   * O conteúdo do botão de assistir: o do trailer que passa na capa; com o rosto, o principal. Com o mouse ou o foco no
   * botão, fica o que a pessoa leu, mesmo que o trailer troque ou acabe.
   */
  protected readonly conteudoDoBotao = linkedSignal<
    { conteudo: Titulo | null; segurando: boolean },
    Titulo | null
  >({
    source: () => ({
      conteudo: this.trailers.conteudoNaCapa() ?? this.principal()?.titulo ?? null,
      segurando: this.mouseNoBotao() || this.focoNoBotao(),
    }),
    computation: (agora, antes) => (agora.segurando && antes?.value ? antes.value : agora.conteudo),
  });

  private readonly comecados = computed(() => new Set(this.estado.continuar().map((t) => t.id)));

  /** O botão abre o vídeo. No que é do plano pago, para quem não o tem, ele leva à tela do conteúdo. */
  protected readonly toca = computed(() => !this.conteudoDoBotao()?.bloqueado);
  /** Continuar, no conteúdo que a pessoa começou; senão, Assistir (ou Conhecer, se ele não toca). */
  protected readonly verbo = computed(() => {
    const t = this.conteudoDoBotao();
    if (!this.toca()) return 'Conhecer';
    return t && this.comecados().has(t.id) ? 'Continuar' : 'Assistir';
  });

  /**
   * Os nomes que o botão pode mostrar, todos na mesma célula: ele fica com a largura do maior e não pula (nem empurra o
   * "Perguntar") quando o trailer troca.
   */
  protected readonly nomesDoBotao = computed(() => {
    const atual = this.conteudoDoBotao();
    const lista = this.trailers.conteudos();
    return atual && !lista.some((t) => t.id === atual.id) ? [...lista, atual] : lista;
  });

  /**
   * Quem chegou pela comunidade (o nome do mentor num post, no ranking, na busca) volta para onde estava; os outros, para
   * a lista de mentores.
   */
  protected readonly volta = signal(false);

  // ——— As dúvidas e a comunidade, do servidor ———

  protected readonly pagina = linkedSignal<string | null, PaginaDoMentor | null>({
    source: this.idDoMentor,
    computation: (id) => (id ? this.comunidade.mentorLido(id) : null),
  });
  protected readonly falhou = signal(false);
  /** O motivo com que você denunciou o perfil dele agora há pouco: a comunidade sai da página e o aviso fica no lugar. */
  protected readonly denunciado = linkedSignal<string | null, MotivoDaDenuncia | null>({
    source: this.idDoMentor,
    computation: () => null,
  });
  protected readonly recado = recadoDaDenuncia;

  protected readonly suaPagina = computed(() => this.pagina()?.suaPagina ?? false);
  protected readonly perfil = computed(() => this.pagina()?.perfil ?? null);
  protected readonly duvidas = computed(() => this.pagina()?.duvidas ?? []);
  /** Os temas do "Pergunte-me sobre": na própria página, os que o mentor acabou de salvar. */
  protected readonly temas = computed(() =>
    this.suaPagina()
      ? (this.comunidade.meuPerfil()?.temas ?? this.perfil()?.temas ?? [])
      : (this.perfil()?.temas ?? []),
  );
  /** Pergunta-se sobre uma aula a que a pessoa pode assistir. */
  protected readonly comAula = computed(() =>
    this.conteudos().filter((t) => disponivel(t) && !t.bloqueado && aulasDe(t).length > 0),
  );
  protected readonly podePerguntar = computed(
    () =>
      !!this.pagina()?.responde &&
      !this.suaPagina() &&
      this.perguntas.podeEscrever() &&
      this.comAula().length > 0,
  );
  protected readonly comunidadeNaPagina = computed(() => {
    const p = this.perfil();
    return p && (this.suaPagina() || p.conversas.length || p.respostas.length) ? p : null;
  });

  // ——— As mensagens ———

  private readonly codigo = computed(() => this.perfil()?.membro.codigo ?? null);
  private readonly situacao = situacaoDaPessoa(() => (this.suaPagina() ? null : this.codigo()));
  /** O código para onde a mensagem vai (nulo: ele não ligou as mensagens, ou ainda não se sabe). */
  protected readonly paraMandar = computed(() =>
    this.mensagens.disponivel() && recebeMensagens(this.situacao()) ? this.codigo() : null,
  );
  protected readonly bloqueando = signal(false);
  /** Bloquear de fato (a janela de confirmação chama). */
  protected readonly bloquear = () => this.mensagens.bloquear(this.codigo() ?? '', true);

  // ——— O "Sobre" ———

  /** A bio completa em parágrafos (sem ela, a mini bio). */
  protected readonly paragrafos = computed(() => {
    const m = this.m();
    const texto = (m?.bio || m?.miniBio || '').trim();
    return texto
      ? texto
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [];
  });

  protected readonly links = computed<Link[]>(() => {
    const m = this.m();
    if (!m) return [];
    const links: Link[] = [];
    if (m.linkedin) links.push({ rotulo: 'LinkedIn', url: m.linkedin, icone: 'linkedin' });
    if (m.instagram) links.push({ rotulo: 'Instagram', url: m.instagram, icone: 'instagram' });
    if (m.site) links.push({ rotulo: siteSemProtocolo(m.site), url: m.site, icone: 'globo' });
    return links;
  });

  protected readonly temSobre = computed(
    () => this.paragrafos().length > 0 || this.links().length > 0,
  );

  // ——— O índice ———

  /** Só as partes que têm o que mostrar. */
  protected readonly partes = computed<ParteDaPagina[]>(() => {
    const p = this.comunidadeNaPagina();
    const partes: (ParteDaPagina | null)[] = [
      this.conteudos().length
        ? { id: 'conteudos', nome: 'Conteúdos', total: this.conteudos().length }
        : null,
      this.duvidas().length
        ? { id: 'duvidas', nome: 'Dúvidas', total: this.duvidas().length }
        : null,
      p
        ? {
            id: 'comunidade',
            nome: 'Comunidade',
            total: p.conversas.length + p.respostas.length || null,
          }
        : null,
      this.temSobre() ? { id: 'sobre', nome: 'Sobre', total: null } : null,
    ];
    return partes.filter((x) => x !== null);
  });

  // ——— As janelas ———

  protected readonly manter = MANTER_ROLAGEM;
  protected readonly abrirPerguntar = { ...MANTER_ROLAGEM, abriuPerguntar: true };
  protected readonly perguntando = computed(() => this.podePerguntar() && !!this.perguntarNaUrl());
  protected readonly editando = computed(
    () => this.suaPagina() && this.comunidade.podeEscrever() && !!this.editarNaUrl(),
  );
  protected readonly menuAberto = signal(false);
  protected readonly denunciando = signal(false);
  /** O ⋯, com o bloquear e o denunciar: todo líder, mesmo antes de aceitar as regras da comunidade. */
  protected readonly podeDenunciar = computed(
    () => !!this.perfil() && !this.suaPagina() && this.comunidade.podeDenunciar(),
  );
  /** Denunciar de fato (a janela da denúncia chama). */
  protected readonly enviarDenuncia = (motivo: MotivoDaDenuncia, nota: string) =>
    this.comunidade.denunciar('perfil', this.perfil()?.membro.codigo ?? '', motivo, nota);
  protected readonly anuncio = signal('');

  constructor() {
    const navegacao = this.router.currentNavigation();
    const ancora = this.rota.snapshot.fragment;
    this.volta.set(!!navegacao?.previousNavigation && ancora === 'comunidade');

    void this.comunidade.carregar();

    // As dúvidas e a comunidade, de novo a cada mentor. A parte pedida no endereço (#duvidas, #comunidade) só existe
    // depois da leitura: na chegada, a página desce até ela (voltando, a rolagem de antes já foi devolvida).
    let descerAte = navegacao?.trigger === 'popstate' ? null : ancora;
    let primeira = true;
    effect(() => {
      const id = this.idDoMentor();
      if (!id) return;
      if (!primeira) {
        descerAte = null;
        untracked(() => this.volta.set(false));
      }
      primeira = false;
      untracked(() =>
        this.ler(id).then(() => {
          const alvo = descerAte;
          descerAte = null;
          if (alvo && scrollY < 8)
            afterNextRender(
              () => document.getElementById(alvo)?.scrollIntoView({ block: 'start' }),
              { injector: this.injetor },
            );
        }),
      );
    });

    // Quem veio da comunidade: o mentor entra nos "Recentes" da busca dela.
    effect(() => {
      const membro = this.perfil()?.membro;
      if (membro && this.volta() && !this.suaPagina())
        untracked(() =>
          this.busca.registrarVisto({
            tipo: 'lider',
            id: membro.codigo,
            nome: membro.nome,
            cor: membro.cor,
            foto: membro.foto,
            foco: membro.foco,
          }),
        );
    });

    // O nome mudou no painel (ou o endereço veio só com o id): o endereço passa a ser o de agora.
    effect(() => {
      const m = this.m();
      const parte = this.mentor();
      if (!m) return;
      const certo = rotaDoMentor(m)[1];
      if (parte !== certo) {
        untracked(
          () =>
            void this.router.navigate(rotaDoMentor(m), {
              replaceUrl: true,
              queryParamsHandling: 'preserve',
              preserveFragment: true,
            }),
        );
      }
    });
  }

  /** Lê as dúvidas e a comunidade do mentor. Se não der, a página fica com o catálogo e o "Tentar de novo". */
  protected async ler(id = this.idDoMentor()): Promise<void> {
    if (!id) return;
    this.falhou.set(false);
    try {
      const lida = await this.comunidade.lerMentor(id);
      if (id === this.idDoMentor()) this.pagina.set(lida);
    } catch {
      if (id === this.idDoMentor() && !this.pagina()) this.falhou.set(true);
    }
  }

  protected voltar(): void {
    this.location.back();
  }

  protected perguntar(): void {
    this.abrir('perguntar', this.abrirPerguntar);
  }

  protected editar(): void {
    this.abrir('editar', { ...MANTER_ROLAGEM, abriuEditar: true });
  }

  private abrir(janela: 'perguntar' | 'editar', state: Record<string, unknown>): void {
    void this.router.navigate([], {
      queryParams: { [janela]: 1 },
      queryParamsHandling: 'merge',
      preserveFragment: true,
      state,
    });
  }

  /** Fecha a janela como o voltar do celular; num link direto para ela, só tira o ?perguntar= (ou ?editar=). */
  protected fecharJanela(janela: 'perguntar' | 'editar'): void {
    const veio = this.location.getState() as Record<string, unknown> | null;
    if (veio?.[janela === 'perguntar' ? 'abriuPerguntar' : 'abriuEditar']) this.location.back();
    else
      void this.router.navigate([], {
        queryParams: { [janela]: null },
        queryParamsHandling: 'merge',
        preserveFragment: true,
        replaceUrl: true,
        state: MANTER_ROLAGEM,
      });
  }

  protected salvouOsTemas(): void {
    this.fecharJanela('editar');
    this.anuncio.set('Temas salvos. É assim que os líderes veem você.');
  }

  protected fecharMenuFora(evento: Event): void {
    if (this.menuAberto() && !this.menu()?.nativeElement.contains(evento.target as Node))
      this.menuAberto.set(false);
  }

  protected denunciar(): void {
    this.menuAberto.set(false);
    this.denunciando.set(true);
  }

  protected pedirBloqueio(): void {
    this.menuAberto.set(false);
    this.bloqueando.set(true);
  }

  /** Bloqueou: a comunidade sai da página dele (os conteúdos e as dúvidas das aulas continuam). */
  protected bloqueou(): void {
    const codigo = this.codigo();
    if (codigo) this.comunidade.mudouOBloqueio(codigo);
    this.pagina.update((p) => (p ? { ...p, perfil: null } : p));
    this.mensagens.dizer(
      `Você bloqueou ${this.primeiro()}.${this.mensagens.disponivel() ? ' Para desbloquear, vá em Mensagens, Ajustes.' : ''}`,
    );
    void this.ler();
  }

  protected fechouOBloqueio(): void {
    this.bloqueando.set(false);
    setTimeout(() =>
      (
        this.menu()?.nativeElement.querySelector<HTMLElement>('button') ??
        document.getElementById('pl-mentor-nome')
      )?.focus(),
    );
  }

  /** Fechou a denúncia: desistiu, o foco volta para o ⋯; enviou, vai para o nome (o ⋯ saiu). */
  protected fecharDenuncia(): void {
    this.denunciando.set(false);
    setTimeout(() =>
      (
        this.menu()?.nativeElement.querySelector<HTMLElement>('button') ??
        document.getElementById('pl-mentor-nome')
      )?.focus(),
    );
  }

  /** O perfil dele na comunidade some para você (os conteúdos e as dúvidas das aulas continuam). */
  protected denunciou(motivo: MotivoDaDenuncia): void {
    this.denunciado.set(motivo);
    this.pagina.update((p) => (p ? { ...p, perfil: null } : p));
    this.fecharDenuncia();
    // À vista no pé da tela (e lido pelo leitor de tela): o aviso que fica está lá embaixo, no lugar da comunidade dele.
    this.mensagens.dizer(recadoDaDenuncia('perfil', motivo));
  }
}

/** "https://www.aleprates.com.br/" → "aleprates.com.br": o que se lê no botão do site. */
function siteSemProtocolo(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') || 'Site';
}
