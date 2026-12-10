import { afterNextRender, Component, computed, DOCUMENT, ElementRef, inject, Injector, input, output, signal, viewChild } from '@angular/core';

import { Curva, PontoGrupo } from '../compartilhado/curva';
import { FAIXAS } from '../compartilhado/faixas';
import { posicaoDaFoto, veuDaFoto } from '../compartilhado/foto-fundo';
import { Marca } from '../compartilhado/marca';
import { MarcaEmpresaCabecalho } from '../compartilhado/marca-empresa';
import { fotoDoTopo, MarcaEmpresa } from '../compartilhado/tema-marca';
import { armazenamento, vibrar } from '../compartilhado/util';
import { FluxoDeAcesso, ModoDeAcesso, SENHA_MINIMA } from '../portal/conta/fluxo-de-acesso';
import { GestorRh, SessaoRh } from './rh-api';
import { VitrineRh } from './vitrine-rh';

const ULTIMO_EMAIL = 'rh:email';

/** Um grupo ilustrativo na curva da abertura (não são dados de ninguém): índice e quantos líderes. */
const GRUPO_ILUSTRATIVO: PontoGrupo[] = [
  [25, 1],
  [35, 3],
  [45, 5],
  [55, 8],
  [65, 6],
  [75, 4],
  [85, 2],
].map(([indice, quantidade]) => ({
  indice,
  quantidade,
  cor: indice < 40 ? FAIXAS['TRAVADA'].cor : indice < 70 ? FAIXAS['PLATO'].cor : FAIXAS['ASCENSAO'].cor,
}));

/**
 * A entrada do Portal do Gestor: o e-mail e a senha da conta, a mesma do Portal do Líder (quem entra
 * aqui já entra lá). No primeiro acesso, o gestor cria a senha com um código de 6 números que chega
 * no e-mail; no "Esqueci a senha", troca do mesmo jeito. O código preenche sozinho no iPhone (Mail) e
 * no Android (teclado).
 */
