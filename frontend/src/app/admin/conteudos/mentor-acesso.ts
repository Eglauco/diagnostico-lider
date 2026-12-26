import { Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { problemaEmail } from '../../compartilhado/email';
import { numero, quando } from '../../compartilhado/formatos';
import { CampoSenha } from '../acesso/campo-senha';
import { gerarSenha, SENHA_MINIMA } from '../acesso/senha-sugerida';
import { AcessoDoMentor, ConteudosApi, MentorResumo, PedidoDeAcesso } from './conteudos-api';

type Situacao = AcessoDoMentor['situacao'];
type Campo = 'email' | 'senha';

const SEM_ACESSO: AcessoDoMentor = {
  situacao: 'SEM_ACESSO',
  email: null,
  conta: null,
  ultimoAcesso: null,
  esperando: 0,
};

/** A etiqueta da situação, na lista e no cadastro. */
export const ETIQUETAS_DO_ACESSO: Record<Situacao, { texto: string; classe: string }> = {
  SEM_ACESSO: { texto: 'Sem acesso', classe: 'bg-nevoa text-abeto-2' },
  ATIVO: { texto: 'Com acesso', classe: 'bg-ascensao-suave text-[#17714A]' },
  SEM_CONTA: { texto: 'Falta a senha', classe: 'bg-[#FFF3DC] text-[#7A4D00]' },
  DESATIVADO: { texto: 'Acesso desativado', classe: 'bg-travada-suave text-[#A52B40]' },
};

/** O que a equipe precisa saber (e entregar) depois de salvar. senha: só quando a do cadastro é a que vale. */
interface Entrega {
  tipo: 'senha' | 'email' | 'lider' | 'equipe';
  email: string;
  senha: string | null;
}

/**
 * O acesso do mentor ao portal e ao aplicativo, dentro do cadastro dele: o e-mail e a senha com que entra. Salva junto com
 * o resto (o botão é o do cadastro); só desativar e reativar valem na hora. A senha definida aqui vale para a conta que
 * nasceu no cadastro: quem já é líder ou da equipe entra com a que já usa.
 */
@Component({
  selector: 'app-mentor-acesso',
  imports: [CampoSenha],
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    :host {
      display: block;
    }
    .caixa {
      border-radius: 22px;
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
      padding: 18px 16px;
    }
    @media (min-width: 640px) {
      .caixa {
        padding: 20px;
      }
    }
    /* Os dois rótulos na mesma altura: o da senha tem um botão ao lado. */
    .linha-do-rotulo {
      display: flex;
      min-height: 48px;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .linha-do-rotulo .campo-rotulo {
      margin: 0;
    }
  `,
  template: `
    <section class="caixa" aria-labelledby="titulo-acesso">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 id="titulo-acesso" class="text-[16px] leading-snug font-semibold">
          Acesso ao portal e ao aplicativo
        </h3>
        @if (mentor()) {
          <span
            class="rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold {{ etiqueta().classe }}"
            >{{ etiqueta().texto }}</span
          >
        }
      </div>
      <p class="ajuda mt-1">{{ explica() }}</p>

      <div aria-live="polite">
        @if (entrega(); as e) {
          <div
            class="mt-4 rounded-2xl bg-white p-4 ring-1 ring-[#17714A]/35"
            data-entrega
            tabindex="-1"
          >
            @switch (e.tipo) {
              @case ('senha') {
                <p class="text-[15px] leading-snug font-semibold text-[#17714A]">
                  Acesso pronto. Agora envie o e-mail e a senha para o mentor.
                </p>
                <dl class="mt-3 grid gap-2 sm:grid-cols-2">
                  <div class="min-w-0">
                    <dt class="text-[13px] text-abeto-2">E-mail</dt>
                    <dd class="text-[16px] font-semibold break-all select-all">{{ e.email }}</dd>
                  </div>
                  <div class="min-w-0">
                    <dt class="text-[13px] text-abeto-2">Senha</dt>
                    <dd class="font-mono text-[17px] font-semibold break-all select-all">
                      {{ e.senha }}
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  class="botao-pequeno mt-3 w-full sm:w-auto"
                  (click)="copiar(e)"
                >
                  {{ copiado() ? 'Copiado' : 'Copiar e-mail e senha' }}
                </button>
                <p class="ajuda mt-2">
                  {{
                    naoCopiou()
                      ? 'O navegador não deixou copiar. Selecione os dois e copie.'
                      : 'Depois de fechar, a senha não aparece mais. O mentor pode trocá-la em Meu perfil.'
                  }}
                </p>
              }
              @case ('email') {
                <p class="text-[15px] leading-snug">
                  O mentor agora entra com <strong class="break-all">{{ e.email }}</strong> e a
                  mesma senha. Se estava conectado, vai precisar entrar de novo.
                </p>
              }
              @case ('lider') {
                <p class="text-[15px] leading-snug">
                  <strong class="break-all">{{ e.email }}</strong> já tem conta no portal. O acesso
                  de mentor está pronto, e a senha continua a que essa pessoa já usa.
                </p>
              }
              @case ('equipe') {
                <p class="text-[15px] leading-snug">
                  <strong class="break-all">{{ e.email }}</strong> é de alguém da equipe. O acesso
                  de mentor está pronto, e a senha é a mesma deste painel.
                </p>
              }
            }
          </div>
        }
      </div>

      <div class="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
        <div class="min-w-0" [class.sm:col-span-2]="!pedeSenha()">
          <div class="linha-do-rotulo">
            <label for="email-mentor" class="campo-rotulo"
              >E-mail
              @if (acesso().situacao === 'SEM_ACESSO') {
                <span class="font-normal text-abeto-2">(opcional)</span>
              }
            </label>
          </div>
          <input
            #campoEmail
            id="email-mentor"
            class="campo"
            type="email"
            inputmode="email"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            maxlength="254"
            placeholder="nome@empresa.com.br"
            aria-describedby="ajuda-email-mentor"
            [value]="email()"
            [attr.aria-invalid]="!!erros().email"
            (input)="escrever('email', campoEmail.value)"
          />
          <p id="ajuda-email-mentor" class="mt-1.5 text-[14px] leading-snug" aria-live="polite">
            @if (erros().email; as e) {
              <span class="font-medium text-[#a52b40]">{{ e }}</span>
            } @else if (acesso().situacao === 'SEM_ACESSO') {
              <span class="text-abeto-2">Deixe vazio se o mentor não vai entrar.</span>
            }
          </p>
        </div>
        @if (pedeSenha()) {
          <div class="min-w-0">
            <div class="linha-do-rotulo">
              <label for="senha-mentor" class="campo-rotulo">{{
                trocandoSenha() ? 'Senha nova' : 'Senha'
              }}</label>
              <button
                type="button"
                class="inline-flex min-h-12 items-center rounded-full px-2 text-[14px] font-semibold text-abeto-2 hover:text-abeto"
                (click)="escrever('senha', sugerir())"
              >
                Gerar outra
              </button>
            </div>
            <app-campo-senha
              idCampo="senha-mentor"
              descricao="ajuda-senha-mentor"
              autocomplete="new-password"
              [comecarVisivel]="true"
              [mostrarErro]="!!erros().senha"
              [value]="senha()"
              (valueChange)="escrever('senha', $event)"
            />
            <p id="ajuda-senha-mentor" class="mt-1.5 text-[14px] leading-snug" aria-live="polite">
              @if (erros().senha; as e) {
                <span class="font-medium text-[#a52b40]">{{ e }}</span>
              } @else if (trocandoSenha()) {
                <span class="text-abeto-2"
                  >Vale quando você salvar. Quem estiver conectado entra de novo.</span
                >
              } @else {
                <span class="text-abeto-2"
                  >Sugerimos uma senha forte. Você pode trocar: use 8 caracteres ou mais.</span
                >
              }
            </p>
          </div>
        }
      </div>

      @if (acesso().situacao !== 'SEM_ACESSO') {
        <div class="mt-3 flex flex-wrap gap-2">
          @if (podeTrocarSenha()) {
            <button type="button" class="botao-pequeno" (click)="trocarSenha(!trocandoSenha())">
              {{ trocandoSenha() ? 'Manter a senha de antes' : 'Definir nova senha' }}
            </button>
          }
          @if (acesso().situacao === 'DESATIVADO') {
            <button
              type="button"
              class="botao-pequeno"
              [disabled]="mudando()"
              (click)="mudarSituacao(true)"
            >
              Reativar acesso
            </button>
          } @else {
            <button
              type="button"
              class="botao-pequeno perigo"
              [disabled]="mudando()"
              (click)="mudarSituacao(false)"
            >
              Desativar acesso
            </button>
          }
        </div>
        @if (erroDaSituacao(); as e) {
          <p class="erro-campo" role="alert">{{ e }}</p>
        }
      }
    </section>
  `,
})
export class MentorAcesso {
  private readonly api = inject(ConteudosApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** O mentor aberto no cadastro (nulo: um novo). */
  readonly mentor = input.required<MentorResumo | null>();
  /** O acesso mudou na hora (desativar, reativar). */
  readonly mudou = output<MentorResumo>();

  protected readonly acesso = computed(() => this.mentor()?.acesso ?? SEM_ACESSO);
  protected readonly etiqueta = computed(() => ETIQUETAS_DO_ACESSO[this.acesso().situacao]);

  protected readonly email = signal('');
  protected readonly senha = signal('');
  protected readonly trocandoSenha = signal(false);
  protected readonly erros = signal<Partial<Record<Campo, string>>>({});
  protected readonly entrega = signal<Entrega | null>(null);
  protected readonly copiado = signal(false);
  protected readonly naoCopiou = signal(false);
  protected readonly mudando = signal(false);
  protected readonly erroDaSituacao = signal<string | null>(null);

  private readonly emailMudou = computed(
    () => this.email().trim().toLowerCase() !== (this.acesso().email ?? ''),
  );
  /** A senha é da conta que nasceu no cadastro (ou da que falta criar): a de um líder e a da equipe não mudam aqui. */
  protected readonly podeTrocarSenha = computed(() => {
    const { conta } = this.acesso();
    return !this.emailNovoDeOutraConta() && (conta === 'MENTOR' || conta === null);
  });
  /** O e-mail era de um líder ou da equipe e mudou: o novo precisa de uma senha. */
  private readonly emailNovoDeOutraConta = computed(() => {
    const { conta } = this.acesso();
    return this.emailMudou() && (conta === 'LIDER' || conta === 'EQUIPE');
  });
  protected readonly pedeSenha = computed(
    () =>
      this.acesso().situacao === 'SEM_ACESSO' ||
      this.trocandoSenha() ||
      this.emailNovoDeOutraConta(),
  );

  protected readonly explica = computed(() => {
    const a = this.acesso();
    if (a.situacao === 'SEM_ACESSO') {
      return 'Com este e-mail e esta senha, o mentor entra para responder as perguntas das aulas dele e participar da comunidade. Ele não entra neste painel.';
    }
    if (a.situacao === 'DESATIVADO') {
      return 'O mentor não entra mais. As respostas dele continuam nas aulas, e as perguntas novas vão para a equipe.';
    }
    if (a.situacao === 'SEM_CONTA') {
      return 'A conta deste e-mail foi excluída. Para o mentor voltar a entrar, defina uma senha nova.';
    }
    const partes = [
      a.ultimoAcesso ? `Último acesso: ${quando(a.ultimoAcesso)}` : 'Ainda não entrou',
      a.esperando === 1
        ? '1 pergunta sem resposta'
        : a.esperando
          ? `${numero(a.esperando)} perguntas sem resposta`
          : 'Nenhuma pergunta esperando',
    ];
    const deQuem =
      a.conta === 'LIDER'
        ? ' Também é líder: a senha é a que a pessoa já usa no portal.'
        : a.conta === 'EQUIPE'
          ? ' Também é da equipe: a senha é a mesma deste painel.'
          : '';
    return `${partes.join(' · ')}.${deQuem}`;
  });

  protected readonly sugerir = gerarSenha;

  /** O cadastro abriu: começa com o que está salvo e uma senha nova sugerida. */
  abrir(m: MentorResumo | null): void {
    this.preencher(m);
    this.entrega.set(null);
  }

  /** Fechou: a senha não fica na memória da tela. */
  esquecer(): void {
    this.senha.set('');
    this.entrega.set(null);
  }

  /** O que mandar ao salvar (nulo: o acesso não mudou). */
  pedido(): PedidoDeAcesso | null {
    const email = this.email().trim();
    if (
      this.acesso().situacao === 'SEM_ACESSO' ? !email : !this.emailMudou() && !this.trocandoSenha()
    ) {
      return null;
    }
    return { email, senha: this.pedeSenha() ? this.senha() : null };
  }

  /** Confere antes de salvar; com problema, mostra no campo e leva o foco. */
  valido(): boolean {
    const p = this.pedido();
    if (!p) return true;
    const erros: Partial<Record<Campo, string>> = {};
    const problema = p.email
      ? problemaEmail(p.email)
      : 'Escreva o e-mail. Para o mentor não entrar mais, use “Desativar acesso”.';
    if (problema) erros.email = problema;
    if (p.senha !== null && p.senha.length < SENHA_MINIMA) {
      erros.senha = p.senha ? 'Use pelo menos 8 caracteres.' : 'Defina uma senha.';
    }
    return !this.mostrarErros(erros);
  }

  /** Os erros que são destes campos (os do servidor também). Verdadeiro: havia algum. */
  mostrarErros(campos: Partial<Record<Campo, string>> | undefined): boolean {
    const erros = { email: campos?.email, senha: campos?.senha };
    this.erros.set(erros);
    const primeiro = erros.email ? 'email' : erros.senha ? 'senha' : null;
    if (primeiro) {
      this.host.nativeElement.querySelector<HTMLElement>(`#${primeiro}-mentor`)?.focus();
    }
    return !!primeiro;
  }

  /** Salvou. Verdadeiro: há algo para a equipe ver (a senha para entregar, por exemplo). */
  salvou(m: MentorResumo, pedido: PedidoDeAcesso | null): boolean {
    this.preencher(m);
    const a = m.acesso;
    if (!pedido || !a?.email) {
      this.entrega.set(null);
      return false;
    }
    const tipo =
      a.conta === 'EQUIPE'
        ? 'equipe'
        : a.conta === 'LIDER'
          ? 'lider'
          : pedido.senha
            ? 'senha'
            : 'email';
    this.entrega.set({ tipo, email: a.email, senha: tipo === 'senha' ? pedido.senha : null });
    setTimeout(() => {
      const caixa = this.host.nativeElement.querySelector<HTMLElement>('[data-entrega]');
      caixa?.focus({ preventScroll: true });
      caixa?.scrollIntoView({ block: 'center' });
    });
    return true;
  }

  private preencher(m: MentorResumo | null): void {
    this.email.set(m?.acesso?.email ?? '');
    this.senha.set(gerarSenha());
    this.trocandoSenha.set(false);
    this.erros.set({});
    this.erroDaSituacao.set(null);
    this.copiado.set(false);
    this.naoCopiou.set(false);
  }

  protected escrever(campo: Campo, valor: string): void {
    (campo === 'email' ? this.email : this.senha).set(valor);
    if (this.erros()[campo]) this.erros.update((e) => ({ ...e, [campo]: undefined }));
  }

  protected trocarSenha(sim: boolean): void {
    this.trocandoSenha.set(sim);
    this.senha.set(gerarSenha());
    this.erros.update((e) => ({ ...e, senha: undefined }));
  }

  protected async copiar(e: Entrega): Promise<void> {
    const texto =
      `Seu acesso de mentor ao Portal do Líder\n${location.origin}/portal-lider/entrar\n\n` +
      `E-mail: ${e.email}\nSenha: ${e.senha}\n\n` +
      'A mesma conta vale no aplicativo. Depois de entrar, você pode trocar a senha em Meu perfil.';
    try {
      await navigator.clipboard.writeText(texto);
      this.naoCopiou.set(false);
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2200);
    } catch {
      this.naoCopiou.set(true);
    }
  }

  protected async mudarSituacao(ativo: boolean): Promise<void> {
    const m = this.mentor();
    if (!m || this.mudando()) return;
    this.mudando.set(true);
    this.erroDaSituacao.set(null);
    try {
      this.entrega.set(null);
      this.mudou.emit(await this.api.mudarAcessoDoMentor(m.id, ativo));
    } catch (e) {
      this.erroDaSituacao.set(
        problemaDe(e).detail ?? 'Não deu para mudar o acesso. Tente de novo.',
      );
    } finally {
      this.mudando.set(false);
    }
  }
}
