import { DecimalPipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, DestroyRef, ElementRef, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { baixarArquivo } from '../../compartilhado/download';
import { estiloFaixa, ORDEM_FAIXAS } from '../../compartilhado/faixas';
import { quando } from '../../compartilhado/formatos';
import { ContasDeTeste } from '../acesso/contas-de-teste';
import { API_ADMIN } from '../admin-modelos';
import { TEMA_PADRAO } from '../cores/cores';
import { EmpresaAtual } from '../empresa/empresa-atual';
import { KitQr } from '../qr/kit-qr';

/** Um palco (uma palestra) da empresa, com o resumo da sala até agora. */
export interface PalcoItem {
  id: number;
  codigo: string;
  titulo: string;
  aberto: boolean;
  criadoEm: string;
  criadoPor: string | null;
  encerradoEm: string | null;
  respostas: number;
  /** O índice médio da sala (null sem respostas). */
  media: number | null;
  /** Código da faixa → quantas pessoas. */
  porFaixa: Record<string, number>;
  /** O endereço da plateia (vai no QR Code) e o do telão (abre sem login). */
  link: string;
  linkTelao: string;
}

type Aviso = { tipo: 'ok' | 'erro'; texto: string };

/** O que a confirmação vai fazer: excluir o palco ou zerar as respostas dele. */
type Confirmacao = { acao: 'excluir' | 'zerar'; palco: PalcoItem };

/** A cada quantos milissegundos o resumo se atualiza sozinho enquanto o palco recebe respostas. */
const ATUALIZAR = 10_000;

/**
 * A aba Palco da empresa: cria o palco antes da palestra (o QR Code e o link do telão saem na
 * hora), zera as respostas de teste e mostra o resumo da sala, com a planilha das respostas.
 */
@Component({
  selector: 'app-admin-palco',
  imports: [DecimalPipe, KitQr],
  styleUrl: '../admin.css',
  templateUrl: './admin-palco.html',
})
export class AdminPalco {
  private readonly http = inject(HttpClient);
  private readonly contas = inject(ContasDeTeste);
  private readonly atual = inject(EmpresaAtual);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly confirmacao = viewChild.required<ElementRef<HTMLDialogElement>>('confirmacao');

  protected readonly quando = quando;

  protected readonly palcos = httpResource<PalcoItem[]>(() => {
    const id = this.atual.id();
    return id ? `${API_ADMIN}/empresas/${id}/palcos` : undefined;
  });
  protected readonly lista = computed(() => (this.palcos.hasValue() ? this.palcos.value() : []));

  /** O palco aberto na tela: o mais recente, até a pessoa escolher outro. */
  protected readonly escolhido = linkedSignal<PalcoItem[], number | null>({
    source: this.lista,
    computation: (lista, anterior) => {
      const antes = anterior?.value;
      if (antes != null && lista.some((p) => p.id === antes)) return antes;
      return lista[0]?.id ?? null;
    },
  });
  protected readonly palco = computed(() => this.lista().find((p) => p.id === this.escolhido()) ?? null);

  /** As três faixas da sala, na ordem de sempre, com a cor e a quantidade. */
  protected readonly faixas = computed(() => {
    const porFaixa = this.palco()?.porFaixa ?? {};
    return ORDEM_FAIXAS.map((codigo) => ({ codigo, estilo: estiloFaixa(codigo)!, quantidade: porFaixa[codigo] ?? 0 }));
  });

  protected readonly nomeEmpresa = computed(() => (this.atual.empresa.hasValue() ? this.atual.empresa.value().nome : ''));
  protected readonly tema = computed(() => (this.atual.empresa.hasValue() ? this.atual.empresa.value().tema : TEMA_PADRAO));
  protected readonly logo = computed(() => (this.atual.empresa.hasValue() ? this.atual.empresa.value().logo : null));

  protected readonly aviso = signal<Aviso | null>(null);
  protected readonly copiado = signal<string | null>(null);
  protected readonly trabalhando = signal(false);

  // Diálogo de nome (novo palco ou renomear) -----------------------------------
  protected readonly modo = signal<'novo' | 'renomear'>('novo');
  protected readonly titulo = signal('');
  protected readonly erroTitulo = signal<string | null>(null);
  protected readonly confirmar = signal<Confirmacao | null>(null);

  constructor() {
    // Durante a palestra, o resumo acompanha quem chega sem precisar recarregar.
    const relogio = setInterval(() => {
      if (document.visibilityState === 'visible' && this.palco()?.aberto) this.palcos.reload();
    }, ATUALIZAR);
    inject(DestroyRef).onDestroy(() => clearInterval(relogio));
  }

  protected escolher(palco: PalcoItem) {
    this.escolhido.set(palco.id);
  }

  protected abrirNovo() {
    this.modo.set('novo');
    this.titulo.set('');
    this.erroTitulo.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected abrirRenomear(palco: PalcoItem) {
    this.modo.set('renomear');
    this.titulo.set(palco.titulo);
    this.erroTitulo.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected fecharDialogo() {
    this.dialogo().nativeElement.close();
  }

  protected digitouTitulo(evento: Event) {
    this.titulo.set((evento.target as HTMLInputElement).value);
    this.erroTitulo.set(null);
  }

  protected async salvarTitulo(evento: Event) {
    evento.preventDefault();
    const titulo = this.titulo().trim();
    if (titulo.length < 3) {
      this.erroTitulo.set('Dê um nome ao palco, como o nome do evento.');
      return;
    }
    const empresa = this.atual.id();
    if (!empresa || this.trabalhando()) return;
    this.trabalhando.set(true);
    try {
      if (this.modo() === 'novo') {
        const novo = await firstValueFrom(this.http.post<PalcoItem>(`${API_ADMIN}/empresas/${empresa}/palcos`, { titulo }));
        this.escolhido.set(novo.id);
        this.aviso.set({ tipo: 'ok', texto: 'Palco criado. O QR Code e o link do telão já funcionam.' });
      } else {
        const palco = this.palco();
        if (!palco) return;
        await firstValueFrom(this.http.put<PalcoItem>(`${API_ADMIN}/empresas/${empresa}/palcos/${palco.id}`, { titulo }));
        this.aviso.set({ tipo: 'ok', texto: 'Nome do palco atualizado.' });
      }
      this.palcos.reload();
      this.fecharDialogo();
    } catch (e) {
      const problema = problemaDe(e);
      this.erroTitulo.set(problema.campos?.['titulo'] ?? problema.detail ?? 'Não foi possível salvar agora.');
    } finally {
      this.trabalhando.set(false);
    }
  }

  protected async encerrarOuReabrir(palco: PalcoItem) {
    const empresa = this.atual.id();
    if (!empresa || this.trabalhando()) return;
    this.trabalhando.set(true);
    try {
      const acao = palco.aberto ? 'encerrar' : 'reabrir';
      await firstValueFrom(this.http.post(`${API_ADMIN}/empresas/${empresa}/palcos/${palco.id}/${acao}`, null));
      this.aviso.set({
        tipo: 'ok',
        texto: palco.aberto
          ? 'Respostas encerradas. O telão e o resumo continuam disponíveis.'
          : 'Respostas reabertas: o QR Code voltou a funcionar.',
      });
      this.palcos.reload();
    } catch (e) {
      this.aviso.set({ tipo: 'erro', texto: problemaDe(e).detail ?? 'Não foi possível mudar agora.' });
    } finally {
      this.trabalhando.set(false);
    }
  }

  protected pedirConfirmacao(acao: Confirmacao['acao'], palco: PalcoItem) {
    this.confirmar.set({ acao, palco });
    this.confirmacao().nativeElement.showModal();
  }

  protected fecharConfirmacao() {
    this.confirmacao().nativeElement.close();
  }

  protected async confirmou() {
    const pedido = this.confirmar();
    const empresa = this.atual.id();
    if (!pedido || !empresa || this.trabalhando()) return;
    const { acao, palco } = pedido;
    this.trabalhando.set(true);
    try {
      const base = `${API_ADMIN}/empresas/${empresa}/palcos/${palco.id}`;
      if (acao === 'excluir') {
        await firstValueFrom(this.http.delete(base));
        this.aviso.set({ tipo: 'ok', texto: `O palco “${palco.titulo}” foi excluído.` });
      } else {
        await firstValueFrom(this.http.delete(`${base}/respostas`));
        this.aviso.set({ tipo: 'ok', texto: 'Respostas zeradas. O QR Code e o link do telão continuam os mesmos.' });
      }
      this.palcos.reload();
    } catch (e) {
      this.aviso.set({ tipo: 'erro', texto: problemaDe(e).detail ?? 'Não foi possível concluir agora.' });
    } finally {
      this.trabalhando.set(false);
      this.fecharConfirmacao();
    }
  }

  protected async copiar(texto: string, qual: string) {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(qual);
      setTimeout(() => this.copiado.set(null), 2200);
    } catch {
      this.aviso.set({ tipo: 'erro', texto: `O navegador não deixou copiar. Copie à mão: ${texto}` });
    }
  }

  protected async baixarExcel(palco: PalcoItem) {
    const empresa = this.atual.id();
    if (!empresa || this.trabalhando()) return;
    this.trabalhando.set(true);
    try {
      const url = this.contas.endereco(`${API_ADMIN}/empresas/${empresa}/palcos/${palco.id}/respostas.xlsx`);
      await baixarArquivo(url, 'palco.xlsx');
    } catch {
      this.aviso.set({ tipo: 'erro', texto: 'Não foi possível gerar a planilha agora. Tente de novo.' });
    } finally {
      this.trabalhando.set(false);
    }
  }
}