@Component({
  selector: 'app-entrar-rh',
  imports: [Marca, MarcaEmpresaCabecalho, Curva, VitrineRh],
  host: { class: 'block' },
  styles: `
    .casa {
      display: grid;
      place-items: center;
      height: 64px;
      border-radius: 16px;
      background: #fff;
      box-shadow: inset 0 0 0 1.5px var(--color-linha);
      font-family: var(--font-display);
      font-size: 30px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--color-abeto);
      transition: box-shadow 180ms, transform 160ms var(--ease-mola);
    }
    .casa-cheia {
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
    }
    .casa-atual {
      box-shadow: inset 0 0 0 2.5px var(--color-acao), 0 8px 20px -14px var(--color-acao);
    }
    .casa-atual::after {
      content: '';
      width: 2px;
      height: 28px;
      border-radius: 2px;
      background: var(--color-brasa);
      animation: piscar 1.1s steps(1) infinite;
    }
    .casa-cheia.casa-atual::after {
      display: none;
    }
    .erro .casa {
      box-shadow: inset 0 0 0 2px var(--color-travada);
      animation: tremer 360ms var(--ease-mola);
    }
    @keyframes piscar {
      50% { opacity: 0; }
    }
  `,
  template: `
    <!--
      Celular: uma coluna. Computador: como a entrada do administrador, a vitrine da empresa ocupa a
      metade esquerda de ponta a ponta (com a foto da empresa, quando há) e a entrada fica à direita.
    -->
    <div class="lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
    <!-- A entrada vem primeiro no código (é o que a pessoa veio fazer) e, no computador, fica parada no meio da tela. -->
    <div class="lg:sticky lg:top-0 lg:flex lg:h-dvh lg:items-center lg:justify-center lg:self-start lg:overflow-y-auto lg:px-10 lg:py-8">
    <div class="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-5 sm:px-8 sm:pt-8 lg:min-h-0 lg:max-w-[27rem] lg:px-0 lg:pt-0">
      @let inicio = modo() === 'entrar';
      <!-- No celular, a foto da empresa numa faixa no alto, com a marca por cima (só na entrada). -->
      @if (inicio && faixa(); as foto) {
        <div class="capa-celular relative -mx-5 -mt-5 h-[clamp(184px,30dvh,250px)] overflow-hidden rounded-b-[28px] text-white sm:-mx-8 sm:-mt-8 lg:hidden">
          <img class="foto absolute inset-0 size-full object-cover" [src]="foto.url" alt="" [style.object-position]="posicao(foto)" decoding="async" fetchpriority="high" />
          <i class="absolute inset-0" [style.background]="veuCelular" aria-hidden="true"></i>
          <div class="absolute inset-x-5 bottom-5 flex min-w-0 items-center gap-3 sm:inset-x-8">
            <span class="grid h-12 min-w-12 shrink-0 place-items-center rounded-2xl bg-white px-2.5 shadow-lg">
              @if (marca()!.logo; as logo) {
                <img [src]="logo.url" class="block h-8 w-auto max-w-[140px] object-contain" alt="" />
              } @else {
                <span class="display text-[17px] font-bold text-acao">{{ marca()!.sigla }}</span>
              }
            </span>
            <span class="display min-w-0 text-[20px] leading-tight font-bold [text-shadow:0_1px_12px_rgb(0_0_0/0.25)]">{{ marca()!.nome }}</span>
          </div>
        </div>
      }
      <header class="flex min-h-12 items-center" [class]="inicio ? (faixa() ? 'hidden' : 'lg:hidden') : 'lg:mb-6'">
        @if (!inicio) {
          <button type="button" class="-ml-3 inline-flex min-h-12 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold text-abeto-2 hover:text-abeto" (click)="voltar()">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
            {{ f.etapa() === 'codigo' ? 'Voltar' : 'Voltar para entrar' }}
          </button>
        } @else if (marca(); as m) {
          <!-- Pelo link da empresa (/portal-gestor/demo): a marca dela, como no link dos líderes. -->
          <app-marca-empresa class="min-w-0" [empresa]="m" />
        } @else {
          <app-marca />
        }
      </header>

      <section class="flex-1 lg:flex-none lg:pt-0" [class]="inicio ? (faixa() ? 'pt-2' : 'pt-8') : 'pt-6'" aria-labelledby="titulo-rh">
        @if (inicio) {
          <!-- Sem foto, a curva ilustra a página no celular (com foto, a faixa no alto já faz isso). -->
          @if (!faixa()) {
            <figure class="surgir -mx-2 rounded-[28px] bg-white/70 px-2 pt-6 ring-1 ring-linha/70 lg:hidden" style="--i: 0" aria-hidden="true">
              <app-curva modo="grupo" [pontos]="ilustracao" />
            </figure>
          }
          <p class="rotulo surgir mt-8 text-brasa-escura lg:mt-0" style="--i: 1">Portal do Gestor</p>
          <h1 id="titulo-rh" class="display surgir mt-2 text-[36px] leading-[1.02] font-bold sm:text-[42px] lg:text-[clamp(34px,2.9vw,44px)]" style="--i: 2">
            @if (marca(); as m) {
              Acompanhe os líderes da {{ m.nome }}
            } @else {
              Acompanhe a avaliação dos seus líderes
            }
          </h1>
          <p class="surgir mt-4 text-[17px] leading-snug text-abeto-2" style="--i: 3">
            Entre com o seu e-mail e a sua senha. A mesma conta abre o Portal do Líder.
          </p>
        } @else if (f.etapa() === 'dados') {
          <p class="rotulo surgir text-brasa-escura" style="--i: 0">{{ modo() === 'criar' ? 'Primeiro acesso' : 'Esqueci a senha' }}</p>
          <h1 id="titulo-rh" class="display surgir mt-2 text-[36px] leading-[1.02] font-bold" style="--i: 1">
            {{ modo() === 'criar' ? 'Crie a sua senha' : 'Trocar a senha' }}
          </h1>
          <p class="surgir mt-4 text-[17px] leading-snug text-abeto-2" style="--i: 2">
            @if (modo() === 'criar') {
              Use o e-mail em que você recebe os avisos da avaliação: mandamos um código para confirmar que é você.
              Com a mesma senha, você também entra no Portal do Líder.
            } @else {
              Digite o seu e-mail. Mandamos um código para você escolher uma senha nova.
            }
          </p>
        } @else {
          <p class="rotulo surgir text-brasa-escura" style="--i: 0">Confira o seu e-mail</p>
          <h1 id="titulo-rh" class="display surgir mt-2 text-[36px] leading-[1.02] font-bold" style="--i: 1">
            {{ modo() === 'criar' ? 'Digite o código' : 'Escolha a senha nova' }}
          </h1>
          <p class="surgir mt-4 text-[17px] leading-snug text-abeto-2" style="--i: 2">
            Se <strong class="font-semibold break-all text-abeto">{{ f.email().trim() }}</strong>
            {{ modo() === 'criar' ? 'acompanha alguma avaliação' : 'tem uma conta' }}, o código de 6 números chega em instantes.
            Ele vale por 10 minutos.
          </p>
        }

        <form class="surgir mt-8 lg:mt-9" style="--i: 4" novalidate (submit)="$event.preventDefault(); f.enviar()">
          <div class="space-y-6">
            @if (f.etapa() === 'dados') {
              @if (modo() === 'criar') {
                <div>
                  <label for="rh-nome" class="block text-[15px] font-semibold">Seu nome</label>
                  <input
                    id="rh-nome"
                    class="entrada-grande text-[22px]!"
                    type="text"
                    autocomplete="name"
                    autocapitalize="words"
                    enterkeyhint="next"
                    maxlength="120"
                    [value]="f.nome()"
                    (input)="f.digitouNome($any($event.target).value)"
                    [attr.aria-invalid]="!!f.errosDosCampos().nome"
                    [attr.aria-describedby]="f.errosDosCampos().nome ? 'rh-nome-erro' : null"
                  />
                  @if (f.errosDosCampos().nome; as m) {
                    <p id="rh-nome-erro" class="aparecer mt-2 text-[14px] font-medium text-travada">{{ m }}</p>
                  }
                </div>
              }
              <div>
                <label for="rh-email" class="block text-[15px] font-semibold">Seu e-mail de trabalho</label>
                <input
                  id="rh-email"
                  class="entrada-grande text-[22px]!"
                  type="email"
                  inputmode="email"
                  autocomplete="username"
                  autocapitalize="off"
                  spellcheck="false"
                  [attr.enterkeyhint]="modo() === 'senha' ? 'send' : 'next'"
                  maxlength="254"
                  placeholder="nome@empresa.com.br"
                  [value]="f.email()"
                  (input)="f.digitouEmail($any($event.target).value)"
                  [attr.aria-invalid]="!!f.errosDosCampos().email"
                  [attr.aria-describedby]="f.errosDosCampos().email ? 'rh-email-erro' : null"
                />
                @if (f.errosDosCampos().email; as m) {
                  <p id="rh-email-erro" class="aparecer mt-2 text-[14px] font-medium text-travada">{{ m }}</p>
                }
              </div>
            } @else {
              <!-- O e-mail vai junto, escondido, para o gerenciador de senhas guardar a senha nova na conta certa. -->
              <input hidden type="email" autocomplete="username" [value]="f.email().trim()" />
              <!-- Sem limite de tamanho no campo: colar "672 997" (ou o assunto do e-mail) chega inteiro, e o fluxo deixa só os 6 números. -->
              <div class="relative" [class.erro]="f.erroNoCodigo()" (click)="campoCodigo.focus()">
                <input
                  #campoCodigo
                  id="rh-codigo"
                  class="absolute inset-0 z-10 h-full w-full cursor-text text-[16px] opacity-0"
                  type="text"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  pattern="[0-9]*"
                  [attr.enterkeyhint]="modo() === 'criar' ? 'go' : 'next'"
                  aria-label="Código de 6 números"
                  [attr.aria-invalid]="f.erroNoCodigo()"
                  [attr.aria-describedby]="f.erro() ? 'rh-erro' : null"
                  [value]="f.codigo()"
                  (input)="f.digitouCodigo(campoCodigo)"
                  (focus)="f.focadoNoCodigo.set(true)"
                  (blur)="f.focadoNoCodigo.set(false)"
                />
                <div class="grid grid-cols-6 gap-2" aria-hidden="true">
                  @for (i of casas; track i) {
                    <span class="casa" [class.casa-cheia]="!!f.codigo()[i]" [class.casa-atual]="f.focadoNoCodigo() && i === f.casaAtual()">{{ f.codigo()[i] ?? '' }}</span>
                  }
                </div>
              </div>
            }

            @if (f.pedeSenha()) {
              <div>
                <label for="rh-senha" class="block text-[15px] font-semibold">
                  {{ modo() === 'entrar' ? 'Sua senha' : modo() === 'criar' ? 'Crie uma senha' : 'Senha nova' }}
                </label>
                <div class="relative">
                  <input
                    id="rh-senha"
                    class="entrada-grande pr-14 text-[22px]!"
                    [type]="f.mostrarSenha() ? 'text' : 'password'"
                    [attr.autocomplete]="modo() === 'entrar' ? 'current-password' : 'new-password'"
                    autocapitalize="off"
                    spellcheck="false"
                    [attr.enterkeyhint]="modo() === 'criar' ? 'next' : 'go'"
                    maxlength="128"
                    [attr.minlength]="modo() === 'entrar' ? null : senhaMinima"
                    [value]="f.senha()"
                    (input)="f.digitouSenha($any($event.target).value)"
                    [attr.aria-invalid]="!!f.errosDosCampos().senha"
                    [attr.aria-describedby]="f.errosDosCampos().senha ? 'rh-senha-erro' : modo() === 'entrar' ? null : 'rh-senha-dica'"
                  />
                  <button
                    type="button"
                    class="absolute right-0 bottom-1 grid size-12 place-items-center rounded-full text-abeto-2 hover:bg-white/70 hover:text-abeto"
                    aria-label="Mostrar a senha"
                    aria-controls="rh-senha"
                    [attr.aria-pressed]="f.mostrarSenha()"
                    (click)="f.mostrarSenha.set(!f.mostrarSenha())"
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                      <path d="M2.8 12s3.4-6.3 9.2-6.3 9.2 6.3 9.2 6.3-3.4 6.3-9.2 6.3S2.8 12 2.8 12z" stroke-linejoin="round" />
                      <circle cx="12" cy="12" r="2.7" />
                      @if (f.mostrarSenha()) {
                        <path d="M4.5 4.5l15 15" stroke-linecap="round" />
                      }
                    </svg>
                  </button>
                </div>
                @if (f.errosDosCampos().senha; as m) {
                  <p id="rh-senha-erro" class="aparecer mt-2 text-[14px] font-medium text-travada">{{ m }}</p>
                } @else if (modo() !== 'entrar') {
                  <p id="rh-senha-dica" class="mt-2 text-[14px] text-abeto-2">Pelo menos {{ senhaMinima }} caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar.</p>
                }
              </div>
            }
          </div>

          @if (f.erro(); as e) {
            <div id="rh-erro" class="aparecer mt-6 rounded-2xl bg-white px-4 py-3 text-[15px] leading-snug ring-1 ring-travada/40" role="alert">
              <p class="font-medium text-travada">{{ e }}</p>
              @if (f.jaTemConta()) {
                <button type="button" class="inline-flex min-h-12 lg:min-h-11 items-center font-semibold text-abeto underline decoration-linha underline-offset-4 hover:decoration-abeto" (click)="irPara('entrar')">
                  Entrar com este e-mail
                </button>
              }
            </div>
          }

          <button type="submit" class="botao-primario mt-7 w-full" [attr.aria-busy]="f.enviando()" [disabled]="f.enviando()">
            @if (f.enviando()) {
              <span class="size-5 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true"></span>
              <span>{{ f.botao()[1] }}</span>
            } @else {
              <span>{{ f.botao()[0] }}</span>
              <svg class="seta" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            }
          </button>
        </form>

        @if (f.etapa() === 'codigo') {
          <p class="mt-6 text-center text-[15px] text-abeto-2">
            Não chegou? Veja no spam ou
            @if (f.espera() > 0) {
              <span class="whitespace-nowrap tabular-nums">peça outro em {{ f.espera() }}s.</span>
            } @else {
              <button type="button" class="inline-flex min-h-12 items-center font-semibold text-abeto underline decoration-linha underline-offset-4 hover:decoration-abeto" [disabled]="f.enviando()" (click)="f.reenviar()">
                mande de novo
              </button>
            }
          </p>
          @if (modo() === 'senha') {
            <p class="mt-2 text-center text-[14px] text-abeto-2">Ao salvar, os outros aparelhos conectados à sua conta saem dela.</p>
          }
          <p class="sr-only" aria-live="polite">{{ f.anuncio() }}</p>
        } @else if (inicio) {
          <div class="mt-5 flex flex-col items-center text-center text-[15px] text-abeto-2">
            <button type="button" class="inline-flex min-h-12 items-center font-semibold text-abeto underline decoration-linha underline-offset-4 hover:decoration-abeto" (click)="irPara('senha')">
              Esqueci a senha
            </button>
            <p>
              Primeiro acesso?
              <button type="button" class="inline-flex min-h-12 items-center font-semibold text-abeto underline decoration-linha underline-offset-4 hover:decoration-abeto" (click)="irPara('criar')">
                Crie a sua senha
              </button>
            </p>
            <p class="mt-2 max-w-[36ch] text-[14px] leading-snug text-balance">A equipe do painel entra com o e-mail e a senha do painel.</p>
          </div>
        } @else {
          <p class="mt-5 text-center text-[15px] text-abeto-2">
            {{ modo() === 'criar' ? 'Já tem senha?' : 'Lembrou a senha?' }}
            <button type="button" class="inline-flex min-h-12 items-center font-semibold text-abeto underline decoration-linha underline-offset-4 hover:decoration-abeto" (click)="irPara('entrar')">
              Entrar
            </button>
          </p>
        }
      </section>

      <footer class="mt-10 mb-[max(20px,env(safe-area-inset-bottom))] lg:mb-0 flex items-start gap-3 rounded-2xl bg-white/60 px-4 py-3.5 text-[14px] leading-snug text-abeto-2 ring-1 ring-linha/60">
        <svg class="mt-0.5 shrink-0 text-abeto" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke-linecap="round" /></svg>
        <span>Você vê só números do grupo. O resultado e as respostas de cada líder ficam com ele.</span>
      </footer>
    </div>
    </div>

      <!-- No computador, a vitrine à esquerda: a marca e a página que o gestor vai ver. No celular, nada. -->
      <app-vitrine-rh class="hidden min-h-dvh lg:order-first lg:flex" [marca]="marca()" [empresa]="empresa()" />
    </div>
  `,
})
export class EntrarRh {
  private readonly sessao = inject(SessaoRh);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly entrou = output<GestorRh>();
  /** A marca da empresa quando a pessoa chega pelo link dela (/portal-gestor/demo); null: tela neutra. */
  readonly marca = input<MarcaEmpresa | null>(null);
  /** O código dessa empresa (para a vitrine mostrar o endereço dela). */
  readonly empresa = input<string | null>(null);

