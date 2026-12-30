import { HttpClient } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../api/diagnostico-api';
import { problemaEmail } from '../compartilhado/email';
import { EmailDeContato } from '../compartilhado/email-de-contato';
import { SITE } from '../compartilhado/enderecos';
import { MarcaDaLideranca } from '../compartilhado/marca-da-lideranca';
import { EMAIL_DE_CONTATO } from '../compartilhado/nomes';
import { PLANO_NOS_APPS, PLANOS_NO_AR } from '../compartilhado/planos';

type Passo = 'email' | 'codigo' | 'feito';

/** Quanto esperar para pedir o código de novo (o mesmo do app e do portal). */
const ESPERA_DO_REENVIO = 60;

/** O que sai com a conta (o servidor apaga tudo isso em cascata, V53). */
const O_QUE_SAI = [
  'O progresso nos conteúdos, as avaliações e os certificados (o link de verificação deixa de valer).',
  'Os pontos do ranking, os créditos e os pedidos da Loja, inclusive os que estão em andamento.',
  'O perfil, as conversas e as respostas na comunidade.',
  'As mensagens que você escreveu, que somem também para quem recebeu. O texto fica guardado por 30 dias, só para o caso de uma denúncia.',
  'As conversas com o Suporte e as imagens que você mandou. Ficam só os números de cada atendimento, sem o seu nome.',
  'A foto, o nome, o WhatsApp e os aparelhos conectados.',
  ...(PLANOS_NO_AR
    ? [
        'A assinatura, se você tiver uma: ela é cancelada na hora, sem novas cobranças. Nos primeiros 7 dias, o valor volta inteiro.',
        ...(PLANO_NOS_APPS
          ? [
              'Atenção se você assinou no iPhone: cancele antes, em Ajustes, no seu nome, Assinaturas. A Apple só aceita o pedido da própria pessoa e, sem ele, continua cobrando.',
            ]
          : []),
      ]
    : []),
];

/**
 * Excluir a conta pela web, sem o app (/excluir-conta): o Google Play pede este caminho para quem já apagou o app, e a
 * LGPD também. A conta do app Liderança Adulta é a mesma do Portal do Líder. O e-mail, o código de 6 números que vai
 * para ele e a confirmação; quem não tem conta recebe a mesma resposta (e nenhum código). O Google também pede que a
 * página diga o que sai, o que fica e por quanto tempo: o mesmo da política de privacidade (FICA_DEPOIS_DA_CONTA).
 */
