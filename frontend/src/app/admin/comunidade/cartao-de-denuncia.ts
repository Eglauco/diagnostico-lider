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

import { numero, quando } from '../../compartilhado/formatos';
import { falhaDe } from '../../portal/comunidade/falhas-da-comunidade';
import { motivoDe } from '../../portal/comunidade/motivos-da-denuncia';
import { Icone } from '../../portal/icone';
import {
  DecisaoDaDenuncia,
  DenunciaNoPainel,
  naComunidade,
  NOMES_DO_DENUNCIADO,
  PAUSAS,
  porQuantoTempo,
  PrazoDaPausa,
} from './dados-do-painel-da-comunidade';
import { MensagensDenunciadas } from './mensagens-denunciadas';
import { PainelDaComunidade } from './painel-da-comunidade';
import { RelogioDoPrazo } from './relogio-do-prazo';

/** Até onde vai a nota da decisão (a mesma conta do servidor). */
const LIMITE_DA_NOTA = 500;

/**
 * Uma denúncia: o prazo, o motivo que quem denunciou escolheu, o estado (escondido na hora ou visível até a decisão), a
 * comunidade, o trecho e as notas de quem denunciou. "Manter" e "Remover" pedem a confirmação no próprio cartão, com o
 * que acontece e uma nota opcional para o registro; a decisão vai ao servidor e não tem "Desfazer". Nas decididas, o
 * cartão só mostra o que foi decidido.
 *
 * Nas mensagens entre líderes, o texto fica fechado (cada abertura é registrada) e remover quer dizer pausar: a equipe
 * escolhe por quanto tempo a pessoa fica sem trocar mensagens.
 */
