import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContaDosRevisores } from './dados-dos-revisores';

export const API_DOS_REVISORES = '/api/admin/revisores';

/** A conta dos revisores das lojas (/api/admin/revisores). Cada mudança devolve a conta como ficou. */
@Service()
export class RevisoresApi {
  private readonly http = inject(HttpClient);

  /** Cria a conta, com os dados. Leva alguns segundos. */
  criar(senha: string): Promise<ContaDosRevisores> {
    return firstValueFrom(this.http.post<ContaDosRevisores>(API_DOS_REVISORES, { senha }));
  }

  trocarSenha(senha: string): Promise<ContaDosRevisores> {
    return firstValueFrom(
      this.http.put<ContaDosRevisores>(`${API_DOS_REVISORES}/senha`, { senha }),
    );
  }

  /** Apaga e faz de novo a conta e os colegas de demonstração, com datas de hoje. Leva alguns segundos. */
  refazer(): Promise<ContaDosRevisores> {
    return firstValueFrom(this.http.post<ContaDosRevisores>(`${API_DOS_REVISORES}/refazer`, null));
  }
}
