import {
  afterNextRender,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  Injector,
  linkedSignal,
  signal,
  Signal,
  untracked,
  WritableSignal,
} from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { problemaEmail } from '../../compartilhado/email';
import { ContaPortal } from './conta-portal';

export type ModoDeAcesso = 'entrar' | 'criar' | 'senha';
export type EtapaDeAcesso = 'dados' | 'codigo';
export type CampoDeAcesso = 'nome' | 'email' | 'senha' | 'termos';

export const SENHA_MINIMA = 8;
const ESPERA_REENVIO = 30;

/** O texto do botão principal em cada modo e etapa: parado e enviando. */
const BOTAO: Record<ModoDeAcesso, Record<EtapaDeAcesso, readonly [string, string]>> = {
  entrar: { dados: ['Entrar', 'Entrando…'], codigo: ['Entrar', 'Entrando…'] },
  criar: { dados: ['Continuar', 'Mandando o código…'], codigo: ['Criar o meu acesso', 'Criando o seu acesso…'] },
  senha: { dados: ['Receber o código', 'Mandando o código…'], codigo: ['Salvar e entrar', 'Salvando…'] },
};

/** O que a tela de entrada do Portal do Líder passa ao fluxo. */
export interface ConfiguracaoDoAcesso {
  /** O modo da vez (a rota). */
  modo: Signal<ModoDeAcesso>;
  /** O e-mail e o nome do começo (do link ou o último usado); refeitos quando o que eles leem muda. */
  emailInicial: () => string;
  nomeInicial?: () => string;
  /** O começo dos ids dos campos (pa-email, rh-senha…), para levar o foco ao campo certo. */
  prefixo: string;
  /** O campo escondido do código (o foco vai para ele). */
  campoCodigo: () => HTMLInputElement | undefined;
  /** Entrar com o e-mail e a senha. */
  entrar(email: string, senha: string): Promise<unknown>;
  /** Deu certo: segue para dentro. */
  entrou(email: string): void | Promise<void>;
}

/**
 * Entrar, criar o acesso e trocar a senha da conta do Portal do Líder: os campos, o que cada um pede, o código de 6 números do e-mail (com o reenvio) e o que
 * fazer com cada resposta do servidor. A tela só desenha; crie no construtor (usa inject).
 */
export class FluxoDeAcesso {
  private readonly conta = inject(ContaPortal);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private relogio: ReturnType<typeof setInterval> | undefined;

  readonly modo: Signal<ModoDeAcesso>;
  readonly etapa: WritableSignal<EtapaDeAcesso>;
  readonly email: WritableSignal<string>;
  readonly nome: WritableSignal<string>;
  readonly senha = signal('');
  readonly codigo = signal('');
  readonly mostrarSenha = signal(false);
  /** Criar o acesso: a pessoa marcou a caixa dos Termos de uso (nasce desmarcada). */
  readonly aceitouTermos = signal(false);

  readonly enviando = signal(false);
  /** O problema do formulário todo (o que o servidor respondeu). */
  readonly erro = signal<string | null>(null);
  /** O e-mail já tem conta (no criar acesso): a tela oferece entrar com ele. */
  readonly jaTemConta = signal(false);
  readonly errosDosCampos = signal<Partial<Record<CampoDeAcesso, string>>>({});
  readonly erroNoCodigo = signal(false);
  readonly focadoNoCodigo = signal(false);
  readonly espera = signal(0);
  /** O que os leitores de tela ouvem quando algo muda sem mudar de foco (código reenviado). */
  readonly anuncio = signal('');

  readonly casaAtual = computed(() => Math.min(this.codigo().length, 5));
  readonly botao = computed(() => BOTAO[this.modo()][this.etapa()]);
  /** Entrar pede a senha; criar o acesso, no formulário; trocar a senha, junto com o código. */
  readonly pedeSenha = computed(() => {
    const modo = this.modo();
    const etapa = this.etapa();
    return modo === 'entrar' || (modo === 'criar' && etapa === 'dados') || (modo === 'senha' && etapa === 'codigo');
  });

