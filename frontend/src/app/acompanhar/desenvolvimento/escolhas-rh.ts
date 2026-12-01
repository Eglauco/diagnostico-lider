import { Service, signal } from '@angular/core';

import { armazenamento } from '../../compartilhado/util';

/** Uma trilha que a empresa pede, com prazo (datas em AAAA-MM-DD; cargo null: para todos). */
export interface ObrigatoriaSalva {
  tituloId: string;
  desde: string;
  prazo: string;
  cargo: string | null;
}

export type Humor = 'bem' | 'atencao' | 'travado';

export interface CheckInSalvo {
  id: string;
  /** Quando registrou (milissegundos). */
  quando: number;
  humor: Humor;
  nota: string;
}

export interface DecisaoDoDesafio {
  estado: 'validado' | 'ajuste';
  quando: number;
  comentario: string;
}

/**
 * O que o gestor escolheu na aba Desenvolvimento enquanto os números são de exemplo: regras dos
 * lembretes, meta do mês, trilhas obrigatórias, ações do PDI marcadas, check-ins, desafios validados.
 * Fica neste aparelho, por empresa, até o portal guardar de verdade (o formato já é o da API).
 */
export interface EscolhasDaEmpresa {
  regras?: Record<string, boolean>;
  metaMinutos?: number;
  obrigatorias?: ObrigatoriaSalva[];
  acoes?: Record<string, boolean>;
  checkins?: Record<number, CheckInSalvo[]>;
  desafios?: Record<string, DecisaoDoDesafio>;
  /** PDI montado aqui: qual objetivo e quando. */
  pdis?: Record<number, { objetivo: number; quando: number }>;
  rankingParaLideres?: boolean;
}

@Service()
export class EscolhasRh {
  private readonly estado = signal<EscolhasDaEmpresa>({});
  private empresaId: number | null = null;

  readonly atual = this.estado.asReadonly();

  usar(empresaId: number): void {
    if (this.empresaId === empresaId) return;
    this.empresaId = empresaId;
    this.estado.set(armazenamento.ler<EscolhasDaEmpresa>(this.chave()) ?? {});
  }

  mudar(mudanca: (atual: EscolhasDaEmpresa) => EscolhasDaEmpresa): void {
    this.estado.update(mudanca);
    if (this.empresaId !== null) armazenamento.gravar(this.chave(), this.estado());
  }

  private chave(): string {
    return `rh:escolhas:${this.empresaId}`;
  }
}
