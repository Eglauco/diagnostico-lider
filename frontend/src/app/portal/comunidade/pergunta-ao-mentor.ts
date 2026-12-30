import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { pontoDoVideo } from '../../compartilhado/fila-de-perguntas';
import { numero } from '../../compartilhado/formatos';
import { iniciais } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { quando } from './dados-da-comunidade';
import { MenuDaPergunta } from './menu-da-pergunta';
import { recadoDaDenuncia } from './motivos-da-denuncia';
import {
  LIMITE_DA_PERGUNTA,
  PerguntaAoMentor,
  PERGUNTAS_POR_CONVERSA,
  PerguntasDoPortal,
  QuemVeONome,
  RespostaDaAula,
} from './perguntas-do-portal';
import { EscolhaDoNome } from './quem-ve-o-nome';
import { ParaOPerfil } from './para-o-perfil';

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const DIA_MES_E_ANO = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** Quando a resposta saiu, para "respondeu hoje", "respondeu ontem" e "respondeu em 8 de dezembro". */
export function diaDaResposta(iso: string, agora: number = Date.now()): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  const hoje = new Date(agora);
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  const dias = dia(hoje) - dia(data);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return `em ${data.getFullYear() === hoje.getFullYear() ? DIA_E_MES.format(data) : DIA_MES_E_ANO.format(data)}`;
}

/** A linha do alto da sua pergunta: quem pode ver que ela é sua. */
const SUA: Record<QuemVeONome, string> = {
  NINGUEM: 'Sua pergunta · sem o seu nome',
  MENTOR: 'Sua pergunta · só o mentor vê o nome',
  TODOS: 'Sua pergunta · com o seu nome',
};

/**
 * Uma pergunta da aula com a conversa inteira: o texto, o ponto do vídeo, o "Eu também" de quem tem a mesma dúvida, a
 * resposta assinada (o mentor, com a foto, ou a equipe) com o "Resolveu minha dúvida", e o que veio no "Perguntar de
 * novo". Na sua: quem vê o seu nome (dá para mudar), "Excluir" enquanto não há resposta e "Perguntar de novo" depois dela (nas
 * antigas à equipe, "Falar com o Suporte"). Quem pergunta é quem assiste: se a aula é do plano pago e a pessoa não o tem mais, o
 * "Perguntar de novo" leva à tela dele. Na dos outros, o ⋯ com o "Denunciar": a pergunta some para quem denunciou, e o aviso
 * fica no lugar.
 * O nome de quem perguntou só aparece quando a pessoa escolheu mostrar a todos.
 */