@Component({
  selector: 'app-cartao-de-denuncia',
  imports: [Icone, MensagensDenunciadas, RelogioDoPrazo],
  styleUrls: ['../conteudos/conteudos.css', './comunidade.css', './denuncias.css'],
  host: { class: 'block' },
  template: `
    @let d = denuncia();
    <article class="caixa" [attr.aria-labelledby]="'denuncia-' + d.id">
      @if (aberta() && !feita()) {
        <app-relogio-do-prazo
          [prazo]="d.prazo"
          [inicio]="d.recebida"
          [detalhe]="'recebida ' + quando(d.recebida)"
        />
      } @else {
        <p class="detalhes">
          <span
            class="estado"
            [attr.data-tom]="removidaNaTela() && !d.liberadaEm ? 'oculto' : 'mural'"
          >
            <app-icone [nome]="iconeDaDecisao()" [tamanho]="15" /> {{ decisaoNaTela() }}
          </span>
          @if (d.decididaEm) {
            <span
              >Decidida {{ quando(d.decididaEm)
              }}{{ d.decididaPor ? ' por ' + d.decididaPor : '' }}</span
            >
          }
          @if (d.liberadaEm && !restaurada()) {
            <span
              >Liberada {{ quando(d.liberadaEm)
              }}{{ d.liberadaPor ? ' por ' + d.liberadaPor : '' }}</span
            >
          }
        </p>
      }

      <p class="rotulo-motivo">Motivo escolhido por quem denunciou</p>
      <h3 [id]="'denuncia-' + d.id" class="motivo">{{ nomeDoMotivo() }}</h3>

      <p class="detalhes mt-2.5">
        @if (aberta() && !feita()) {
          <span class="estado" [attr.data-tom]="d.ocultoNaHora ? 'oculto' : 'visivel'">
            <app-icone
              [nome]="dasMensagens() ? 'conversa' : d.ocultoNaHora ? 'olho-fechado' : 'olho'"
              [tamanho]="15"
            />
            {{ enquantoNaoDecide() }}
          </span>
        }
        <span>{{
          d.pessoas === 1 ? '1 pessoa denunciou' : numero(d.pessoas) + ' pessoas denunciaram'
        }}</span>
      </p>

      @if (dasMensagens()) {
        <app-mensagens-denunciadas
          [denuncia]="d.id"
          [quantas]="d.mensagens ?? 0"
          [nome]="d.autor.nome"
          [saiu]="saiu()"
        />
      } @else {
        <figure class="trecho">
          <figcaption>{{ legenda() }}</figcaption>
          <blockquote>{{ d.trecho }}</blockquote>
        </figure>
      }

      @if (d.notas.length) {
        <div class="notas">
          <p class="notas-titulo">
            {{
              d.notas.length === 1
                ? 'O que quem denunciou escreveu'
                : 'O que escreveram ao denunciar'
            }}
          </p>
          <ul>
            @for (n of d.notas; track $index) {
              <li>“{{ n }}”</li>
            }
          </ul>
        </div>
      }

      @if (!aberta() && d.notaDaDecisao) {
        <p class="nota">
          <app-icone nome="lapis" [tamanho]="15" /> Nota da decisão: {{ d.notaDaDecisao }}
        </p>
      }

      @if (aberta()) {
        @if (feita(); as f) {
          <div class="feito focavel mt-4" tabindex="-1" [id]="'decidido-' + d.id">
            <p>
              <app-icone class="mt-0.5" nome="ok" [tamanho]="20" />
              <span
                ><strong>{{ resumoDaDecisao(f) }}</strong> Decisão registrada agora, com o seu nome
                e a hora.</span
              >
            </p>
          </div>
        } @else if (confirmando(); as acao) {
          <div
            class="confirmar"
            role="group"
            tabindex="-1"
            [id]="'confirmar-' + d.id"
            [attr.aria-labelledby]="'pergunta-' + d.id"
            (keydown.escape)="cancelar()"
          >
            <p [id]="'pergunta-' + d.id" class="text-[16.5px] leading-snug font-bold">
              {{ nomeDaAcao(acao) }}?
            </p>
            <p class="mt-1.5 text-[15px] leading-snug">{{ consequencia(acao) }}</p>

            @if (acao === 'remover' && escolhePausa()) {
              <fieldset
                class="pausas"
                [attr.aria-describedby]="faltaPausa() ? 'pausa-erro-' + d.id : null"
              >
                <legend class="campo-nota">Por quanto tempo?</legend>
                @for (p of pausas; track p.id) {
                  <label>
                    <input
                      type="radio"
                      [name]="'pausa-' + d.id"
                      [value]="p.id"
                      [checked]="pausa() === p.id"
                      (change)="escolherPausa(p.id)"
                    />
                    <span
                      ><strong>{{ p.nome }}</strong> <small>{{ p.explica }}</small></span
                    >
                  </label>
                }
              </fieldset>
              @if (faltaPausa()) {
                <p [id]="'pausa-erro-' + d.id" class="erro-campo" role="alert">
                  <app-icone nome="alerta" [tamanho]="16" /> Escolha por quanto tempo.
                </p>
              }
            }

            <label class="campo-nota" [for]="'nota-' + d.id">
              Nota da decisão <span class="font-normal text-abeto-2">(opcional)</span>
            </label>
            <textarea
              #nota
              [id]="'nota-' + d.id"
              class="area mt-2"
              rows="2"
              [attr.maxlength]="limite"
              [attr.aria-describedby]="'nota-dica-' + d.id"
              [value]="textoDaNota()"
              (input)="textoDaNota.set(nota.value)"
            ></textarea>
            <p [id]="'nota-dica-' + d.id" class="ajuda mt-1">
              Fica no registro desta decisão. {{ numero(textoDaNota().length) }} de
              {{ numero(limite) }} caracteres.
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
              [id]="'acao-' + d.id + '-manter'"
              (click)="pedir('manter')"
            >
              {{ dasMensagens() ? 'Manter as mensagens' : 'Manter' }}
            </button>
            <button
              type="button"
              class="botao-pequeno"
              [id]="'acao-' + d.id + '-remover'"
              (click)="pedir('remover')"
            >
              {{
                !dasMensagens()
                  ? 'Remover'
                  : saiu()
                    ? 'Remover as mensagens'
                    : 'Pausar as mensagens'
              }}
            </button>
          </div>
        }
      }
    </article>
  `,
})
export class CartaoDeDenuncia {
  readonly denuncia = input.required<DenunciaNoPainel>();
  /** A decisão foi registrada (quem usa atualiza as contagens). */
  readonly decidiu = output<DecisaoDaDenuncia>();

  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly limite = LIMITE_DA_NOTA;

