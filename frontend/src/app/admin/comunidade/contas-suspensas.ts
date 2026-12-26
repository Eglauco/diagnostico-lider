import {
  afterNextRender,
  Component,
  DOCUMENT,
  effect,
  inject,
  Injector,
  signal,
  untracked,
} from '@angular/core';

import { quando } from '../../compartilhado/formatos';
import { falhaDe, situacaoDe } from '../../portal/comunidade/falhas-da-comunidade';
import { Icone } from '../../portal/icone';
import { SeloTeste } from '../selos';
import { ContaSuspensa } from './dados-do-painel-da-comunidade';
import { PainelDaComunidade } from './painel-da-comunidade';

/**
 * As contas que a equipe suspendeu (GET /api/admin/comunidade/suspensas): por quê, o que a pessoa leu no e-mail, quem decidiu e
 * quando. "Desfazer a suspensão" pede a confirmação no próprio cartão. Uma suspensão pode sair de uma denúncia, de quem foi
 * bloqueado ou das mãos de outra pessoa da equipe: a lista é lida de novo a cada uma.
 */
@Component({
  selector: 'app-contas-suspensas',
  imports: [Icone, SeloTeste],
  styleUrls: ['../conteudos/conteudos.css', './comunidade.css', './denuncias.css'],
  host: { class: 'block' },
  template: `
    <section aria-labelledby="suspensas-titulo">
      <h2
        id="suspensas-titulo"
        tabindex="-1"
        class="bloco-titulo focavel inline-block scroll-mt-24 rounded-md"
      >
        Contas suspensas
      </h2>
      <p class="ajuda mt-1">Não entram no portal nem no app, e o que publicaram fica escondido.</p>

      <div role="status">
        @if (desfeita(); as nome) {
          <div class="feito mt-4">
            <p>
              <app-icone class="mt-0.5" nome="ok" [tamanho]="20" />
              <span
                ><strong>Suspensão desfeita.</strong> {{ nome }} já pode entrar de novo, e o que a
                suspensão escondeu voltou a aparecer.</span
              >
            </p>
          </div>
        }
      </div>

      @if (contas(); as lista) {
        @if (!lista.length) {
          <p class="caixa mt-4 text-center text-[15.5px] text-abeto-2">Nenhuma conta suspensa.</p>
        } @else {
          <ul class="mt-4 grid gap-3">
            @for (c of lista; track c.id) {
              <li class="caixa">
                <h3 class="ficha-nome">{{ c.nome }}</h3>
                <p class="detalhes mt-1">
                  <span class="break-all">{{ c.email }}</span>
                  @if (c.teste) {
                    <app-selo-teste />
                  }
                </p>
                <p class="mt-3 text-[16px] leading-snug font-bold">{{ c.motivoNome }}</p>
                <p class="ajuda">
                  Suspensa {{ quando(c.em).toLowerCase() }}{{ c.por ? ', por ' + c.por : '' }}.
                </p>
                <figure class="trecho">
                  <figcaption>
                    {{ c.teste ? 'A explicação' : 'A explicação que foi no e-mail' }}
                  </figcaption>
                  <blockquote>{{ c.explicacao }}</blockquote>
                </figure>

                @if (desfazendo() === c.id) {
                  <div
                    class="confirmar"
                    role="group"
                    tabindex="-1"
                    [id]="'desfazer-' + c.id"
                    [attr.aria-labelledby]="'pergunta-desfazer-' + c.id"
                    (keydown.escape)="desistir(c)"
                  >
                    <p
                      [id]="'pergunta-desfazer-' + c.id"
                      class="text-[16.5px] leading-snug font-bold"
                    >
                      Desfazer a suspensão de {{ primeiroNome(c) }}?
                    </p>
                    <p class="mt-1.5 text-[15px] leading-snug">
                      {{ primeiroNome(c) }} volta a entrar no portal e no app, com a mesma senha, e
                      o que a suspensão escondeu volta a aparecer.
                      {{ c.teste ? '' : 'Recebe um e-mail avisando.' }} Fica registrado que foi
                      você.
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
                        (click)="desfazer(c)"
                      >
                        {{ enviando() ? 'Desfazendo…' : 'Desfazer a suspensão' }}
                      </button>
                      <button type="button" class="botao-secundario" (click)="desistir(c)">
                        Cancelar
                      </button>
                    </div>
                  </div>
                } @else {
                  <div class="acoes">
                    <button
                      type="button"
                      class="botao-pequeno"
                      [id]="'pedir-desfazer-' + c.id"
                      [attr.aria-label]="'Desfazer a suspensão de ' + c.nome"
                      (click)="pedir(c)"
                    >
                      Desfazer a suspensão
                    </button>
                  </div>
                }
              </li>
            }
          </ul>
        }
      } @else if (erro(); as e) {
        <div class="caixa mt-4" role="alert">
          <p class="text-[16px] font-semibold">{{ e }}</p>
          <button type="button" class="botao-pequeno mt-3" (click)="ler()">Tentar de novo</button>
        </div>
      } @else {
        <p class="ajuda mt-4" role="status">Carregando…</p>
      }
    </section>
  `,
})
export class ContasSuspensas {
  private readonly painel = inject(PainelDaComunidade);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly quando = quando;
  protected readonly contas = signal<ContaSuspensa[] | null>(null);
  protected readonly erro = signal<string | null>(null);
  /** De qual conta é a pergunta "Desfazer a suspensão de…?" aberta (o id da suspensão). */
  protected readonly desfazendo = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  /** O nome de quem acabou de voltar. */
  protected readonly desfeita = signal<string | null>(null);
  private leitura = 0;

