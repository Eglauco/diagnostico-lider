import { Component, computed, effect, ElementRef, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { semMovimento } from '../../compartilhado/util';
import { primeiroNome, principalDoMentor, rotaDoMentor, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PortalGrade } from '../grade/portal-grade';
import { Icone, NomeDoIcone } from '../icone';
import { MentorMidia } from '../mentor-midia/mentor-midia';
import { PortalEstado } from '../portal-estado';
import { PortalVideo } from '../video/portal-video';
import { TrailersDoMentor } from './mentor-trailers';

interface Link {
  rotulo: string;
  url: string;
  icone: NomeDoIcone;
}

/**
 * A página de um mentor (/mentores/{id}-{nome}): a capa do topo (a enviada no painel; sem ela, uma
 * montada com a foto, ou com as iniciais), com os trailers dos conteúdos dele passando depois do rosto
 * (mentor-trailers.ts), o nome, a especialidade e a frase, o botão de assistir o conteúdo do trailer que
 * passa (só com ele), os conteúdos por categoria (os mais vistos antes) e o "Sobre", com a bio e os links. Um
 * endereço com o nome antigo vira o de agora (vale o id).
 */
@Component({
  selector: 'app-mentor-pagina',
  imports: [RouterLink, Icone, MentorMidia, PortalGrade, PortalVideo],
  templateUrl: './mentor-pagina.html',
  styleUrls: ['../portal-base.css', './paginas.css', './mentor-pagina.css', './mentor-trailers.css', './mentor-sobre.css'],
})
export class MentorPagina {
  /** O fim do endereço: "3-ale-prates". */
  readonly mentor = input<string>();

  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly estado = inject(PortalEstado);
  private readonly sobre = viewChild<ElementRef<HTMLElement>>('sobre');
  private readonly capa = viewChild<ElementRef<HTMLElement>>('capa');

  protected readonly m = computed(() => this.catalogo.mentorDaRota(this.mentor()));
  protected readonly primeiro = computed(() => primeiroNome(this.m()?.nome ?? ''));
  private readonly conteudos = computed(() => {
    const m = this.m();
    return m ? this.catalogo.conteudosDoMentor(m) : [];
  });
  protected readonly contagem = computed(() => (this.conteudos().length === 1 ? '1 conteúdo' : `${this.conteudos().length} conteúdos`));

  /** Os conteúdos dele, uma grade por categoria, na ordem do painel (os mais vistos antes, os em breve no fim). */
  protected readonly grupos = computed(() => {
    const nome = this.primeiro();
    const conteudos = this.conteudos();
    return this.catalogo
      .categorias()
      .map((c) => {
        const itens = conteudos.filter((t) => t.categoria === c.id);
        return { id: c.id, titulo: `${itens.length === 1 ? c.nome : c.plural} com ${nome}`, itens };
      })
      .filter((g) => g.itens.length);
  });

  /** O conteúdo principal dele: o que a pessoa começou; senão, o mais visto. O trailer dele passa primeiro. */
  private readonly principal = computed(() => principalDoMentor(this.conteudos(), this.estado.continuar()));

  /** Os trailers dos conteúdos dele na capa, depois do rosto (o do conteúdo principal primeiro). */
  protected readonly trailers = new TrailersDoMentor({
    conteudos: this.conteudos,
    principal: this.principal,
    mentor: computed(() => this.m()?.id ?? null),
    capa: computed(() => this.capa()?.nativeElement),
  });

  /** O mouse ou o foco do teclado no botão do conteúdo: enquanto a pessoa está nele, ele não troca nem some. */
  protected readonly mouseNoBotao = signal(false);
  protected readonly focoNoBotao = signal(false);

  /**
   * O conteúdo do botão de assistir da capa: o do trailer que aparece nela (sem trailer, sem botão). Com o
   * mouse ou o foco nele, fica o que a pessoa leu, mesmo que o trailer troque ou acabe.
   */
  protected readonly conteudoDoBotao = linkedSignal<{ conteudo: Titulo | null; segurando: boolean }, Titulo | null>({
    source: () => ({ conteudo: this.trailers.conteudoNaCapa(), segurando: this.mouseNoBotao() || this.focoNoBotao() }),
    computation: (agora, antes) => (agora.segurando && antes?.value ? antes.value : agora.conteudo),
  });

  /** O que o botão mostra: o conteúdo da vez ou, enquanto ele fecha, o último. */
  protected readonly conteudoMostrado = linkedSignal<Titulo | null, Titulo | null>({
    source: this.conteudoDoBotao,
    computation: (conteudo, antes) => conteudo ?? antes?.value ?? null,
  });

  private readonly comecados = computed(() => new Set(this.estado.continuar().map((t) => t.id)));

  /** Continuar, no conteúdo que a pessoa começou; senão, Assistir. */
  protected readonly verbo = computed(() => {
    const t = this.conteudoMostrado();
    return t && this.comecados().has(t.id) ? 'Continuar' : 'Assistir';
  });

  /**
   * Os nomes que o botão pode mostrar, todos na mesma célula: ele fica com a largura do maior e não
   * pula (nem empurra o "Sobre") quando o trailer troca.
   */
  protected readonly nomesDoBotao = computed(() => {
    const atual = this.conteudoMostrado();
    const lista = this.trailers.conteudos();
    return atual && !lista.some((t) => t.id === atual.id) ? [...lista, atual] : lista;
  });

  /** A bio completa em parágrafos (sem ela, a mini bio). */
  protected readonly paragrafos = computed(() => {
    const m = this.m();
    const texto = (m?.bio || m?.miniBio || '').trim();
    return texto ? texto.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) : [];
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

  protected readonly temSobre = computed(() => this.paragrafos().length > 0 || this.links().length > 0);

  constructor() {
    // O nome mudou no painel (ou o endereço veio só com o id): o endereço passa a ser o de agora.
    effect(() => {
      const m = this.m();
      const parte = this.mentor();
      if (!m) return;
      const certo = rotaDoMentor(m)[1];
      if (parte !== certo) {
        untracked(() => void this.router.navigate(rotaDoMentor(m), { replaceUrl: true, queryParamsHandling: 'preserve' }));
      }
    });
  }

  /** "Sobre {nome}": rola até a bio e leva o foco para lá (o leitor de tela continua dali). */
  protected irParaSobre(): void {
    const secao = this.sobre()?.nativeElement;
    if (!secao) return;
    secao.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' });
    secao.focus({ preventScroll: true });
  }
}

/** "https://www.aleprates.com.br/" → "aleprates.com.br": o que se lê no botão do site. */
function siteSemProtocolo(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') || 'Site';
}
