import { Component, computed, DOCUMENT, inject, input, linkedSignal, output, signal } from '@angular/core';
import { form, FormField, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';

import { problemaDe } from '../../api/diagnostico-api';
import { EntradaTelefone, problemaTelefone } from '../../compartilhado/entrada-telefone';
import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { Perfil, PerfilDoPortal } from './perfil-do-portal';

type Campo = 'nome' | 'whatsapp';

const NOME_MAXIMO = 120;

/**
 * O nome (como o portal chama a pessoa) e o WhatsApp, com a regra única do telefone. O número fica só na conta do
 * portal: nenhuma empresa recebe.
 */
@Component({
  selector: 'app-dados-do-perfil',
  imports: [EntradaTelefone, FormField, Icone, RouterLink],
  template: `
    <section class="j-cartao" aria-labelledby="dados-titulo">
      <h2 id="dados-titulo" class="j-sobre">Seus dados</h2>
      <form novalidate (submit)="salvar($event)">
        <label class="rotulo" for="perfil-nome">Nome</label>
        <input
          id="perfil-nome"
          class="campo"
          type="text"
          autocomplete="name"
          autocapitalize="words"
          enterkeyhint="next"
          [formField]="formulario.nome"
          [attr.aria-invalid]="!!erro('nome')"
          aria-describedby="perfil-nome-ajuda"
          (input)="editou('nome')"
        />
        <p id="perfil-nome-ajuda" class="ajuda" [class.erro]="!!erro('nome')">
          @if (erro('nome'); as mensagem) {
            {{ mensagem }}
          } @else {
            É como o portal chama você.
            @if (mentor(); as m) {
              Nas respostas e na comunidade aparece <strong>{{ m.nome }}</strong>, do seu cadastro de
              mentor: para mudar, <a routerLink="/portal-lider/suporte">fale com o Suporte</a>.
            } @else if (lider()) {
              O nome dos certificados você ajusta em
              <a routerLink="/portal-lider/minha-jornada/certificados">Seus certificados</a>.
            }
          }
        </p>

        <label class="rotulo" for="perfil-whatsapp">WhatsApp</label>
        <app-entrada-telefone
          class="campo-telefone"
          idCampo="perfil-whatsapp"
          descricao="perfil-whatsapp-ajuda"
          [formField]="formulario.whatsapp"
          [mostrarErro]="!!erro('whatsapp')"
          (input)="editou('whatsapp')"
        />
        <p id="perfil-whatsapp-ajuda" class="ajuda" [class.erro]="!!erro('whatsapp')">
          {{ erro('whatsapp') ?? ajudaDoWhatsapp() }}
        </p>

        <div class="j-acoes">
          <button type="submit" class="j-botao j-botao-verde" [attr.aria-disabled]="salvando()" [attr.aria-busy]="salvando()">
            {{ salvando() ? 'Salvando…' : 'Salvar os dados' }}
          </button>
        </div>
        <p class="status" [class.ok]="!falhou()" [class.erro]="falhou()" role="status">{{ status() }}</p>
      </form>
      <p class="j-quem">
        <app-icone nome="cadeado" [tamanho]="16" />Seu WhatsApp não aparece para os outros líderes no portal.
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
export class DadosDoPerfil {
  private readonly perfis = inject(PerfilDoPortal);
  private readonly conta = inject(ContaPortal);
  private readonly documento = inject(DOCUMENT);

  readonly perfil = input.required<Perfil>();
  readonly mudou = output<Perfil>();

  /** O que está salvo: só refaz o formulário quando o nome ou o WhatsApp salvos mudam (não com a foto). */
  private readonly salvos = computed(() => ({ nome: this.perfil().nome, whatsapp: this.perfil().whatsapp }), {
    equal: (a, b) => a.nome === b.nome && a.whatsapp === b.whatsapp,
  });
  protected readonly modelo = linkedSignal(() => ({ ...this.salvos() }));
  protected readonly formulario = form(this.modelo, (c) => {
    validate(c.nome, ({ value }) => {
      const nome = value().trim().replace(/\s+/g, ' ');
      if (nome.length < 2) return { kind: 'nome', message: 'Digite o seu nome.' };
      if (nome.length > NOME_MAXIMO) return { kind: 'nome', message: `O nome pode ter até ${NOME_MAXIMO} letras.` };
      return null;
    });
    validate(c.whatsapp, ({ value }) => {
      const problema = problemaTelefone(value());
      return problema ? { kind: 'whatsapp', message: problema } : null;
    });
  });

  protected readonly lider = computed(() => this.conta.pessoa()?.papeis.includes('LIDER') ?? false);
  protected readonly mentor = this.conta.cadastroDeMentor;
  protected readonly ajudaDoWhatsapp = computed(() => {
    const p = this.perfil();
    if (p.whatsappSugerido && this.modelo().whatsapp === p.whatsapp) {
      return 'O número que você informou no diagnóstico. Confira e salve.';
    }
    return 'Com DDD, como (11) 98765-4321.';
  });

  protected readonly tentou = signal(false);
  protected readonly salvando = signal(false);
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

  protected async salvar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.salvando()) return;
    this.tentou.set(true);
    this.status.set('');
    if (this.formulario().invalid()) {
      this.focar(this.erro('nome') ? 'nome' : 'whatsapp');
      return;
    }
    this.salvando.set(true);
    try {
      const { nome, whatsapp } = this.modelo();
      const perfil = await this.perfis.salvarDados(nome.trim(), whatsapp);
      this.tentou.set(false);
      this.falhou.set(false);
      this.mudou.emit(perfil);
      this.status.set('Dados salvos.');
    } catch (e) {
      const problema = problemaDe(e);
      const campos = (problema.campos ?? {}) as Partial<Record<Campo, string>>;
      if (campos.nome || campos.whatsapp) {
        this.errosDoServidor.set(campos);
        this.focar(campos.nome ? 'nome' : 'whatsapp');
      } else {
        this.falhou.set(true);
        this.status.set(problema.detail ?? 'Não deu para salvar agora. Confira a conexão e tente de novo.');
      }
    } finally {
      this.salvando.set(false);
    }
  }

  private focar(campo: Campo): void {
    this.documento.getElementById(`perfil-${campo}`)?.focus();
  }
}
