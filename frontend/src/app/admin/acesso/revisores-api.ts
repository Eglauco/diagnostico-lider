import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContasDosRevisores } from './dados-dos-revisores';

export const API_DOS_REVISORES = '/api/admin/revisores';

/** As contas dos revisores das lojas (/api/admin/revisores). Cada mudança devolve as contas como ficaram. */
@Service()
export class RevisoresApi {
  private readonly http = inject(HttpClient);

  /** Cria as três contas, com os dados. Leva alguns segundos. */
  criar(senha: string): Promise<ContasDosRevisores> {
    return firstValueFrom(this.http.post<ContasDosRevisores>(API_DOS_REVISORES, { senha }));
  }

  /** A mesma senha para as três. */
  trocarSenha(senha: string): Promise<ContasDosRevisores> {
    return firstValueFrom(
      this.http.put<ContasDosRevisores>(`${API_DOS_REVISORES}/senha`, { senha }),
    );
  }

  /** Apaga e faz de novo as três contas e os colegas de demonstração, com datas de hoje. Leva alguns segundos. */
  refazer(): Promise<ContasDosRevisores> {
    return firstValueFrom(this.http.post<ContasDosRevisores>(`${API_DOS_REVISORES}/refazer`, null));
  }
}