@Component({
  selector: 'app-pergunta-ao-mentor',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    Icone,
    AvatarDaComunidade,
    EscolhaDoNome,
    MenuDaPergunta,
    ParaOPerfil,
  ],
  host: { '[class.minha]': 'minha()' },
  styleUrl: './pergunta-ao-mentor.css',
  template: `
    @let p = pergunta();
    @if (minha()) {
      <p class="sua">
        <app-icone [nome]="p.quemVeONome === 'TODOS' ? 'pessoa' : 'cadeado'" [tamanho]="16" />
        <span>{{
          p.particular
            ? p.para === 'MENTOR'
              ? 'Sua pergunta ao mentor · só vocês veem'
              : 'Sua pergunta à equipe · só vocês veem'
            : sua[p.quemVeONome ?? 'NINGUEM']
        }}</span>
        @if (!p.particular && perguntas.podeEscrever()) {
          <button
            type="button"
            class="mudar"
            [attr.aria-expanded]="mudandoNome()"
            aria-label="Mudar quem vê o seu nome"
            (click)="mudandoNome.set(!mudandoNome())"
          >
            {{ mudandoNome() ? 'Fechar' : 'Mudar' }}
          </button>
        }
      </p>
      @if (mudandoNome()) {
        <div class="nome-aberto">
          <app-quem-ve-o-nome
            [grupo]="'quem-ve-' + p.id"
            [escolha]="quemVe()"
            [parado]="salvandoNome()"
            (escolhaChange)="mudarNome($event)"
          />
        </div>
      }
    } @else if (autor(); as a) {
      <a class="autor" [routerLink]="a | paraOPerfil">
        <app-avatar-da-comunidade
          [nome]="a.nome"
          [cor]="a.cor"
          [foto]="a.foto"
          [foco]="a.foco"
          [tamanho]="28"
        />
        <span>{{ a.nome }}</span>
      </a>
    }

    @for (v of conversa(); track v.id; let primeira = $first, ultima = $last) {
      <div [class.vez]="!primeira">
        @if (denuncia(v.id); as motivo) {
          <p class="oculta" role="status" tabindex="-1" [attr.data-denunciada]="v.id">
            <app-icone nome="olho-fechado" [tamanho]="20" />
            <span>{{ recado('pergunta', motivo) }}</span>
          </p>
        } @else {
          @if (!primeira) {
            <p class="vez-titulo">{{ minha() ? 'Você perguntou de novo' : 'Perguntou de novo' }}</p>
          }
          <p class="texto">{{ v.texto }}</p>
          <div class="acoes">
            @if (comPontoNoVideo() && v.noVideo !== null) {
              <button type="button" class="pilula" (click)="irPara.emit(v.noVideo)">
                <span
                  ><app-icone nome="play" [tamanho]="14" /><span class="sr-only"
                    >Ver no vídeo, </span
                  >aos {{ ponto(v.noVideo) }}</span
                >
              </button>
            }
            <span class="quando">{{ quando(v.criadoEm) }}</span>
            @if (!minha()) {
              <div class="do-fim">
                @if (primeira) {
                  <button
                    type="button"
                    class="pilula"
                    [attr.aria-pressed]="perguntas.podeEscrever() && !suaAula() ? v.marquei : null"
                    [disabled]="!perguntas.podeEscrever() || suaAula()"
                    (click)="marcar()"
                  >
                    <span>
                      <app-icone [nome]="v.marquei ? 'ok' : 'mais'" [tamanho]="16" />Eu também
                      @if (v.euTambem) {
                        <b>{{ numero(v.euTambem) }}</b>
                      }
                    </span>
                  </button>
                }
                @if (perguntas.podeEscrever()) {
                  <app-menu-da-pergunta [pergunta]="v.id" (denunciou)="denunciou(v.id)" />
                }
              </div>
            } @else if (!v.resposta && perguntas.podeEscrever() && !confirmando()) {
              <button type="button" class="pilula excluir" (click)="pedirExclusao()">
                <span><app-icone nome="lixeira" [tamanho]="16" />Excluir</span>
              </button>
            }
          </div>
          @if (confirmando() && !v.resposta) {
            <div class="confirmar" role="group" [attr.aria-labelledby]="'pam-confirmar-' + v.id">
              <p [id]="'pam-confirmar-' + v.id" class="confirmar-texto">
                Excluir a sua pergunta?
                {{ p.particular ? 'Ela some daqui' : 'Ela some desta aula' }} e não dá para
                desfazer.
              </p>
              <div class="botoes">
                <button
                  type="button"
                  class="botao perigo"
                  [attr.aria-disabled]="excluindo() || null"
                  (click)="excluir(v.id)"
                >
                  {{ excluindo() ? 'Excluindo…' : 'Excluir a pergunta' }}
                </button>
                <button type="button" class="botao" (click)="cancelar()">Manter</button>
              </div>
            </div>
          }
          @if (v.resposta; as r) {
            <ng-container
              [ngTemplateOutlet]="resposta"
              [ngTemplateOutletContext]="{ $implicit: r, ultima }"
            />
          } @else {
            <p class="fila">
              <app-icone nome="relogio" [tamanho]="16" /><span>{{ espera(v) }}</span>
            </p>
          }
        }
      </div>
    }

    @if (falha(); as f) {
      <p class="falha" role="alert"><app-icone nome="alerta" [tamanho]="16" />{{ f }}</p>
    }

    @if (escrevendo()) {
      <form class="de-novo" novalidate (submit)="enviarDeNovo($event)">
        <label [for]="'de-novo-' + p.id">O que ainda ficou em dúvida?</label>
        <textarea
          #campo
          [id]="'de-novo-' + p.id"
          rows="3"
          autocapitalize="sentences"
          [attr.maxlength]="limite"
          [attr.aria-describedby]="'de-novo-conta-' + p.id"
          [value]="texto()"
          (input)="texto.set(campo.value)"
        ></textarea>
        <p class="contador" [id]="'de-novo-conta-' + p.id">
          {{ texto().length }} de {{ limite }}<span class="sr-only"> caracteres</span>
        </p>
        <div class="botoes">
          <button type="submit" class="botao verde" [attr.aria-disabled]="enviando() || null">
            {{ enviando() ? 'Enviando…' : 'Enviar' }}
          </button>
          <button type="button" class="botao" (click)="desistir()">Cancelar</button>
        </div>
      </form>
    }

    <ng-template #resposta let-r let-ultima="ultima">
      <div class="resposta">
        <div class="quem">
          <span class="rosto" aria-hidden="true">
            @if (r.autor.foto) {
              <img
                [src]="r.autor.foto"
                alt=""
                loading="lazy"
                [style.object-position]="r.autor.foco"
              />
            } @else if (r.autor.tipo === 'MENTOR') {
              {{ letras(r.autor.nome) }}
            } @else {
              <app-icone nome="pessoas" [tamanho]="20" />
            }
          </span>
          <p>
            <b>{{ r.autor.nome }}</b>
            <span
              >{{ r.autor.tipo === 'MENTOR' ? 'Mentor · respondeu' : 'Respondeu' }}
              {{ diaDaResposta(r.respondidaEm) }}</span
            >
          </p>
        </div>
        <p class="texto-resposta">{{ r.texto }}</p>
        <div class="sob-resposta">
          @if (!respostaMinha(r)) {
            <button
              type="button"
              class="pilula"
              [attr.aria-pressed]="perguntas.podeEscrever() && !suaAula() ? r.marquei : null"
              [disabled]="!perguntas.podeEscrever() || suaAula()"
              (click)="resolveu(r)"
            >
              <span>
                <app-icone [nome]="r.marquei ? 'ok' : 'polegar'" [tamanho]="16" />Resolveu minha
                dúvida
                @if (r.resolveu) {
                  <b>{{ numero(r.resolveu) }}</b>
                }
              </span>
            </button>
          }
          @if (ultima && comAEquipe()) {
            <a class="pilula" routerLink="/portal-lider/suporte">
              <span><app-icone nome="suporte" [tamanho]="16" />Falar com o Suporte</span>
            </a>
          } @else if (ultima && podeContinuar() && fechou()) {
            <a
              class="pilula do-plano"
              [routerLink]="planos.tela()"
              [queryParams]="{ conteudo: conteudo() }"
            >
              <span
                ><app-icone nome="cadeado" [tamanho]="16" />Perguntar de novo<span class="sr-only"
                  >, faz parte do {{ planos.plano()?.pago }}</span
                ></span
              >
            </a>
          } @else if (ultima && podeContinuar() && !escrevendo()) {
            <button type="button" class="pilula continuar" (click)="escreverDeNovo()">
              <span><app-icone nome="conversa" [tamanho]="16" />Perguntar de novo</span>
            </button>
          }
        </div>
      </div>
    </ng-template>
  `,
})
export class CartaoDaPergunta {
  readonly pergunta = input.required<PerguntaAoMentor>();
  /** Um mentor do conteúdo entra na plataforma; sem isso, quem responde é a equipe. */
  readonly mentorResponde = input(true);
  /** Quem ensina o conteúdo vê as contagens, sem marcar nada na própria aula. */
  readonly suaAula = input(false);
  /** O conteúdo da aula (nulo: a pergunta não é sobre uma). */
  readonly conteudo = input<string | null>(null);
  /** Mostra o "aos 02:14" que leva o vídeo até ali (só onde há um vídeo para levar). */
  readonly comPontoNoVideo = input(true);
  /** O ponto do vídeo, em segundos, quando a pessoa toca no "aos 02:14". */
  readonly irPara = output<number>();
  /** Você excluiu a sua pergunta (ela já saiu da lista). */
  readonly excluiu = output<void>();

