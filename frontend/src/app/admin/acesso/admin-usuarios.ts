import { Component, computed, effect, ElementRef, inject, input, resource, signal, untracked, viewChild } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { form, FormField, maxLength, required, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { problemaEmail } from '../../compartilhado/email';
import { formatarTelefone, mascararTelefone, problemaTelefone } from '../../compartilhado/entrada-telefone';
import { dataCompleta, quando, whatsappLegivel } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { Rosto } from '../suporte/rosto';
import { SuporteApi } from '../suporte/suporte-api';
import { CampoSenha } from './campo-senha';
import { gerarSenha, SENHA_MINIMA } from './senha-sugerida';
import { iniciais, SessaoPainel } from './sessao';
import { SuporteDoUsuario } from './suporte-do-usuario';

export interface UsuarioItem {
  id: number;
  nome: string;
  email: string;
  /** Só os dígitos (ou null): vai no encerramento das apresentações que a pessoa fizer. */
  whatsapp: string | null;
  ativo: boolean;
  criadoEm: string;
  ultimoAcessoEm: string | null;
  voce: boolean;
}

type Modo = 'novo' | 'editar' | 'senha';
type Campo = 'nome' | 'email' | 'whatsapp' | 'senha';

const API = '/api/admin/usuarios';

/**
 * Quem pode entrar no painel e quem atende no Suporte. Sem perfis por enquanto: todo usuário acessa tudo. O acesso dos mentores fica no
 * cadastro deles. Com ?editar=, a página abre direto no cadastro de alguém (o "Mudar" de Quem atende, no Suporte).
 */
@Component({
  selector: 'app-admin-usuarios',
  imports: [CampoSenha, FormField, Rosto, RouterLink, SuporteDoUsuario],
  templateUrl: './admin-usuarios.html',
  styleUrl: '../admin.css',
  host: { class: 'block' },
})
export class AdminUsuarios {
  private readonly http = inject(HttpClient);
  protected readonly sessao = inject(SessaoPainel);
  private readonly suporteApi = inject(SuporteApi);
  private readonly router = inject(Router);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly usuarios = httpResource<UsuarioItem[]>(() => API);
  protected readonly ativos = computed(() => (this.usuarios.hasValue() ? this.usuarios.value().filter((u) => u.ativo).length : 0));

  /** Quem atende no Suporte e como cada um aparece para o líder. */
  protected readonly equipe = resource({ loader: () => this.suporteApi.equipe() });
  private readonly porUsuario = computed(() => new Map((this.equipe.hasValue() ? this.equipe.value() : []).map((p) => [p.id, p])));
  private readonly suporte = viewChild(SuporteDoUsuario);
  readonly editar = input<string | undefined>();

  protected readonly iniciais = iniciais;
  protected readonly quando = quando;
  protected readonly dataCompleta = dataCompleta;
  protected readonly whatsappLegivel = whatsappLegivel;

  // Diálogo -------------------------------------------------------------------
  protected readonly modo = signal<Modo>('novo');
  protected readonly alvo = signal<UsuarioItem | null>(null);
  protected readonly aberto = signal(false);
  /** Depois de criar ou definir senha: os dados para entregar à pessoa. */
  protected readonly entregue = signal<{ titulo: string; texto: string; nome: string; email: string; senha: string; aviso?: string } | null>(null);

  protected readonly modelo = signal({ nome: '', email: '', whatsapp: '', senha: '' });
  protected readonly formulario = form(this.modelo, (c) => {
    required(c.nome, { message: 'Escreva o nome.', when: () => this.modo() !== 'senha' });
    maxLength(c.nome, 120, { message: 'Use até 120 caracteres.' });
    required(c.email, { message: 'Escreva o e-mail.', when: () => this.modo() !== 'senha' });
    validate(c.email, ({ value }) => {
      const problema = problemaEmail(value());
      return problema ? { kind: 'email', message: problema } : null;
    });
    validate(c.whatsapp, ({ value }) => {
      const problema = value().trim() ? problemaTelefone(value()) : null;
      return problema ? { kind: 'whatsapp', message: problema } : null;
    });
    validate(c.senha, ({ value }) => {
      if (this.modo() === 'editar') return null;
      if (!value()) return { kind: 'senha', message: 'Defina uma senha.' };
      return value().length < SENHA_MINIMA ? { kind: 'senha', message: 'Use pelo menos 8 caracteres.' } : null;
    });
  });

  protected readonly tentou = signal(false);
  protected readonly enviando = signal(false);
  protected readonly erroGeral = signal<string | null>(null);
  private readonly errosServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly copiado = signal(false);

  protected readonly erro = (campo: Campo) =>
    this.errosServidor()[campo] ?? (this.tentou() ? (this.formulario[campo]().errors()[0]?.message ?? null) : null);

  protected readonly titulo = computed(() => {
    switch (this.modo()) {
      case 'novo':
        return 'Novo usuário';
      case 'editar':
        return 'Editar usuário';
      case 'senha':
        return `Nova senha para ${this.alvo()?.nome.split(' ')[0] ?? ''}`;
    }
  });

  // Aviso no rodapé, com "Desfazer" quando faz sentido.
  protected readonly aviso = signal<{ mensagem: string; desfazer?: () => void } | null>(null);
  private avisoTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const id = Number(this.editar());
      if (!id || !this.usuarios.hasValue() || this.equipe.isLoading()) return;
      const usuario = this.usuarios.value().find((u) => u.id === id);
      untracked(() => {
        if (this.aberto()) return;
        void this.router.navigate([], { queryParams: { editar: null }, queryParamsHandling: 'merge', replaceUrl: true, state: MANTER_ROLAGEM });
        if (!usuario) return;
        this.abrir('editar', usuario);
        // Quem veio do Suporte quer esta parte, que no celular fica fora da tela.
        setTimeout(() => document.querySelector('app-suporte-do-usuario')?.scrollIntoView({ block: 'center' }));
      });
    });
  }

  protected naEquipe(id: number | undefined) {
    return (id !== undefined && this.porUsuario().get(id)) || null;
  }

  protected abrir(modo: Modo, usuario: UsuarioItem | null = null) {
    // Outra pessoa pode ter mudado quem atende desde que a página abriu.
    if (modo === 'editar') this.equipe.reload();
    this.aberto.set(true);
    this.modo.set(modo);
    this.alvo.set(usuario);
    this.entregue.set(null);
    this.tentou.set(false);
    this.erroGeral.set(null);
    this.errosServidor.set({});
    this.copiado.set(false);
    this.modelo.set({
      nome: usuario?.nome ?? '',
      email: usuario?.email ?? '',
      whatsapp: usuario?.whatsapp ? formatarTelefone(usuario.whatsapp) : '',
      senha: modo === 'editar' ? '' : gerarSenha(),
    });
    this.dialogo().nativeElement.showModal();
  }

  protected fechar() {
    this.dialogo().nativeElement.close();
  }

  protected fechou() {
    // Não deixa senha em memória da tela depois de fechar.
    this.modelo.update((m) => ({ ...m, senha: '' }));
    this.entregue.set(null);
    this.aberto.set(false);
  }

  protected novaSenhaGerada() {
    this.modelo.update((m) => ({ ...m, senha: gerarSenha() }));
    this.editou('senha');
  }

  protected digitouWhatsapp(evento: Event) {
    const formatado = mascararTelefone(evento.target);
    this.modelo.update((m) => ({ ...m, whatsapp: formatado }));
    this.editou('whatsapp');
  }

  protected editou(campo: Campo) {
    if (this.errosServidor()[campo]) this.errosServidor.update(({ [campo]: _, ...resto }) => resto);
    this.erroGeral.set(null);
  }

  protected async salvar(evento: Event) {
    evento.preventDefault();
    if (this.enviando()) return;
    this.tentou.set(true);
    const primeiroErro = (['nome', 'email', 'whatsapp', 'senha'] as Campo[]).find((c) => this.erro(c));
    if (primeiroErro) {
      document.getElementById(`usuario-${primeiroErro}`)?.focus();
      return;
    }
    if (this.suporte()?.confere() === false) return;
    this.erroGeral.set(null);
    this.enviando.set(true);
    const { nome, email: endereco, whatsapp, senha } = this.modelo();
    const alvo = this.alvo();
    try {
      switch (this.modo()) {
        case 'novo': {
          const criado = await firstValueFrom(this.http.post<UsuarioItem>(API, { nome: nome.trim(), email: endereco.trim(), whatsapp, senha }));
          const falha = await this.salvarNoSuporte(criado.id);
          this.entregue.set({
            titulo: 'Acesso criado',
            texto: 'Envie o e-mail e a senha para a pessoa por um canal seguro. Ela pode trocar a senha depois de entrar.',
            nome: criado.nome,
            email: criado.email,
            senha,
            aviso: falha ? `O acesso foi criado, mas o Suporte não foi salvo. ${falha} Tente de novo em Editar.` : undefined,
          });
          break;
        }
        case 'editar': {
          const salvo = await firstValueFrom(this.http.put<UsuarioItem>(`${API}/${alvo!.id}`, { nome: nome.trim(), email: endereco.trim(), whatsapp }));
          if (salvo.voce) this.sessao.atualizar({ id: salvo.id, nome: salvo.nome, email: salvo.email, whatsapp: salvo.whatsapp });
          const falha = await this.salvarNoSuporte(salvo.id);
          if (falha) {
            this.erroGeral.set(`Os dados foram salvos, mas o Suporte não. ${falha}`);
            break;
          }
          this.fechar();
          this.avisar(`Dados de ${salvo.nome} salvos.`);
          break;
        }
        case 'senha': {
          const salvo = await firstValueFrom(this.http.put<UsuarioItem>(`${API}/${alvo!.id}/senha`, { senha }));
          this.entregue.set({
            titulo: 'Senha definida',
            texto: 'Se a pessoa estava logada, a sessão dela foi encerrada. Envie a nova senha por um canal seguro.',
            nome: salvo.nome,
            email: salvo.email,
            senha,
          });
          break;
        }
      }
      this.usuarios.reload();
    } catch (e) {
      const problema = problemaDe(e);
      const campos = (problema.campos ?? {}) as Partial<Record<Campo, string>>;
      const campo = (['nome', 'email', 'whatsapp', 'senha'] as Campo[]).find((c) => campos[c]);
      if (campo) {
        this.errosServidor.set(campos);
        document.getElementById(`usuario-${campo}`)?.focus();
      } else {
        this.erroGeral.set(problema.detail ?? 'Não foi possível salvar agora. Tente de novo.');
      }
    } finally {
      this.enviando.set(false);
    }
  }

  /** Nula: deu certo, ou não havia o que mudar. */
  private async salvarNoSuporte(usuario: number): Promise<string | null> {
    try {
      await this.suporte()?.salvar(usuario, (equipe) => this.equipe.set(equipe));
      return null;
    } catch (e) {
      return (e as Error).message;
    }
  }

  protected async copiarAcesso() {
    const e = this.entregue();
    if (!e) return;
    const texto =
      `Acesso ao painel do Diagnóstico do Líder\n${location.origin}/administrador\n\n` +
      `E-mail: ${e.email}\nSenha: ${e.senha}\n\nDepois de entrar, troque a senha em “Trocar minha senha”.`;
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2200);
    } catch {
      this.erroGeral.set('O navegador não deixou copiar. Selecione e copie manualmente.');
    }
  }

  protected async mudarSituacao(usuario: UsuarioItem, ativo: boolean, comDesfazer = true) {
    try {
      await firstValueFrom(this.http.put(`${API}/${usuario.id}/situacao`, { ativo }));
      this.usuarios.reload();
      this.avisar(
        ativo ? `Acesso de ${usuario.nome} reativado.` : `Acesso de ${usuario.nome} desativado e sessão encerrada.`,
        comDesfazer ? () => void this.mudarSituacao(usuario, !ativo, false) : undefined,
      );
    } catch (e) {
      this.avisar(problemaDe(e).detail ?? 'Não foi possível mudar o acesso agora.');
    }
  }

  protected trocarMinhaSenha() {
    this.sessao.abrirTrocaDeSenha();
  }

  private avisar(mensagem: string, desfazer?: () => void) {
    clearTimeout(this.avisoTimer);
    this.aviso.set({ mensagem, desfazer });
    this.avisoTimer = setTimeout(() => this.aviso.set(null), desfazer ? 7000 : 4000);
  }

  protected desfazer() {
    const acao = this.aviso()?.desfazer;
    this.aviso.set(null);
    acao?.();
  }
}
