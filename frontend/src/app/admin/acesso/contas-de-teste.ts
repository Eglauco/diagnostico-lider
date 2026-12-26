import { HttpInterceptorFn } from '@angular/common/http';
import { DOCUMENT, inject, Service, signal } from '@angular/core';

const API = '/api/admin/';
const NA_ABA = 'painel-contas-de-teste';

/**
 * A chave "contas de teste" do menu da conta: ligada, o painel mostra só as contas de teste (a dos revisores das lojas e a
 * demonstração); desligada, só os líderes de verdade. Vale para esta aba do navegador. Trocar carrega a página de novo, para nada
 * do outro lado ficar na tela.
 */
@Service()
export class ContasDeTeste {
  private readonly janela = inject(DOCUMENT).defaultView;

  private readonly naAba = signal(this.ler());
  /** Como esta página carregou. */
  readonly ligada = this.naAba.asReadonly();

  trocar(ligar: boolean): void {
    if (ligar) this.janela?.sessionStorage.setItem(NA_ABA, 'sim');
    else this.janela?.sessionStorage.removeItem(NA_ABA);
    this.janela?.location.reload();
  }

  /**
   * O endereço de um arquivo da API do painel que o navegador busca sozinho (planilha, PDF, imagem): ele não passa pelo
   * interceptor, então o parâmetro vai aqui.
   */
  endereco(url: string): string {
    if (!this.ligada() || !url.startsWith(API)) return url;
    return `${url}${url.includes('?') ? '&' : '?'}teste=true`;
  }

  /** Com o armazenamento bloqueado no navegador, a chave fica desligada. */
  private ler(): boolean {
    try {
      return this.janela?.sessionStorage.getItem(NA_ABA) === 'sim';
    } catch {
      return false;
    }
  }
}

/** Com a chave ligada, toda chamada do painel diz ao servidor que é das contas de teste. */
export const contasDeTesteInterceptor: HttpInterceptorFn = (pedido, proximo) =>
  proximo(
    pedido.url.startsWith(API) && inject(ContasDeTeste).ligada()
      ? pedido.clone({ setParams: { teste: 'true' } })
      : pedido,
  );
