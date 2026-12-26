import { Component, computed, DOCUMENT, inject, input, signal } from '@angular/core';
import { form, FormField, validate } from '@angular/forms/signals';

import { BotaoDeCopiar } from '../../compartilhado/botao-de-copiar';
import { Icone } from '../../portal/icone';
import { CampoSenha } from './campo-senha';
import { problemaNaSenha } from './dados-dos-revisores';
import { gerarSenhaDosRevisores } from './senha-sugerida';

/**
 * A senha das contas dos revisores das lojas, ao criar e ao trocar: escrever ou aceitar a sugestão, ver, copiar e o aviso de que ela não
 * aparece de novo. A senha só existe aqui, na memória da tela: some quando a página ou a janela fecha.
 */
@Component({
  selector: 'app-senha-dos-revisores',
  imports: [BotaoDeCopiar, CampoSenha, FormField, Icone],
  styleUrl: '../admin.css',
  host: { class: 'block' },
  template: `
    <label class="campo-rotulo" [for]="idCampo()">{{ rotulo() }}</label>
    <app-campo-senha
      [formField]="formulario.senha"
      [idCampo]="idCampo()"
      [descricao]="idCampo() + '-ajuda'"
      autocomplete="new-password"
      [comecarVisivel]="true"
      [mostrarErro]="!!erro()"
      (input)="editou()"
    />
    <p [id]="idCampo() + '-ajuda'" class="mt-1.5 text-[14px]" aria-live="polite">
      @if (erro(); as e) {
        <span class="font-medium text-[#A52B40]">{{ e }}</span>
      } @else {
        <span class="text-abeto-2">
          De 12 a 64 letras e números, sem espaço nem símbolo: o revisor digita num celular.
        </span>
      }
    </p>
    <div class="mt-3 flex flex-wrap gap-2">
      <button type="button" class="botao-secundario" (click)="sugerir()">Sugerir uma senha</button>
      @if (modelo().senha) {
        <app-botao-de-copiar [texto]="modelo().senha" rotulo="Copiar" feito="Senha copiada" />
      }
    </div>
    <p
      class="mt-4 flex items-start gap-2 rounded-2xl bg-plato-suave px-4 py-3 text-[14px] leading-snug font-semibold text-[#5C3B00]"
    >
      <app-icone class="mt-px shrink-0" nome="alerta" [tamanho]="18" />
      Guarde esta senha: ela não aparece de novo, e vai nas fichas das duas lojas.
    </p>
  `,
})
export class SenhaDosRevisores {
  private readonly documento = inject(DOCUMENT);
  readonly idCampo = input.required<string>();
  readonly rotulo = input('Senha das três contas');

  protected readonly modelo = signal({ senha: '' });
  protected readonly formulario = form(this.modelo, (c) => {
    validate(c.senha, ({ value }) => {
      const problema = problemaNaSenha(value());
      return problema ? { kind: 'senha', message: problema } : null;
    });
  });
  private readonly tentou = signal(false);
  private readonly doServidor = signal<string | null>(null);
  protected readonly erro = computed(
    () =>
      this.doServidor() ??
      (this.tentou() ? (this.formulario.senha().errors()[0]?.message ?? null) : null),
  );

  readonly senha = computed(() => this.modelo().senha);

  protected sugerir(): void {
    this.modelo.set({ senha: gerarSenhaDosRevisores() });
    this.editou();
  }

  protected editou(): void {
    this.doServidor.set(null);
  }

  /** Falso: falta algo, e o foco já está no campo. */
  confere(): boolean {
    this.tentou.set(true);
    if (!this.erro()) return true;
    this.focar();
    return false;
  }

  /** O servidor recusou a senha. */
  recusar(mensagem: string): void {
    this.doServidor.set(mensagem);
    this.focar();
  }

  private focar(): void {
    this.documento.getElementById(this.idCampo())?.focus();
  }
}