  protected readonly perguntas = inject(PerguntasDoPortal);
  protected readonly planos = inject(PlanosDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly comunidade = inject(ComunidadeDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly diaDaResposta = diaDaResposta;
  protected readonly quando = quando;
  protected readonly numero = numero;
  protected readonly ponto = pontoDoVideo;
  protected readonly letras = iniciais;
  protected readonly sua = SUA;
  protected readonly limite = LIMITE_DA_PERGUNTA;
  protected readonly recado = recadoDaDenuncia;

  protected readonly minha = computed(() => this.pergunta().sua);
  /** Quem perguntou, se mostra o nome a todos (denunciada, a pergunta some com o nome). */
  protected readonly autor = computed(() => {
    const p = this.pergunta();
    return this.denuncia(p.id) ? null : p.autor;
  });
  /** A primeira pergunta e as do "Perguntar de novo", em ordem. Denunciada, a primeira leva as que a continuam. */
  protected readonly conversa = computed(() => {
    const p = this.pergunta();
    return this.denuncia(p.id) ? [p] : [p, ...p.continuacoes];
  });
  /** Depois da última resposta, só quem perguntou continua a conversa. */
  protected readonly podeContinuar = computed(
    () =>
      this.minha() &&
      this.perguntas.podeEscrever() &&
      this.conversa().length < PERGUNTAS_POR_CONVERSA,
  );

  /** A aula é do plano pago, e a pessoa não o tem. */
  protected readonly fechou = computed(
    () => this.catalogo.titulo(this.conteudo())?.bloqueado === true,
  );

  /** Uma conversa particular com a equipe, de antes do Suporte: é nele que ela continua. */
  protected readonly comAEquipe = computed(
    () => this.minha() && this.pergunta().particular && this.conversa().at(-1)!.para === 'EQUIPE',
  );

  protected readonly mudandoNome = signal(false);
  protected readonly salvandoNome = signal(false);
  protected readonly quemVe = linkedSignal(() => this.pergunta().quemVeONome ?? 'NINGUEM');
  protected readonly confirmando = signal(false);
  protected readonly excluindo = signal(false);
  protected readonly escrevendo = signal(false);
  protected readonly enviando = signal(false);
  protected readonly texto = signal('');
  /** O que deu errado, até a próxima ação. */
  protected readonly falha = signal<string | null>(null);

  /** O motivo com que você denunciou esta pergunta agora há pouco (nulo: não denunciou). */
  protected denuncia(id: string) {
    return this.comunidade.denuncia('pergunta', id);
  }

  /** O aviso já está no lugar da pergunta: ele leva o foco. */
  protected denunciou(id: string): void {
    this.focar(`[data-denunciada="${id}"]`);
  }

  /** A resposta que você mesmo deu, como mentor: não se marca. */
  protected respostaMinha(r: RespostaDaAula): boolean {
    return r.autor.tipo === 'MENTOR' && r.autor.mentor === this.conta.mentor()?.id;
  }

  protected espera(p: PerguntaAoMentor): string {
    if (p.para === 'MENTOR' && this.mentorResponde()) return 'Esperando a resposta do mentor';
    if (p.para === 'EQUIPE' && p.passada) return 'O mentor passou para a equipe responder';
    return 'Esperando a resposta da equipe';
  }

  protected async marcar(): Promise<void> {
    this.falha.set(await this.perguntas.alternarEuTambem(this.pergunta()));
  }

  protected async resolveu(r: RespostaDaAula): Promise<void> {
    this.falha.set(await this.perguntas.alternarResolveu(r));
  }

  protected async mudarNome(quem: QuemVeONome): Promise<void> {
    const antes = this.quemVe();
    this.quemVe.set(quem);
    this.salvandoNome.set(true);
    const falha = await this.perguntas.mostrarNome(this.pergunta().id, quem);
    this.salvandoNome.set(false);
    this.falha.set(falha);
    if (falha) this.quemVe.set(antes);
  }

  protected pedirExclusao(): void {
    this.falha.set(null);
    this.confirmando.set(true);
    this.focar('.confirmar .perigo');
  }

  protected cancelar(): void {
    this.confirmando.set(false);
    this.focar('.excluir');
  }

  protected async excluir(id: string): Promise<void> {
    if (this.excluindo()) return;
    this.excluindo.set(true);
    this.falha.set(null);
    const falha = await this.perguntas.excluir(id);
    this.excluindo.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.confirmando.set(false);
    this.excluiu.emit();
  }

  protected escreverDeNovo(): void {
    this.falha.set(null);
    this.escrevendo.set(true);
    this.focar('.de-novo textarea');
  }

  protected desistir(): void {
    this.escrevendo.set(false);
    this.falha.set(null);
    this.focar('.continuar');
  }

  protected async enviarDeNovo(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.enviando()) return;
    const texto = this.texto().trim();
    if (!texto) {
      this.falha.set('Escreva a sua dúvida antes de enviar.');
      this.focar('.de-novo textarea');
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    const falha = await this.perguntas.deNovo(this.pergunta().id, texto);
    this.enviando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.texto.set('');
    this.escrevendo.set(false);
  }

  private focar(seletor: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(seletor)?.focus(), {
      injector: this.injector,
    });
  }
}
