import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  inject,
  Injector,
  input,
  output,
  signal,
} from '@angular/core';

import { quando } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { SeloTeste } from '../selos';
import {
  ContestacaoNoPainel,
  DecisaoDaContestacao,
  naComunidade,
  nomeDoAutor,
  porQuantoTempo,
} from './dados-do-painel-da-comunidade';
import { MensagensDenunciadas } from './mensagens-denunciadas';
import { PainelDaComunidade } from './painel-da-comunidade';
import { RelogioDoPrazo } from './relogio-do-prazo';

/** A decisão contestada em texto (se o servidor mandar só a situação, ela vira uma frase). */
function textoDaDecisao(decisao: string): string {
  const d = (decisao ?? '').trim();
  if (!d || /^remov(ido|er)$/i.test(d)) return 'Removido pela moderação';
  return d;
}

/**
 * Uma contestação: quem teve algo removido pediu, em até 30 dias, para rever a decisão, e a equipe responde em até 24
 * horas. "Restaurar" e "Manter removido" pedem a confirmação no próprio cartão, com o que o autor fica sabendo; a decisão
 * vai ao servidor. Nas mensagens entre líderes, o que se contesta é a pausa.
 */
@Component({
  selector: 'app-cartao-de-contestacao',
  imports: [Icone, MensagensDenunciadas, RelogioDoPrazo, SeloTeste],
  styleUrls: ['../conteudos/conteudos.css', './comunidade.css', './denuncias.css'],
  host: { class: 'block' },
  template: `
    @let c = contestacao();
    <article class="caixa" [attr.aria-labelledby]="'contestacao-' + c.id">
      <app-relogio-do-prazo
        [prazo]="c.prazo"
        [inicio]="c.recebida"
        [detalhe]="'recebida ' + quando(c.recebida)"
      />

      <p class="rotulo-motivo">Decisão contestada</p>
      <h3 [id]="'contestacao-' + c.id" class="motivo">{{ decisao() }}</h3>
      <p class="detalhes mt-2.5">
        @if (c.teste) {
          <app-selo-teste />
        }
        @if (suspensa()) {
          <span class="estado" data-tom="oculto">
            <app-icone nome="bloquear" [tamanho]="15" /> Conta suspensa
          </span>
        }
        <span>{{ autor() }}</span>
        @if (c.motivoNome) {
          <span>Motivo: {{ c.motivoNome }}</span>
        }
      </p>

      @if (dasMensagens()) {
        <app-mensagens-denunciadas
          [denuncia]="c.denuncia"
          [quantas]="c.mensagens ?? 0"
          [nome]="autor()"
        />
      } @else {
        <figure class="trecho">
          <figcaption>O que estava escrito</figcaption>
          <blockquote>{{ c.trecho }}</blockquote>
        </figure>
      }
      <figure class="trecho">
        <figcaption>O que {{ primeiroNome() }} escreveu ao contestar</figcaption>
        <blockquote>“{{ c.argumento }}”</blockquote>
      </figure>

      @if (feita(); as f) {
        <div class="feito focavel mt-4" tabindex="-1" [id]="'contestacao-decidida-' + c.id">
          <p>
            <app-icone class="mt-0.5" nome="ok" [tamanho]="20" />
            <span>
              <strong>{{
                f !== 'restaurar'
                  ? 'Decisão mantida.'
                  : dasMensagens()
                    ? 'Pausa encerrada.'
                    : 'Restaurado.'
              }}</strong>
              {{ depois(f) }} Decisão registrada agora.
            </span>
          </p>
        </div>
      } @else if (confirmando(); as acao) {
        <div
          class="confirmar"
          role="group"
          tabindex="-1"
          [id]="'confirmar-contestacao-' + c.id"
          [attr.aria-labelledby]="'pergunta-contestacao-' + c.id"
          (keydown.escape)="cancelar()"
        >
          <p [id]="'pergunta-contestacao-' + c.id" class="text-[16.5px] leading-snug font-bold">
            {{ nomeDaAcao(acao) }}?
          </p>
          <p class="mt-1.5 text-[15px] leading-snug">
            @if (acao === 'restaurar' && suspensa()) {
              A decisão é desfeita, mas nada volta enquanto a conta de {{ primeiroNome() }} estiver
              suspensa. Quem denunciou recebe um aviso no sino.
            } @else if (acao === 'restaurar' && dasMensagens()) {
              {{ primeiroNome() }} volta a conversar agora. As mensagens denunciadas continuam
              removidas. {{ primeiroNome() }} e quem denunciou recebem um aviso no sino.
            } @else if (acao === 'restaurar') {
              O que foi removido volta a aparecer para todos {{ ondeFica() }}.
              {{ primeiroNome() }} e quem denunciou recebem um aviso no sino.
            } @else if (suspensa()) {
              Nada muda. {{ primeiroNome() }} só vê o aviso se a suspensão da conta for desfeita.
            } @else {
              Nada muda. {{ primeiroNome() }} recebe um aviso no sino de que a decisão foi mantida.
            }
          </p>
          @if (falha(); as f) {
            <p class="erro-campo" role="alert">
              <app-icone nome="alerta" [tamanho]="16" /> {{ f }}
            </p>
          }
          <div class="botoes">
            <button
              type="button"
              class="botao-primario"
              [attr.aria-busy]="enviando() || null"
              (click)="confirmar(acao)"
            >
              {{ enviando() ? 'Registrando…' : nomeDaAcao(acao) }}
            </button>
            <button type="button" class="botao-secundario" (click)="cancelar()">Cancelar</button>
          </div>
        </div>
      } @else {
        <div class="acoes">
          <button
            type="button"
            class="botao-pequeno"
            [id]="'contestacao-' + c.id + '-restaurar'"
            (click)="pedir('restaurar')"
          >
            {{ nomeDaAcao('restaurar') }}
          </button>
          <button
            type="button"
            class="botao-pequeno"
            [id]="'contestacao-' + c.id + '-manter'"
            (click)="pedir('manter')"
          >
            {{ nomeDaAcao('manter') }}
          </button>
        </div>
      }
    </article>
  `,
})
export class CartaoDeContestacao {
  readonly contestacao = input.required<ContestacaoNoPainel>();
  /** A decisão foi registrada (quem usa atualiza as contagens). */
  readonly decidiu = output<DecisaoDaContestacao>();

  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly quando = quando;
  protected readonly confirmando = signal<DecisaoDaContestacao | null>(null);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly feita = signal<DecisaoDaContestacao | null>(null);

