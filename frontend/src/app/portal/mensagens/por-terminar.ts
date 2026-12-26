import { Service } from '@angular/core';

/**
 * O que a pessoa começou a escrever numa janela das Mensagens e ainda não mandou: fechar sem querer, rever a aula ou a
 * sessão acabar no meio não perde o texto. Ele espera na memória desta aba até a janela abrir de novo, e sai daqui quando
 * vai para a outra pessoa, quando quem escreveu sai da conta ou quando outra conta entra.
 */
@Service()
export class PorTerminar {
  private readonly guardados = new Map<string, object>();

  /** O que ficou neste formulário (nulo: nada). */
  de<T extends object>(formulario: string): T | null {
    return (this.guardados.get(formulario) as T | undefined) ?? null;
  }

  guardar(formulario: string, escrito: object): void {
    this.guardados.set(formulario, escrito);
  }

  esquecer(formulario: string): void {
    this.guardados.delete(formulario);
  }

  esquecerTudo(): void {
    this.guardados.clear();
  }
}