  constructor(private readonly config: ConfiguracaoDoAcesso) {
    this.modo = config.modo;
    this.etapa = linkedSignal<ModoDeAcesso, EtapaDeAcesso>({ source: config.modo, computation: () => 'dados' });
    this.email = linkedSignal(config.emailInicial);
    this.nome = linkedSignal(config.nomeInicial ?? (() => ''));
    inject(DestroyRef).onDestroy(() => clearInterval(this.relogio));
    // Trocou de modo (Entrar ↔ Criar acesso): começa limpo.
    effect(() => {
      this.modo();
      untracked(() => this.limparErros());
    });
  }

  digitouEmail(valor: string): void {
    this.email.set(valor);
    this.limparErro('email');
    this.jaTemConta.set(false);
  }

  digitouNome(valor: string): void {
    this.nome.set(valor);
    this.limparErro('nome');
  }

  digitouSenha(valor: string): void {
    this.senha.set(valor);
    this.limparErro('senha');
  }

  marcouTermos(aceitou: boolean): void {
    this.aceitouTermos.set(aceitou);
    this.limparErro('termos');
  }

  digitouCodigo(campo: HTMLInputElement): void {
    const digitos = campo.value.replace(/\D/g, '').slice(0, 6);
    campo.value = digitos;
    this.codigo.set(digitos);
    this.erro.set(null);
    this.erroNoCodigo.set(false);
    if (digitos.length < 6) return;
    // Criar o acesso: o sexto número já envia. Trocar a senha: segue para a senha nova.
    if (this.modo() === 'criar') void this.enviar();
    else if (!this.senha()) this.campo('senha')?.focus();
  }

  /** O botão principal (ou o Enter), em qualquer modo e etapa. */
  async enviar(): Promise<void> {
    if (this.enviando()) return;
    const modo = this.modo();
    const etapa = this.etapa();
    if (!this.conferir(modo, etapa)) return;
    this.enviando.set(true);
    this.erro.set(null);
    const email = this.email().trim();
    const senha = this.senha();
    try {
      if (modo === 'entrar') {
        await this.config.entrar(email, senha);
      } else if (etapa === 'dados') {
        await this.conta.pedirCodigo(email, modo === 'criar' ? 'CADASTRO' : 'SENHA');
        this.irParaOCodigo();
        return;
      } else {
        if (modo === 'criar') await this.conta.criar({ email, codigo: this.codigo(), senha, nome: this.nome().trim() });
        else await this.conta.redefinirSenha({ email, codigo: this.codigo(), senha });
      }
      await this.config.entrou(email);
    } catch (e) {
      this.falhou(e, modo, etapa);
    } finally {
      this.enviando.set(false);
    }
  }

  async reenviar(): Promise<void> {
    if (this.enviando() || this.espera() > 0) return;
    this.enviando.set(true);
    this.erro.set(null);
    try {
      await this.conta.pedirCodigo(this.email().trim(), this.modo() === 'criar' ? 'CADASTRO' : 'SENHA');
      this.limparCodigo();
      this.contarEspera();
      this.anuncio.set('Mandamos um código novo. Use o do e-mail mais recente.');
      this.config.campoCodigo()?.focus();
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Algo deu errado. Tente de novo.');
    } finally {
      this.enviando.set(false);
    }
  }

  /** Volta do código para o formulário (outro e-mail, a senha que não passou). */
  voltar(): void {
    this.etapa.set('dados');
    this.limparErros();
    this.limparCodigo();
    clearInterval(this.relogio);
    this.espera.set(0);
    this.focar('email');
  }

  limparErros(): void {
    this.errosDosCampos.set({});
    this.erro.set(null);
    this.jaTemConta.set(false);
    this.erroNoCodigo.set(false);
  }