@Component({
  selector: 'app-excluir-conta-pagina',
  imports: [EmailDeContato, FormField, MarcaDaLideranca],
  host: { class: 'mx-auto flex min-h-dvh max-w-xl flex-col px-5 pt-5 pb-12 sm:px-8 sm:pt-8' },
  template: `
    <header class="flex"><app-marca-da-lideranca [altura]="44" /></header>
    <main class="mt-10 flex flex-col gap-8">
      @if (passo() === 'feito') {
        <div class="flex flex-col gap-4">
          <h1 #titulo tabindex="-1" class="display text-[34px] leading-[1.05] font-bold">
            Sua conta foi excluída
          </h1>
          <p class="text-[18px] text-abeto-2">
            Tudo o que estava na conta saiu. A confirmação foi para {{ emailLimpo() }}. Se quiser
            voltar um dia, você pode criar uma conta nova com o mesmo e-mail, começando do zero.
          </p>
          <a [href]="inicio" class="so-no-site botao-secundario mt-2 self-start"
            >Ir para o início</a
          >
        </div>
      } @else {
        <div class="flex flex-col gap-3">
          <p class="rotulo text-abeto-2">Liderança Adulta e Portal do Líder</p>
          <h1 class="display text-[34px] leading-[1.05] font-bold">Excluir a sua conta</h1>
          <p class="text-[17px] text-abeto-2">
            A conta do app Liderança Adulta é a mesma do Portal do Líder. Ela sai de vez, com tudo o
            que está nela, e não dá para desfazer.
          </p>
        </div>

        <section class="rounded-2xl bg-white/70 p-5" aria-labelledby="o-que-sai o-que-fica">
          <h2 id="o-que-sai" class="text-[17px] font-semibold">O que sai junto</h2>
          <ul class="mt-3 flex list-disc flex-col gap-2 pl-5 text-[16px] text-abeto-2">
            @for (item of oQueSai; track item) {
              <li>{{ item }}</li>
            }
          </ul>
          <h2 id="o-que-fica" class="mt-6 text-[17px] font-semibold">O que fica</h2>
          <ul class="mt-3 flex list-disc flex-col gap-2 pl-5 text-[16px] text-abeto-2">
            <li>
              O registro de acesso (a data, a hora e o endereço de internet), por 6 meses, porque a
              lei manda.
            </li>
            <li>
              O diagnóstico de carreira, se você respondeu um, e o registro dos e-mails, porque não
              fazem parte da conta. Escreva para
              <a class="link" [href]="'mailto:' + contato"><app-email-de-contato /></a> e eles
              também saem.
            </li>
            @if (planosNoAr) {
              <li>
                Os registros do que você assinou e pagou, sem o seu nome, porque a lei manda
                guardar.
              </li>
            }
          </ul>
        </section>

        @if (passo() === 'email') {
          <form novalidate class="flex flex-col gap-3" (submit)="enviarCodigo($event)">
            <label for="ec-email" class="text-[15px] font-semibold">E-mail da conta</label>
            <input
              #campoEmail
              id="ec-email"
              type="email"
              inputmode="email"
              autocomplete="email"
              autocapitalize="off"
              spellcheck="false"
              enterkeyhint="send"
              placeholder="nome@empresa.com.br"
              class="campo"
              [formField]="formulario.email"
              [attr.aria-invalid]="!!erroDoEmail()"
              aria-describedby="ec-email-ajuda"
            />
            <p
              id="ec-email-ajuda"
              class="text-[15px]"
              [class.erro]="!!erroDoEmail()"
              aria-live="polite"
            >
              {{
                erroDoEmail() ?? 'Vamos mandar um código de 6 números para confirmar que é você.'
              }}
            </p>
            @if (erro(); as mensagem) {
              <p class="erro text-[15px]" role="alert">{{ mensagem }}</p>
            }
            <button
              type="submit"
              class="botao-primario mt-1"
              [attr.aria-busy]="enviando()"
              [disabled]="enviando()"
            >
              {{ enviando() ? 'Enviando…' : 'Enviar o código' }}
            </button>
          </form>
        } @else {
          <form novalidate class="flex flex-col gap-3" (submit)="excluir($event)">
            <p class="text-[16px] text-abeto-2">
              Se {{ emailLimpo() }} tem conta, o código de 6 números chegou lá. Ele vale por 10
              minutos. Não chegou? Veja também o spam.
            </p>
            <label for="ec-codigo" class="text-[15px] font-semibold">Código do e-mail</label>
            <input
              #campoCodigo
              id="ec-codigo"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              enterkeyhint="done"
              placeholder="000000"
              class="campo tracking-[0.3em] tabular-nums"
              [formField]="formulario.codigo"
              [attr.aria-invalid]="!!erroDoCodigo()"
              aria-describedby="ec-codigo-ajuda"
              (input)="soNumeros($event)"
            />
            <p
              id="ec-codigo-ajuda"
              class="text-[15px]"
              [class.erro]="!!erroDoCodigo()"
              aria-live="polite"
            >
              @if (erroDoCodigo(); as erro) {
                {{ erro }}
              } @else if (faltam() > 0) {
                Dá para pedir outro código em {{ faltam() }} s.
              } @else {
                <button type="button" class="link" (click)="reenviar()">Mandar outro código</button>
              }
            </p>

            <label class="mt-2 flex min-h-12 cursor-pointer items-start gap-3 text-[16px]">
              <input
                type="checkbox"
                class="caixa"
                [formField]="formulario.entendi"
                aria-describedby="ec-entendi-erro"
              />
              <span>Entendi que a conta e tudo o que está nela saem de vez.</span>
            </label>
            @if (erroDoEntendi(); as erro) {
              <p id="ec-entendi-erro" class="erro text-[15px]" aria-live="polite">{{ erro }}</p>
            }

            @if (erro(); as mensagem) {
              <p class="erro text-[15px]" role="alert">{{ mensagem }}</p>
            }
            <button
              type="submit"
              class="botao-perigo mt-1"
              [attr.aria-busy]="enviando()"
              [disabled]="enviando()"
            >
              {{ enviando() ? 'Excluindo…' : 'Excluir a minha conta' }}
            </button>
            <button type="button" class="botao-secundario" (click)="outroEmail()">
              Usar outro e-mail
            </button>
          </form>
        }
      }
    </main>
    <footer class="so-no-site mt-auto pt-12">
      <nav class="flex flex-wrap gap-x-6" aria-label="Rodapé">
        <a class="link do-pe" [href]="site + '/termos'">Termos de uso</a>
        <a class="link do-pe" [href]="site + '/privacidade'">Privacidade e cookies</a>
        <a class="link do-pe" [href]="site + '/suporte'">Suporte</a>
      </nav>
    </footer>
  `,
  styles: `
    .campo {
      min-height: 52px;
      padding: 0 14px;
      border: 1.5px solid var(--color-linha);
      border-radius: 12px;
      background: #fff;
      color: var(--color-abeto);
      font-size: 18px;
    }
    .campo:focus-visible {
      border-color: var(--color-abeto);
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .campo[aria-invalid='true'] {
      border-color: var(--color-travada);
    }
    .erro {
      color: var(--color-travada);
      font-weight: 600;
    }
    .caixa {
      flex: none;
      width: 22px;
      height: 22px;
      margin-top: 1px;
      accent-color: var(--color-travada);
    }
    .link {
      min-height: 44px;
      color: var(--color-abeto);
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .do-pe {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      font-size: 15px;
    }
    .botao-perigo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 58px;
      padding: 0 28px;
      border-radius: 999px;
      background: var(--color-travada);
      color: #fff;
      font-size: 17px;
      font-weight: 600;
      transition:
        transform 160ms var(--ease-mola),
        filter 200ms;
    }
    .botao-perigo:hover {
      filter: brightness(0.92);
    }
    .botao-perigo:active {
      transform: scale(0.98);
    }
    .botao-perigo:disabled,
    .botao-primario:disabled {
      cursor: progress;
      opacity: 0.7;
    }
  `,
})
export class ExcluirContaPagina {
  protected readonly inicio = SITE + '/';
  /** Os Termos, a política e o suporte são do site, em outro endereço (compartilhado/enderecos.ts). */
  protected readonly site = SITE;
  protected readonly contato = EMAIL_DE_CONTATO;
  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly campoEmail = viewChild<ElementRef<HTMLInputElement>>('campoEmail');
  private readonly campoCodigo = viewChild<ElementRef<HTMLInputElement>>('campoCodigo');
  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  protected readonly oQueSai = O_QUE_SAI;
  protected readonly planosNoAr = PLANOS_NO_AR;
  protected readonly passo = signal<Passo>('email');
  protected readonly enviando = signal(false);
  protected readonly tentou = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** O erro que o servidor deu para o código (código errado, vencido…). */
  private readonly erroDoServidor = signal<string | null>(null);
  private readonly enviadoEm = signal(0);
  private readonly agora = signal(0);

