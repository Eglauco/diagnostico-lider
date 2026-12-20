import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';

import { ContaPortal, Pessoa } from '../conta/conta-portal';
import { FotoPreparada } from './preparar-foto';

/**
 * O Meu perfil como o servidor manda. whatsapp: "(11) 98765-4321" ou vazio. whatsappSugerido: o número
 * veio do diagnóstico e ainda não foi salvo aqui. foto: os endereços da pequena e da grande (null sem foto).
 * empresa: a de onde a pessoa veio (null: sem empresa); empresaVisivel: ela aparece ao lado do nome.
 */
export interface Perfil {
  nome: string;
  email: string;
  whatsapp: string;
  whatsappSugerido: boolean;
  foto: { pequena: string; grande: string } | null;
  empresa: string | null;
  empresaVisivel: boolean;
}

interface PerfilSalvo {
  perfil: Perfil;
  pessoa: Pessoa;
}

const API = '/api/portal/perfil';

/**
 * Meu perfil: o nome, o WhatsApp, a foto e a senha da conta. O que muda o topo do portal (o nome, a
 * inicial, a foto) já atualiza a pessoa conectada; trocar a senha troca o acesso deste aparelho.
 */
@Service()
export class PerfilDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);

  ler(): Promise<Perfil> {
    return firstValueFrom(this.http.get<Perfil>(API));
  }

  salvarDados(nome: string, whatsapp: string): Promise<Perfil> {
    return this.salvo(this.http.put<PerfilSalvo>(API, { nome, whatsapp }));
  }

  trocarFoto(foto: FotoPreparada): Promise<Perfil> {
    const dados = new FormData();
    for (const [largura, jpeg] of Object.entries(foto.tamanhos)) dados.append(`tamanho${largura}`, jpeg, `foto-${largura}.jpg`);
    return this.salvo(this.http.put<PerfilSalvo>(`${API}/foto`, dados));
  }

  /** Mostra ou esconde a empresa de onde você veio, ao lado do seu nome na comunidade e no ranking. */
  mostrarEmpresa(mostrar: boolean): Promise<Perfil> {
    return this.salvo(this.http.put<PerfilSalvo>(`${API}/empresa`, { mostrar }));
  }

  tirarFoto(): Promise<Perfil> {
    return this.salvo(this.http.delete<PerfilSalvo>(`${API}/foto`));
  }

  async trocarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
    const sessao = await firstValueFrom(this.http.put<{ pessoa: Pessoa | null }>(`${API}/senha`, { senhaAtual, novaSenha }));
    if (sessao.pessoa) this.conta.pessoa.set(sessao.pessoa);
  }

  private async salvo(pedido: Observable<PerfilSalvo>): Promise<Perfil> {
    const resposta = await firstValueFrom(pedido);
    this.conta.pessoa.set(resposta.pessoa);
    return resposta.perfil;
  }
}