  protected readonly dasMensagens = computed(() => this.contestacao().tipo === 'mensagens');
  protected readonly decisao = computed(() => {
    const c = this.contestacao();
    return this.dasMensagens()
      ? `Mensagens pausadas ${porQuantoTempo(c.pausa)}`
      : textoDaDecisao(c.decisao);
  });
  protected readonly autor = computed(() => nomeDoAutor(this.contestacao().autor));
  protected readonly primeiroNome = computed(() => this.autor().split(' ')[0]);
  protected readonly suspensa = computed(() => {
    const { autor } = this.contestacao();
    if (!autor || typeof autor === 'string' || !autor.codigo) return false;
    return this.painel.suspensoes().get(autor.codigo) ?? !!autor.suspensa;
  });
  protected readonly ondeFica = computed(() =>
    this.contestacao().tipo === 'pergunta'
      ? 'na aula'
      : naComunidade(this.contestacao().comunidade),
  );

  /** "Restaurar" e "Manter removido"; nas mensagens, "Acabar com a pausa" e "Manter a pausa". */
  protected nomeDaAcao(acao: DecisaoDaContestacao): string {
    if (this.dasMensagens()) return acao === 'restaurar' ? 'Acabar com a pausa' : 'Manter a pausa';
    return acao === 'restaurar' ? 'Restaurar' : 'Manter removido';
  }

  /** Depois de decidir: quem ficou sabendo. Quem está com a conta suspensa não entra para ler o aviso. */
  protected depois(decisao: DecisaoDaContestacao): string {
    if (!this.suspensa()) return `O aviso foi para ${this.primeiroNome()}.`;
    return decisao === 'restaurar' ? 'Vale quando a suspensão da conta for desfeita.' : '';
  }

  protected pedir(acao: DecisaoDaContestacao): void {
    this.falha.set(null);
    this.confirmando.set(acao);
    this.focar(`confirmar-contestacao-${this.contestacao().id}`);
  }

  protected cancelar(): void {
    if (this.enviando()) return;
    const acao = this.confirmando();
    this.confirmando.set(null);
    this.falha.set(null);
    if (acao) this.focar(`contestacao-${this.contestacao().id}-${acao}`);
  }

  protected async confirmar(acao: DecisaoDaContestacao): Promise<void> {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.falha.set(null);
    try {
      await this.painel.decidirContestacao(this.contestacao().id, acao);
      this.feita.set(acao);
      this.confirmando.set(null);
      this.decidiu.emit(acao);
      this.focar(`contestacao-decidida-${this.contestacao().id}`);
    } catch (e) {
      this.falha.set(
        falhaDe(e, 'Não deu para registrar a decisão. Confira a internet e tente de novo.'),
      );
    } finally {
      this.enviando.set(false);
    }
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus(), {
      injector: this.injector,
    });
  }
}
