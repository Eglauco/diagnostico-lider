import { Component, DOCUMENT, inject, input, signal } from '@angular/core';
import { form, FormField, minLength, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { ContaPortal } from '../conta/conta-portal';
import { SENHA_MINIMA } from '../conta/fluxo-de-acesso';
import { Icone } from '../icone';
import { CampoDeSenha } from './campo-de-senha';
import { PerfilDoPortal } from './perfil-do-portal';

type Campo = 'senhaAtual' | 'novaSenha';

/**
 * Trocar a senha com a senha atual (quem esqueceu usa o código do e-mail). Os outros aparelhos saem do
 * portal; este continua conectado. A equipe do painel troca a senha no painel.
 */
@Component({
  selector: 'app-senha-do-perfil',
  imports: [CampoDeSenha, FormField, Icone, RouterLink],
  template: `
    <section class="j-cartao" aria-labelledby="senha-titulo">
      <h2 id="senha-titulo" class="j-sobre">Senha</h2>
      @if (conta.equipe()) {
        <p class="j-texto">
          Você é da equipe do painel: a sua senha aqui é a mesma de lá. Para trocá-la, entre no painel e use “Trocar minha
          senha”.
        </p>
        <div class="j-acoes">
          <a class="j-botao j-botao-cinza" routerLink="/administrador">Abrir o painel</a>
        </div>
      } @else {
        <form novalidate (submit)="trocar($event)">
          <!-- Ajuda o gerenciador de senhas a saber de qual conta é a senha. -->
          <input type="email" class="sr-only" autocomplete="username" tabindex="-1" aria-hidden="true" [value]="email()" readonly />

          <label class="rotulo" for="perfil-senha-atual">Senha atual</label>
          <app-campo-de-senha
            idCampo="perfil-senha-atual"
            descricao="perfil-senha-atual-ajuda"
            autocomplete="current-password"
            [formField]="formulario.senhaAtual"
            [mostrarErro]="!!erro('senhaAtual')"
            (input)="editou('senhaAtual')"
          />
          <p id="perfil-senha-atual-ajuda" class="ajuda" [class.erro]="!!erro('senhaAtual')">
            @if (erro('senhaAtual'); as mensagem) {
              {{ mensagem }}
            } @else {
              Esqueceu? <a routerLink="/portal-lider/esqueci-a-senha">Troque pelo código do e-mail</a>.
            }
          </p>

          <label class="rotulo" for="perfil-senha-nova">Senha nova</label>
          <app-campo-de-senha
            idCampo="perfil-senha-nova"
            descricao="perfil-senha-nova-ajuda"
            autocomplete="new-password"
            enterkeyhint="done"
            [formField]="formulario.novaSenha"
            [mostrarErro]="!!erro('novaSenha')"
            (input)="editou('novaSenha')"
          />
          <p id="perfil-senha-nova-ajuda" class="ajuda" [class.erro]="!!erro('novaSenha')">
            {{ erro('novaSenha') ?? 'Pelo menos ' + minimo + ' caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar.' }}
          </p>

          <div class="j-acoes">
            <button type="submit" class="j-botao j-botao-verde" [attr.aria-disabled]="trocando()" [attr.aria-busy]="trocando()">
              {{ trocando() ? 'Trocando…' : 'Trocar a senha' }}
            </button>
          </div>
          <p class="status" [class.ok]="!falhou()" [class.erro]="falhou()" role="status">{{ status() }}</p>
        </form>
      }
      <p class="j-quem">
        <app-icone nome="cadeado" [tamanho]="16" />Ao trocar a senha, os outros aparelhos saem do portal. Este continua
        conectado.
      </p>
    </section>
  `,
  styleUrls: ['../jornada/jornada-base.css', './perfil.css'],
  styles: `
    [aria-disabled='true'] {
      opacity: 0.7;
      cursor: progress;
    }
  `,
})
export class SenhaDoPerfil {
  private readonly perfis = inject(PerfilDoPortal);
  private readonly documento = inject(DOCUMENT);
  protected readonly conta = inject(ContaPortal);

  /** O e-mail da conta, para o gerenciador de senhas. */
  readonly email = input.required<string>();

  protected readonly minimo = SENHA_MINIMA;
  protected readonly modelo = signal({ senhaAtual: '', novaSenha: '' });
  protected readonly formulario = form(this.modelo, (c) => {
    required(c.senhaAtual, { message: 'Digite a sua senha atual.' });
    required(c.novaSenha, { message: `Crie a senha nova, com pelo menos ${SENHA_MINIMA} caracteres.` });
    minLength(c.novaSenha, SENHA_MINIMA, { message: `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.` });
    validate(c.novaSenha, ({ value, valueOf }) =>
      value() && value() === valueOf(c.senhaAtual) ? { kind: 'igual', message: 'A senha nova precisa ser diferente da atual.' } : null,
    );
  });

  protected readonly tentou = signal(false);
  protected readonly trocando = signal(false);
  protected readonly status = signal('');
  protected readonly falhou = signal(false);
  private readonly errosDoServidor = signal<Partial<Record<Campo, string>>>({});

  protected erro(campo: Campo): string | null {
    return this.errosDoServidor()[campo] ?? (this.tentou() ? (this.formulario[campo]().errors()[0]?.message ?? null) : null);
  }

  protected editou(campo: Campo): void {
    if (this.errosDoServidor()[campo]) this.errosDoServidor.update(({ [campo]: _, ...resto }) => resto);
    this.status.set('');
  }

  protected async trocar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.trocando()) return;
    this.tentou.set(true);
    this.status.set('');
    if (this.formulario().invalid()) {
      this.focar(this.erro('senhaAtual') ? 'senhaAtual' : 'novaSenha');
      return;
    }
    this.trocando.set(true);
    try {
      const { senhaAtual, novaSenha } = this.modelo();
      await this.perfis.trocarSenha(senhaAtual, novaSenha);
      this.modelo.set({ senhaAtual: '', novaSenha: '' });
      this.tentou.set(false);
      this.falhou.set(false);
      this.status.set('Senha trocada. Os outros aparelhos saíram do portal; este continua conectado.');
    } catch (e) {
      const problema = problemaDe(e);
      const campos = (problema.campos ?? {}) as Partial<Record<Campo, string>>;
      if (campos.senhaAtual || campos.novaSenha) {
        this.errosDoServidor.set(campos);
        this.focar(campos.senhaAtual ? 'senhaAtual' : 'novaSenha');
      } else {
        this.falhou.set(true);
        this.status.set(problema.detail ?? 'Não deu para trocar a senha agora. Confira a conexão e tente de novo.');
      }
    } finally {
      this.trocando.set(false);
    }
  }

  private focar(campo: Campo): void {
    this.documento.getElementById(campo === 'senhaAtual' ? 'perfil-senha-atual' : 'perfil-senha-nova')?.focus();
  }
}