  protected readonly ilustracao = GRUPO_ILUSTRATIVO;
  protected readonly veuCelular = veuDaFoto('var(--color-abeto)', 'celular');
  protected readonly posicao = posicaoDaFoto;
  /** A faixa do celular: a imagem do topo (ou, sem ela, a foto da entrada). */
  protected readonly faixa = computed(() => fotoDoTopo(this.marca()));
  protected readonly casas = [0, 1, 2, 3, 4, 5];
  protected readonly senhaMinima = SENHA_MINIMA;

  protected readonly modo = signal<ModoDeAcesso>('entrar');
  private readonly campoCodigo = viewChild<ElementRef<HTMLInputElement>>('campoCodigo');
  private gestor: GestorRh | null = null;

  protected readonly f = new FluxoDeAcesso({
    modo: this.modo,
    emailInicial: () => armazenamento.ler<string>(ULTIMO_EMAIL) ?? '',
    prefixo: 'rh',
    campoCodigo: () => this.campoCodigo()?.nativeElement,
    entrar: (email, senha) => this.entrarNoPainel(email, senha),
    // Criou a conta ou trocou a senha: entra no painel com ela (e o painel registra a entrada).
    depoisDaConta: (email, senha) => this.entrarNoPainel(email, senha),
    entrou: (email) => {
      armazenamento.gravar(ULTIMO_EMAIL, email);
      vibrar();
      if (this.gestor) this.entrou.emit(this.gestor);
    },
  });

  /** Troca entre entrar, criar a senha e trocar a senha, levando o e-mail digitado. */
  protected irPara(modo: ModoDeAcesso): void {
    this.modo.set(modo);
    this.documento.defaultView?.scrollTo({ top: 0 });
    if (modo === 'entrar') return;
    afterNextRender(() => this.documento.getElementById(modo === 'criar' ? 'rh-nome' : 'rh-email')?.focus(), { injector: this.injector });
  }

  protected voltar(): void {
    if (this.f.etapa() === 'codigo') this.f.voltar();
    else this.irPara('entrar');
  }

  private async entrarNoPainel(email: string, senha: string): Promise<void> {
    this.gestor = await this.sessao.entrarComSenha(email, senha);
  }
}