  protected readonly pausas = PAUSAS;

  protected readonly confirmando = signal<DecisaoDaDenuncia | null>(null);
  protected readonly textoDaNota = signal('');
  /** Só nas mensagens: por quanto tempo a pessoa fica sem trocar mensagens. Nada vem escolhido. */
  protected readonly pausa = signal<PrazoDaPausa | null>(null);
  protected readonly faltaPausa = signal(false);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  /** A decisão registrada agora (o cartão fica com a confirmação até a lista ser lida de novo). */
  protected readonly feita = signal<DecisaoDaDenuncia | null>(null);

  private readonly situacao = computed(() => (this.denuncia().situacao ?? '').toLowerCase());
  protected readonly aberta = computed(() => this.situacao() === 'aberta' || !this.situacao());
  protected readonly removida = computed(() => this.situacao() === 'removido');
  /** O estado no topo do cartão: o que acabou de ser decidido aqui, ou o que veio do servidor. */
  protected readonly removidaNaTela = computed(() =>
    this.feita() ? this.feita() === 'remover' : this.removida(),
  );
  /** Removida e desfeita pela contestação de quem escreveu. */
  protected readonly restaurada = computed(() => this.situacao() === 'restaurado');
  protected readonly dasMensagens = computed(() => this.denuncia().tipo === 'mensagens');
  /** A conta denunciada foi excluída (só nas mensagens: as outras denúncias saem com a conta). */
  protected readonly saiu = computed(() => this.dasMensagens() && !this.denuncia().autor.codigo);
  protected readonly escolhePausa = computed(() => this.dasMensagens() && !this.saiu());

  protected readonly decisaoNaTela = computed(() => {
    const removida = this.removidaNaTela();
    if (!this.dasMensagens()) {
      if (removida) return this.g('Removido', 'Removida');
      return this.restaurada()
        ? this.g('Restaurado na revisão', 'Restaurada na revisão')
        : this.g('Mantido', 'Mantida');
    }
    if (this.restaurada()) return 'Pausa desfeita na revisão';
    if (this.denuncia().liberadaEm) return 'Pausa encerrada';
    if (!removida) return 'Mantidas';
    if (this.saiu()) return 'Removidas';
    return `Pausadas ${porQuantoTempo(this.feita() ? this.pausa() : this.denuncia().pausa)}`;
  });
  protected readonly iconeDaDecisao = computed(() => {
    if (this.dasMensagens()) {
      return this.removidaNaTela() && !this.denuncia().liberadaEm ? 'pausa' : 'conversa';
    }
    return this.removidaNaTela() ? 'olho-fechado' : 'olho';
  });
  /** O que acontece com o alvo até a equipe decidir. */
  protected readonly enquantoNaoDecide = computed(() => {
    const naHora = this.denuncia().ocultoNaHora;
    if (this.dasMensagens()) {
      if (this.saiu()) return 'A conta foi excluída';
      return naHora
        ? 'Não começa conversas novas até a decisão'
        : 'Continua conversando até a decisão';
    }
    return naHora
      ? this.g('Escondido de todos até a decisão', 'Escondida de todos até a decisão')
      : 'Visível até a decisão';
  });
  protected readonly nomeDoMotivo = computed(
    () => this.denuncia().motivoNome || motivoDe(this.denuncia().motivo)?.rotulo || 'Outro motivo',
  );
  private readonly tipo = computed(
    () => NOMES_DO_DENUNCIADO[this.denuncia().tipo] ?? NOMES_DO_DENUNCIADO.post,
  );
  /** "O post", "A resposta", "O perfil". */
  protected readonly oQue = computed(
    () => `${this.tipo().feminino ? 'A' : 'O'} ${this.tipo().nome}`,
  );
  protected readonly primeiroNome = computed(() => this.denuncia().autor.nome.split(' ')[0]);
  /** Em cima do trecho: "O post no mural · Marcos"; no perfil, que já é o lugar, "O perfil de Marcos Oliveira". */
  protected readonly legenda = computed(() => {
    const d = this.denuncia();
    return d.tipo === 'perfil'
      ? `O perfil de ${d.autor.nome}`
      : `${this.oQue()} ${d.onde} · ${d.autor.nome}`;
  });