  protected readonly modelo = signal({ email: '', codigo: '', entendi: false });
  protected readonly formulario = form(this.modelo, (campo) => {
    validate(campo.email, ({ value }) =>
      value().trim()
        ? (problemaEmail(value()) && { kind: 'email', message: problemaEmail(value())! }) || null
        : { kind: 'obrigatorio', message: 'Digite o e-mail da sua conta.' },
    );
    validate(campo.codigo, ({ value }) =>
      /^\d{6}$/.test(value())
        ? null
        : { kind: 'codigo', message: 'Digite os 6 números do código.' },
    );
    validate(campo.entendi, ({ value }) =>
      value() ? null : { kind: 'entendi', message: 'Marque a caixa para confirmar.' },
    );
  });

  protected readonly emailLimpo = computed(() => this.modelo().email.trim());
  protected readonly erroDoEmail = computed(() =>
    this.tentou() ? (this.formulario.email().errors()[0]?.message ?? null) : null,
  );
  protected readonly erroDoCodigo = computed(
    () =>
      this.erroDoServidor() ??
      (this.tentou() ? (this.formulario.codigo().errors()[0]?.message ?? null) : null),
  );
  protected readonly erroDoEntendi = computed(() =>
    this.tentou() ? (this.formulario.entendi().errors()[0]?.message ?? null) : null,
  );
  protected readonly faltam = computed(() =>
    Math.max(0, ESPERA_DO_REENVIO - Math.floor((this.agora() - this.enviadoEm()) / 1000)),
  );