  constructor() {
    effect(() => {
      this.painel.suspensoes();
      untracked(() => void this.ler());
    });
  }

  protected primeiroNome(c: ContaSuspensa): string {
    return c.nome.split(' ')[0];
  }

  protected async ler(): Promise<void> {
    const minha = ++this.leitura;
    this.erro.set(null);
    try {
      const lista = await this.painel.suspensas();
      if (minha !== this.leitura) return;
      this.contas.set(lista);
    } catch (e) {
      if (minha !== this.leitura) return;
      // Sem a lista de antes: ela não teria quem acabou de ser suspenso.
      this.contas.set(null);
      this.erro.set(
        falhaDe(
          e,
          'Não deu para carregar as contas suspensas. Confira a internet e tente de novo.',
        ),
      );
    }
  }

  protected pedir(c: ContaSuspensa): void {
    this.falha.set(null);
    this.desfeita.set(null);
    this.desfazendo.set(c.id);
    this.focar(`desfazer-${c.id}`);
  }

  protected desistir(c: ContaSuspensa): void {
    if (this.enviando()) return;
    this.desfazendo.set(null);
    this.focar(`pedir-desfazer-${c.id}`);
  }

  protected async desfazer(c: ContaSuspensa): Promise<void> {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.falha.set(null);
    try {
      await this.painel.desfazerSuspensao(c);
      this.voltou(c);
    } catch (e) {
      if (situacaoDe(e) === 409) {
        // Outra pessoa da equipe desfez antes: o resultado é o mesmo.
        this.painel.mudouASuspensao(c.codigo, false);
        this.voltou(c);
        return;
      }
      this.falha.set(
        falhaDe(e, 'Não deu para desfazer a suspensão. Confira a internet e tente de novo.'),
      );
    } finally {
      this.enviando.set(false);
    }
  }

  /** A conta sai da lista na hora, e o foco vai para o título: o botão que a pessoa usou sumiu. */
  private voltou(c: ContaSuspensa): void {
    this.desfazendo.set(null);
    this.contas.update((l) => (l ?? []).filter((x) => x.id !== c.id));
    this.desfeita.set(this.primeiroNome(c));
    this.focar('suspensas-titulo');
  }

  private focar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus({ preventScroll: true }), {
      injector: this.injector,
    });
  }
}