  /** A palavra no gênero do que foi denunciado. */
  protected g(masculino: string, feminino: string): string {
    return this.tipo().feminino ? feminino : masculino;
  }

  /** "Remover o post", "Manter as mensagens", "Pausar as mensagens de Marcos". */
  protected nomeDaAcao(acao: DecisaoDaDenuncia): string {
    if (this.dasMensagens()) {
      if (acao === 'manter') return 'Manter as mensagens';
      return this.saiu() ? 'Remover as mensagens' : `Pausar as mensagens de ${this.primeiroNome()}`;
    }
    return `${acao === 'remover' ? 'Remover' : 'Manter'} ${this.oQue().toLowerCase()}`;
  }

  protected consequencia(acao: DecisaoDaDenuncia): string {
    const d = this.denuncia();
    const onde = naComunidade(d.comunidade);
    if (this.dasMensagens()) {
      const nome = this.primeiroNome();
      if (acao === 'manter') {
        return d.ocultoNaHora && !this.saiu()
          ? `${nome} volta a poder começar conversas novas. As mensagens ficam como estão.`
          : 'As mensagens ficam como estão, e ninguém recebe aviso.';
      }
      if (this.saiu()) {
        return 'As mensagens denunciadas somem também para quem as recebeu. A conta já foi excluída, então não há o que pausar.';
      }
      return `As mensagens denunciadas somem para os dois lados. ${nome} continua lendo as conversas, mas não escreve para ninguém até a pausa acabar. Recebe um aviso no sino, com o motivo, e pode contestar em até 24 horas.`;
    }
    if (acao === 'manter') {
      return d.ocultoNaHora
        ? `${this.oQue()} volta a aparecer para todos ${onde}.`
        : `${this.oQue()} continua ${onde}, como está.`;
    }
    if (d.tipo === 'perfil') {
      return `O perfil de ${this.primeiroNome()} some da busca e da comunidade (as conversas dele continuam). ${this.primeiroNome()} recebe um aviso no sino, com o motivo, e pode contestar em até 24 horas.`;
    }
    return `${this.oQue()} some para todos ${onde}. ${this.primeiroNome()} recebe um aviso no sino, com o motivo, e pode contestar em até 24 horas.`;
  }

  protected resumoDaDecisao(decisao: DecisaoDaDenuncia): string {
    if (this.dasMensagens()) {
      if (decisao === 'manter') return 'As mensagens ficaram como estavam.';
      return this.saiu()
        ? 'Mensagens removidas.'
        : `Mensagens pausadas ${porQuantoTempo(this.pausa())}. O aviso foi para ${this.primeiroNome()}.`;
    }
    if (decisao === 'manter') {
      return `${this.g('Mantido', 'Mantida')}.`;
    }
    return `${this.g('Removido', 'Removida')}. O aviso foi para ${this.primeiroNome()}.`;
  }

  protected escolherPausa(p: PrazoDaPausa): void {
    this.pausa.set(p);
    this.faltaPausa.set(false);
  }

  protected pedir(acao: DecisaoDaDenuncia): void {
    this.falha.set(null);
    this.faltaPausa.set(false);
    this.confirmando.set(acao);
    this.focar(`confirmar-${this.denuncia().id}`);
  }

  protected cancelar(): void {
    if (this.enviando()) return;
    const acao = this.confirmando();
    this.confirmando.set(null);
    this.falha.set(null);
    if (acao) this.focar(`acao-${this.denuncia().id}-${acao}`);
  }

  protected async confirmar(acao: DecisaoDaDenuncia): Promise<void> {
    if (this.enviando()) return;
    if (acao === 'remover' && this.escolhePausa() && !this.pausa()) {
      this.faltaPausa.set(true);
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    try {
      // Sem conta para pausar, o servidor ainda pede um prazo: vale o menor.
      const pausa = this.dasMensagens() && acao === 'remover' ? (this.pausa() ?? '7') : null;
      await this.painel.decidir(this.denuncia().id, acao, this.textoDaNota(), pausa);
      this.feita.set(acao);
      this.confirmando.set(null);
      this.decidiu.emit(acao);
      this.focar(`decidido-${this.denuncia().id}`);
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
