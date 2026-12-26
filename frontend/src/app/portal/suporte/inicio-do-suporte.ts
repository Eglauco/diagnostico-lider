import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { arquivoSolto } from '../../compartilhado/reduzir-imagem';
import { semMovimento } from '../../compartilhado/util';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { aulaDoEndereco } from './aula-do-endereco';
import { EscreverAoSuporte } from './escrever-ao-suporte';
import { HorarioDeAgora } from './horario-de-agora';
import { DesenhoDoAssunto } from './icone-do-assunto';
import { PeDoSuporte } from './pe-do-suporte';
import { aparelho } from './regras-do-suporte';
import { RostoDaEquipe } from './rosto-da-equipe';
import { CAMINHO, type Envio, SuporteDoPortal } from './suporte-do-portal';
import type { Assunto, ContextoDoPedido } from './tipos-do-suporte';

/**
 * O começo de um atendimento, já com cara de conversa: quem está do outro lado, um toque para dizer o assunto, as respostas que
 * costumam resolver e o campo sempre à vista. O que vai junto para a equipe entender aparece antes, e a pessoa pode tirar.
 */
@Component({
  selector: 'app-inicio-do-suporte',
  imports: [
    Icone,
    RouterLink,
    RostoDaEquipe,
    HorarioDeAgora,
    DesenhoDoAssunto,
    EscreverAoSuporte,
    PeDoSuporte,
  ],
  host: { '(drop)': 'soltou($event)' },
  templateUrl: './inicio-do-suporte.html',
  styleUrls: ['../mensagens/mensagens-base.css', './inicio-do-suporte.css'],
})
export class InicioDoSuporte {
  protected readonly suporte = inject(SuporteDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly router = inject(Router);
  private readonly injetor = inject(Injector);
  private readonly navegador = inject(DOCUMENT).defaultView!.navigator;
  private readonly tituloDasDicas = viewChild<ElementRef<HTMLElement>>('tituloDasDicas');
  private readonly escolhido = viewChild<ElementRef<HTMLElement>>('escolhido');
  private readonly assuntos = viewChild<ElementRef<HTMLElement>>('assuntos');
  private readonly campo = viewChild(EscreverAoSuporte);
  private readonly deNovo = viewChild<ElementRef<HTMLElement>>('deNovo');
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  readonly uma = input(false);
  readonly sobre = output();

  protected readonly caminho = CAMINHO;
  protected readonly nome = computed(() => this.conta.primeiroNome());
  protected readonly assunto = computed(
    () => this.suporte.inicio()?.assuntos.find((s) => s.id === this.suporte.assunto()) ?? null,
  );
  protected readonly comContexto = signal(true);
  /** Um atendimento que encerrou e ela ainda não viu: "Como foi?". */
  protected readonly porVer = computed(() => {
    const a = this.suporte.atual();
    return a && !a.aberto() ? a : null;
  });

  /** De onde ela veio com uma pergunta pronta: ?sobre=video&conteudo=…&aula=…&em=134. */
  private readonly veio = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  private readonly daAula = computed(() => aulaDoEndereco(this.veio(), this.catalogo));
  protected readonly vaiJunto = computed(() =>
    [this.daAula()?.texto ?? this.suporte.onde, aparelho(this.navegador)]
      .filter(Boolean)
      .join(' · '),
  );

  constructor() {
    // O assunto que veio no endereço já chega escolhido, uma vez.
    let escolheu: string | null = null;
    effect(() => {
      const sobre = this.veio().get('sobre');
      const i = this.suporte.inicio();
      if (!sobre || !i || sobre === escolheu) return;
      escolheu = sobre;
      const s = i.assuntos.find((a) => a.icone === sobre);
      if (s) untracked(() => this.suporte.assunto.set(s.id));
    });
  }

  protected escolher(s: Assunto): void {
    this.suporte.assunto.set(s.id);
    // O botão tocado some: a tela sobe até a escolha, e o foco segue para o que apareceu no lugar.
    afterNextRender(
      () => {
        const dicas = this.tituloDasDicas()?.nativeElement;
        if (dicas) dicas.focus({ preventScroll: true });
        else this.campo()?.focar();
        this.escolhido()?.nativeElement.scrollIntoView({
          block: 'start',
          behavior: semMovimento() ? 'auto' : 'smooth',
        });
      },
      { injector: this.injetor },
    );
  }

  protected trocar(): void {
    const era = this.suporte.inicio()?.assuntos.findIndex((s) => s.id === this.suporte.assunto());
    this.suporte.assunto.set(null);
    // O foco volta para o assunto que estava escolhido.
    afterNextRender(
      () => this.assuntos()?.nativeElement.querySelectorAll('button')[era ?? 0]?.focus(),
      { injector: this.injetor },
    );
  }

  /** O botão sai da tela enquanto tenta. Se não deu, o foco volta para ele; se deu, vai para o título. */
  protected async tentar(): Promise<void> {
    await this.suporte.tentarOInicio();
    afterNextRender(
      () => (this.deNovo() ?? this.titulo())?.nativeElement.focus({ preventScroll: true }),
      { injector: this.injetor },
    );
  }

  protected soltou(e: DragEvent): void {
    const arquivo = arquivoSolto(e.dataTransfer);
    if (arquivo) void this.campo()?.porImagem(arquivo);
  }

  protected abrir(link: string): void {
    void this.router.navigateByUrl(link);
  }

  protected comecar(envio: Envio): void {
    const aula = this.daAula();
    const contexto: ContextoDoPedido | null = this.comContexto()
      ? {
          onde: aula ? null : this.suporte.onde,
          conteudo: aula?.conteudo,
          aula: aula?.aula,
          segundos: aula?.segundos,
          aparelho: aparelho(this.navegador),
        }
      : null;
    this.suporte.comecar(envio, this.assunto()?.id ?? null, contexto);
    this.suporte.assunto.set(null);
  }
}
