import { Location } from '@angular/common';
import {
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { duracao, nomeDaCategoria, primeiroNome, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { Confirmar } from '../mensagens/confirmar';
import { MandarMensagem, situacaoDaPessoa } from '../mensagens/mandar-mensagem';
import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { PortalEstado } from '../portal-estado';
import { ABRIR_ESCREVER_DE_FORA } from './abrir-escrever';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { SeloDoMentor } from './selo-do-mentor';
import { BuscaNaComunidade } from './busca-na-comunidade';
import { CapaDoConteudo } from './capa-do-conteudo';
import { CampoDeBusca } from './campo-de-busca';
import { CapaDoPerfil } from './capa-do-perfil';
import { ComunidadeDoPortal, falhaDe, PerfilDoLider } from './comunidade-do-portal';
import { contar, fotoGrande, Membro, mesEAno, MOMENTOS, quando } from './dados-da-comunidade';
import { DenunciaDialogo } from './denuncia-dialogo';
import { MotivoDaDenuncia, recadoDaDenuncia } from './motivos-da-denuncia';
import { EditarPerfil } from './editar-perfil';
import { MolduraDaComunidade } from './moldura-da-comunidade';
import { CaminhoDoPerfil, ParaOPerfil } from './para-o-perfil';
import { emOrdem, periodo } from './perfis-da-comunidade';
import { PontoPreso } from './ponto-preso';

/** Quantos itens da atividade aparecem antes do "Ver mais". */
const NA_ATIVIDADE = 3;
/** Quantos colegas a coluna "Mais líderes" sugere. */
const OUTROS = 4;

/** Como está a leitura do perfil. */
type Leitura = 'lendo' | 'pronto' | 'nao-esta' | 'falhou';

/**
 * O perfil de um líder na comunidade (/portal-lider/comunidade/lider/<codigo>), no padrão da roda e dos mentores: a
 * capa de ponta a ponta na cor dele, com a foto (a de 480 px), o nome, a linha do perfil e o momento de
 * liderança (sem empresa: o portal não mostra de onde o líder veio). Embaixo, três colunas alinhadas à capa: à esquerda quem ele é ("Sobre",
 * "Pergunte-me sobre" e a trajetória), no meio a atividade (conversas e respostas) e os certificados que ele escolheu
 * mostrar, e ao lado mais líderes da comunidade. No celular, nessa ordem. No seu perfil, o "Editar perfil" (?editar=1)
 * e quem vê o quê. Tudo de GET /lideres/<codigo>; o perfil que não aparece para você (outra comunidade, saiu, escondido
 * ou denunciado por você) dá "não está disponível". O mentor não tem perfil aqui: o endereço leva à página dele, na parte
 * da comunidade (só o mentor sem conteúdo à mostra, que não tem página, fica com este).
 *
 * No perfil de um colega, o "Mandar mensagem" leva à conversa com ele, e cada tema do "Pergunte-me sobre" abre a
 * mensagem já com o assunto. Quem não está recebendo tem a frase no lugar do botão.
 *
 * Fica de fora, pelas regras do estudo da comunidade: a faixa do diagnóstico, a posição no ranking, o e-mail, o
 * WhatsApp, seguidores e quem visitou o perfil. Todo perfil pode ser denunciado e bloqueado (⋯).
 */
@Component({
  selector: 'app-perfil-pagina',
  imports: [
    RouterLink,
    Icone,
    AvatarDaComunidade,
    SeloDoMentor,
    CampoDeBusca,
    CapaDoConteudo,
    CapaDoPerfil,
    Confirmar,
    DenunciaDialogo,
    EditarPerfil,
    MandarMensagem,
    MolduraDaComunidade,
    ParaOPerfil,
    PontoPreso,
  ],
  templateUrl: './perfil-pagina.html',
  styleUrls: [
    '../jornada/jornada-base.css',
    './comunidade-base.css',
    './estados-da-comunidade.css',
    './perfil-pagina.css',
  ],
  host: {
    '(keydown.escape)': 'menuAberto.set(false)',
    '(document:click)': 'fecharMenuFora($event)',
  },
})
export class PerfilPagina {
  readonly id = input<string>();
  /** ?editar=1: a janela "Editar perfil" aberta (só no seu perfil). */
  readonly editarNaUrl = input<string | undefined>(undefined, { alias: 'editar' });

  protected readonly estado = inject(ComunidadeDoPortal);
  private readonly busca = inject(BuscaNaComunidade);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly portal = inject(PortalEstado);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly caminho = inject(CaminhoDoPerfil);
  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  private readonly documento = inject(DOCUMENT);

  protected readonly fmt = numero;
  protected readonly contar = contar;
  protected readonly quando = quando;
  protected readonly momentos = MOMENTOS;
  protected readonly duracao = duracao;
  protected readonly abrirEditar = { ...MANTER_ROLAGEM, abriuEditar: true };
  protected readonly abrirEscrever = ABRIR_ESCREVER_DE_FORA;
  private readonly anoAtual = new Date().getFullYear();
  protected readonly periodo = (c: Parameters<typeof periodo>[0]) => periodo(c, this.anoAtual);

  // ——— O perfil, do servidor ———

  private readonly lido = signal<PerfilDoLider | null>(null);
  protected readonly leitura = signal<Leitura>('lendo');
  protected readonly falha = signal<string | null>(null);

  /** É o seu perfil (dá para saber antes de ele chegar, pelo endereço). */
  protected readonly eu = computed(() => {
    const voce = this.estado.voce();
    return !!voce && voce.codigo === this.id();
  });
  /** Quem é: no seu perfil, você como está agora (muda na hora ao salvar o Editar perfil). */
  protected readonly membro = computed<Membro | null>(() => {
    const p = this.lido();
    if (!p) return null;
    return this.eu() ? (this.estado.voce() ?? p.membro) : p.membro;
  });
  /** O que o líder escreve no perfil: no seu, o que você acabou de salvar. */
  protected readonly perfil = computed(() => {
    const p = this.lido();
    if (!p) return null;
    const meu = this.eu() ? this.estado.meuPerfil() : null;
    return meu
      ? { sobre: meu.sobre, temas: meu.temas, trajetoria: meu.trajetoria }
      : { sobre: p.sobre, temas: p.temas, trajetoria: p.trajetoria };
  });
  protected readonly primeiro = computed(() => primeiroNome(this.membro()?.nome ?? ''));
  /** "fevereiro de 2026": quando entrou na comunidade. */
  protected readonly desde = computed(() => mesEAno(this.lido()?.desde));
  protected readonly trajetoria = computed(() => emOrdem(this.perfil()?.trajetoria ?? []));
  /** A foto grande da capa (a de 480 px; a sua, a do Meu perfil). */
  protected readonly fotoDaCapa = computed(() => {
    const m = this.membro();
    return m ? fotoGrande(this.estado.fotoDe(m)) : null;
  });

  /** No computador (64rem ou mais), a foto maior. */
  protected readonly largo = signal(false);

  // ——— Certificados ———

  /**
   * Os seus: os conteúdos que você concluiu (e você escolhe se os colegas veem). Os dos colegas: os que eles escolheram
   * mostrar (o servidor manda nulo quando escondem), com a capa do catálogo.
   */
  protected readonly certificados = computed<Titulo[]>(() => {
    if (!this.membro()) return [];
    if (this.eu()) return this.portal.concluidos();
    return (this.lido()?.certificados ?? [])
      .map((c) => this.catalogo.titulo(c.conteudo))
      .filter((t): t is Titulo => !!t);
  });
  protected readonly mostraCertificados = computed(
    () => !this.eu() || (this.estado.meuPerfil()?.mostrarCertificados ?? false),
  );
  protected readonly salvandoCertificados = signal(false);
  protected readonly falhaAoSalvar = signal<string | null>(null);

  protected categoria(t: Titulo): string {
    return nomeDaCategoria(t, this.catalogo.categorias());
  }

  // ——— Atividade ———

  protected readonly atividade = computed(() => {
    const p = this.lido();
    return { conversas: p?.conversas ?? [], respostas: p?.respostas ?? [] };
  });
  /** Volta para "Conversas" e encolhe a lista quando você abre outro perfil. */
  protected readonly aba = linkedSignal<string | undefined, 'conversas' | 'respostas'>({
    source: this.id,
    computation: () => 'conversas',
  });
  protected readonly tudo = linkedSignal<string | undefined, boolean>({
    source: this.id,
    computation: () => false,
  });
  protected readonly conversas = computed(() =>
    this.tudo() ? this.atividade().conversas : this.atividade().conversas.slice(0, NA_ATIVIDADE),
  );
  protected readonly respostas = computed(() =>
    this.tudo() ? this.atividade().respostas : this.atividade().respostas.slice(0, NA_ATIVIDADE),
  );
  protected readonly faltam = computed(() => {
    const a = this.atividade();
    return (this.aba() === 'conversas' ? a.conversas.length : a.respostas.length) - NA_ATIVIDADE;
  });

  /** Mais líderes da comunidade, ao acaso (sem este e sem você). */
  private readonly sugeridos = signal<Membro[]>([]);
  protected readonly outros = computed(() =>
    this.sugeridos()
      .filter((x) => x.codigo !== this.id() && !this.estado.ehVoce(x))
      .slice(0, OUTROS),
  );

  // ——— As mensagens ———

  /** O que dá para fazer com esta pessoa (nulo no seu perfil e enquanto o servidor não responde). */
  protected readonly situacao = situacaoDaPessoa(() =>
    this.lido() && !this.eu() ? this.id() : null,
  );
  protected readonly comMensagens = computed(
    () => !this.eu() && !this.denunciado() && this.mensagens.disponivel(),
  );
  /** Com um pedido à espera (seu ou da pessoa), não dá para perguntar outra coisa. */
  protected readonly pedidoAberto = computed(() => {
    const s = this.situacao()?.situacao;
    return s === 'pedido-enviado' || s === 'pedido-recebido';
  });
  /** Tocar num tema abre a mensagem com o assunto (de quem não está recebendo, os temas só se leem). */
  protected readonly temasAbrem = computed(
    () => this.comMensagens() && !this.pedidoAberto() && this.situacao()?.recebe !== false,
  );

  // ——— Editar, bloquear e denunciar ———

  protected readonly bloqueando = signal(false);
  /** Bloquear de fato (a janela de confirmação chama). */
  protected readonly bloquear = () => this.mensagens.bloquear(this.id() ?? '', true);

  protected readonly editando = computed(
    () => this.eu() && this.estado.podeEscrever() && !!this.editarNaUrl(),
  );
  protected readonly menuAberto = signal(false);
  protected readonly denunciando = signal(false);
  /** Você denunciou este perfil agora há pouco: o ⋯ sai (não dá para denunciar duas vezes). */
  protected readonly denunciado = computed(() => this.estado.denuncia('perfil', this.id()));
  protected readonly recado = recadoDaDenuncia;
  /** Denunciar de fato (a janela da denúncia chama). */
  protected readonly enviarDenuncia = (motivo: MotivoDaDenuncia, nota: string) =>
    this.estado.denunciar('perfil', this.id() ?? '', motivo, nota);
  protected readonly anuncio = signal('');

  constructor() {
    // O perfil (de novo a cada endereço e quando a equipe troca de comunidade) e mais líderes para conhecer.
    effect(() => {
      const codigo = this.id();
      this.estado.versao();
      if (codigo) untracked(() => void this.ler(codigo));
    });
    effect(() => {
      this.estado.versao();
      untracked(() =>
        this.estado.lerSugeridos(OUTROS + 1).then(
          (m) => this.sugeridos.set(m),
          () => this.sugeridos.set([]),
        ),
      );
    });
    // Visitar o perfil de um colega o põe nos "Recentes" da busca da comunidade.
    effect(() => {
      const m = this.lido()?.membro;
      if (m && !this.eu())
        untracked(() =>
          this.busca.registrarVisto({
            tipo: 'lider',
            id: m.codigo,
            nome: m.nome,
            cor: m.cor,
            foto: m.foto,
            foco: m.foco,
          }),
        );
    });
    const consulta = this.documento.defaultView?.matchMedia('(min-width: 64rem)');
    this.largo.set(!!consulta?.matches);
    consulta?.addEventListener('change', (e) => this.largo.set(e.matches));
  }

  protected fecharEditar(): void {
    if ((this.location.getState() as { abriuEditar?: boolean } | null)?.abriuEditar)
      this.location.back();
    else
      this.router.navigate([], {
        queryParams: { editar: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
        state: MANTER_ROLAGEM,
      });
  }

  protected salvou(): void {
    this.fecharEditar();
    this.anuncio.set('Perfil salvo. É assim que os colegas veem você.');
  }

  protected async ler(codigo = this.id()): Promise<void> {
    if (!codigo) return;
    if (this.lido()?.membro.codigo !== codigo) this.lido.set(null);
    this.leitura.set('lendo');
    this.falha.set(null);
    try {
      const p = await this.estado.lerPerfil(codigo);
      if (codigo !== this.id()) return;
      // O mentor tem uma página só (a guarda da rota já leva até ela; aqui, quando a leitura demorou).
      const doMentor = p && this.caminho.doMentor(p.membro);
      if (doMentor) {
        void this.router.navigateByUrl(doMentor, { replaceUrl: true });
        return;
      }
      const bloqueada = p ? null : await this.queVoceBloqueou(codigo);
      if (codigo !== this.id()) return;
      this.bloqueada.set(bloqueada);
      this.lido.set(p);
      this.leitura.set(p ? 'pronto' : 'nao-esta');
    } catch (e) {
      if (codigo !== this.id()) return;
      this.leitura.set('falhou');
      this.falha.set(
        falhaDe(e, 'Não deu para abrir este perfil agora. Confira a internet e tente de novo.'),
      );
    }
  }

  /** Mostra ou esconde os seus certificados dos colegas (guardado no servidor, com o resto do perfil). */
  protected async alternarCertificados(): Promise<void> {
    const meu = this.estado.meuPerfil();
    if (!meu || this.salvandoCertificados()) return;
    const mostrar = !meu.mostrarCertificados;
    this.salvandoCertificados.set(true);
    const falha = await this.estado.salvarPerfil({ ...meu, mostrarCertificados: mostrar });
    this.salvandoCertificados.set(false);
    this.falhaAoSalvar.set(falha);
    if (!falha)
      this.anuncio.set(
        mostrar
          ? 'Seus certificados agora aparecem para os colegas.'
          : 'Seus certificados agora só aparecem para você.',
      );
  }

  protected fecharMenuFora(evento: Event): void {
    if (!this.menuAberto()) return;
    const menu = this.documento.querySelector('.perfil-menu');
    if (!menu?.contains(evento.target as Node)) this.menuAberto.set(false);
  }

  protected denunciar(): void {
    this.menuAberto.set(false);
    this.denunciando.set(true);
  }

  protected pedirBloqueio(): void {
    this.menuAberto.set(false);
    this.bloqueando.set(true);
  }

  /** Quem você bloqueou não aparece mais na comunidade: no lugar do perfil, dá para desbloquear. */
  protected readonly bloqueada = signal<Membro | null>(null);
  protected readonly desbloqueando = signal(false);

  private async queVoceBloqueou(codigo: string): Promise<Membro | null> {
    try {
      const bloqueios = await this.estado.lerBloqueios();
      return bloqueios.find((b) => b.membro.codigo === codigo)?.membro ?? null;
    } catch {
      return null;
    }
  }

  protected async desbloquear(m: Membro): Promise<void> {
    if (this.desbloqueando()) return;
    this.desbloqueando.set(true);
    const falha = await this.mensagens.bloquear(m.codigo, false);
    this.desbloqueando.set(false);
    if (!falha) this.estado.mudouOBloqueio(m.codigo);
    this.mensagens.dizer(falha ?? `Você desbloqueou ${primeiroNome(m.nome)}.`);
  }

  /** Bloqueou: o perfil some para você, então a volta é para o mural. */
  protected async bloqueou(): Promise<void> {
    const [codigo, nome] = [this.id(), this.primeiro()];
    await this.router.navigate(['/portal-lider/comunidade']);
    if (codigo) this.estado.mudouOBloqueio(codigo);
    this.mensagens.dizer(
      `Você bloqueou ${nome}.${this.mensagens.disponivel() ? ' Para desbloquear, vá em Mensagens, Ajustes.' : ''}`,
    );
  }

  protected desistiuDoBloqueio(): void {
    this.bloqueando.set(false);
    setTimeout(() => this.documento.querySelector<HTMLElement>('.perfil-menu .mais')?.focus());
  }

  /** Fechou a denúncia: desistiu, o foco volta para o ⋯; enviou, vai para o nome (o ⋯ saiu). */
  protected fecharDenuncia(): void {
    this.denunciando.set(false);
    setTimeout(() =>
      (
        this.documento.querySelector<HTMLElement>('.perfil-menu .mais') ??
        this.documento.getElementById('perfil-nome')
      )?.focus(),
    );
  }

  protected denunciou(): void {
    this.fecharDenuncia();
    this.anuncio.set(recadoDaDenuncia('perfil', this.denunciado()));
  }
}