  private conferir(modo: ModoDeAcesso, etapa: EtapaDeAcesso): boolean {
    const erros: Partial<Record<CampoDeAcesso, string>> = {};
    const email = this.email().trim();
    const senha = this.senha();
    if (etapa === 'dados') {
      if (modo === 'criar' && this.nome().trim().length < 2) erros.nome = 'Digite o seu nome.';
      const problema = email ? problemaEmail(email) : 'Digite o seu e-mail.';
      if (problema) erros.email = problema;
    }
    if (this.pedeSenha()) {
      if (!senha) erros.senha = modo === 'entrar' ? 'Digite a sua senha.' : `Crie uma senha com pelo menos ${SENHA_MINIMA} caracteres.`;
      else if (modo !== 'entrar' && senha.length < SENHA_MINIMA) erros.senha = `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`;
    }
    if (modo === 'criar' && etapa === 'dados' && !this.aceitouTermos()) {
      erros.termos = 'Para criar a conta, marque que você tem 18 anos ou mais e aceita os Termos de uso.';
    }
    if (etapa === 'codigo' && this.codigo().length < 6) {
      this.erro.set('Digite os 6 números do código.');
      this.erroNoCodigo.set(true);
      this.config.campoCodigo()?.focus();
      return false;
    }
    this.errosDosCampos.set(erros);
    const primeiro = (['nome', 'email', 'senha', 'termos'] as const).find((c) => erros[c]);
    if (primeiro) {
      this.campo(primeiro)?.focus();
      return false;
    }
    return true;
  }

  private falhou(e: unknown, modo: ModoDeAcesso, etapa: EtapaDeAcesso): void {
    const problema = problemaDe(e);
    const mensagem = problema.detail ?? 'Algo deu errado. Tente de novo.';
    if (problema.status === 409) {
      // Este e-mail já tem conta: a tela oferece entrar com ele.
      if (etapa === 'codigo') this.voltar();
      this.jaTemConta.set(true);
      this.erro.set(mensagem);
      return;
    }
    if (etapa === 'codigo' && problema.status === 422) {
      // O nome, a senha ou o aceite dos Termos não passaram: volta ao campo com o aviso.
      const campo: CampoDeAcesso = /nome/i.test(mensagem) ? 'nome' : /termos/i.test(mensagem) ? 'termos' : 'senha';
      if (modo === 'criar') this.voltar();
      this.errosDosCampos.set({ [campo]: mensagem });
      this.focar(campo);
      return;
    }
    this.erro.set(mensagem);
    if (etapa === 'codigo' && problema.status === 401) {
      this.erroNoCodigo.set(true);
      this.limparCodigo();
      this.config.campoCodigo()?.focus();
    }
  }

  private irParaOCodigo(): void {
    this.limparCodigo();
    this.limparErros();
    this.etapa.set('codigo');
    this.contarEspera();
    afterNextRender(() => this.config.campoCodigo()?.focus(), { injector: this.injector });
  }

  private limparErro(campo: CampoDeAcesso): void {
    const erros = { ...this.errosDosCampos() };
    if (erros[campo]) {
      delete erros[campo];
      this.errosDosCampos.set(erros);
    }
    this.erro.set(null);
  }

  private limparCodigo(): void {
    this.codigo.set('');
    const campo = this.config.campoCodigo();
    if (campo) campo.value = '';
  }

  private campo(nome: CampoDeAcesso): HTMLElement | null {
    return this.documento.getElementById(`${this.config.prefixo}-${nome}`);
  }

  private focar(nome: CampoDeAcesso): void {
    afterNextRender(() => this.campo(nome)?.focus(), { injector: this.injector });
  }

  private contarEspera(): void {
    clearInterval(this.relogio);
    this.espera.set(ESPERA_REENVIO);
    this.relogio = setInterval(() => {
      this.espera.update((s) => Math.max(0, s - 1));
      if (this.espera() === 0) clearInterval(this.relogio);
    }, 1000);
  }
}