  constructor() {
    const relogio = setInterval(() => this.agora.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
  }

  protected soNumeros(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const digitos = campo.value.replace(/\D/g, '').slice(0, 6);
    if (digitos !== campo.value) campo.value = digitos;
    this.modelo.update((m) => ({ ...m, codigo: digitos }));
    this.erroDoServidor.set(null);
  }

  protected async enviarCodigo(evento: Event): Promise<void> {
    evento.preventDefault();
    this.tentou.set(true);
    if (this.erroDoEmail()) {
      this.campoEmail()?.nativeElement.focus();
      return;
    }
    if (await this.pedirCodigo()) {
      this.tentou.set(false);
      this.passo.set('codigo');
      afterNextRender(() => this.campoCodigo()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  protected async reenviar(): Promise<void> {
    await this.pedirCodigo();
    afterNextRender(() => this.campoCodigo()?.nativeElement.focus(), { injector: this.injector });
  }

  protected outroEmail(): void {
    this.modelo.update((m) => ({ ...m, codigo: '', entendi: false }));
    this.erro.set(null);
    this.erroDoServidor.set(null);
    this.tentou.set(false);
    this.passo.set('email');
    afterNextRender(() => this.campoEmail()?.nativeElement.focus(), { injector: this.injector });
  }

  protected async excluir(evento: Event): Promise<void> {
    evento.preventDefault();
    this.tentou.set(true);
    this.erro.set(null);
    if (this.erroDoCodigo()) {
      this.campoCodigo()?.nativeElement.focus();
      return;
    }
    if (this.erroDoEntendi()) return;
    this.enviando.set(true);
    try {
      await firstValueFrom(
        this.http.post('/api/portal/excluir-conta', {
          email: this.emailLimpo(),
          codigo: this.modelo().codigo,
        }),
      );
      this.passo.set('feito');
      afterNextRender(() => this.titulo()?.nativeElement.focus(), { injector: this.injector });
    } catch (e) {
      const problema = problemaDe(e);
      const mensagem = problema.detail ?? 'Algo deu errado. Tente de novo.';
      if (/c[oó]digo/i.test(mensagem)) {
        this.erroDoServidor.set(mensagem);
        this.campoCodigo()?.nativeElement.focus();
      } else {
        this.erro.set(mensagem);
      }
    } finally {
      this.enviando.set(false);
    }
  }

  /** Pede o código de exclusão. A resposta é a mesma com ou sem conta: só quem tem conta recebe. */
  private async pedirCodigo(): Promise<boolean> {
    this.enviando.set(true);
    this.erro.set(null);
    try {
      await firstValueFrom(
        this.http.post('/api/portal/codigo', { email: this.emailLimpo(), finalidade: 'EXCLUSAO' }),
      );
      this.enviadoEm.set(Date.now());
      this.agora.set(Date.now());
      return true;
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Algo deu errado. Tente de novo.');
      return false;
    } finally {
      this.enviando.set(false);
    }
  }
}
