import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ContasDeTeste, contasDeTesteInterceptor } from './contas-de-teste';

describe('A chave "contas de teste"', () => {
  const recarregar = vi.fn();
  let guardado: Map<string, string>;

  /** Uma página nova na mesma aba: o que foi guardado continua, e o serviço nasce de novo. */
  function abrirAPagina(armazenamento: object = daAba()) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([contasDeTesteInterceptor])),
        provideHttpClientTesting(),
        {
          provide: DOCUMENT,
          useValue: {
            cookie: '',
            defaultView: { sessionStorage: armazenamento, location: { reload: recarregar } },
          },
        },
      ],
    });
    return {
      contas: TestBed.inject(ContasDeTeste),
      http: TestBed.inject(HttpClient),
      servidor: TestBed.inject(HttpTestingController),
    };
  }

  function daAba() {
    return {
      getItem: (chave: string) => guardado.get(chave) ?? null,
      setItem: (chave: string, valor: string) => void guardado.set(chave, valor),
      removeItem: (chave: string) => void guardado.delete(chave),
    };
  }

  beforeEach(() => {
    guardado = new Map();
    recarregar.mockClear();
  });

  it('começa desligada, e as chamadas vão como estão', () => {
    const { contas, http, servidor } = abrirAPagina();
    expect(contas.ligada()).toBe(false);

    http.get('/api/admin/loja/resumo').subscribe();
    servidor.expectOne('/api/admin/loja/resumo');
    expect(contas.endereco('/api/admin/loja/pedidos.xlsx?situacao=todos')).toBe(
      '/api/admin/loja/pedidos.xlsx?situacao=todos',
    );
    servidor.verify();
  });

  it('trocar carrega a página de novo, e só a página nova vê a mudança', () => {
    const antes = abrirAPagina().contas;
    antes.trocar(true);
    expect(recarregar).toHaveBeenCalledOnce();
    expect(antes.ligada()).toBe(false);

    const depois = abrirAPagina().contas;
    expect(depois.ligada()).toBe(true);
    depois.trocar(false);
    expect(abrirAPagina().contas.ligada()).toBe(false);
  });

  it('ligada, leva teste=true em toda chamada do painel, sem perder os outros parâmetros', () => {
    abrirAPagina().contas.trocar(true);
    const { http, servidor } = abrirAPagina();

    http.get('/api/admin/comunidade/fila', { params: { quem: 'equipe' } }).subscribe();
    servidor.expectOne('/api/admin/comunidade/fila?quem=equipe&teste=true');
    http.get('/api/admin/loja/pedidos?situacao=todos').subscribe();
    servidor.expectOne('/api/admin/loja/pedidos?situacao=todos&teste=true');
    http.post('/api/admin/comunidade/bloqueios/rui-a1b2/visto', null).subscribe();
    servidor.expectOne('/api/admin/comunidade/bloqueios/rui-a1b2/visto?teste=true');
    servidor.verify();
  });

  it('ligada, não toca no que não é da API do painel', () => {
    abrirAPagina().contas.trocar(true);
    const { contas, http, servidor } = abrirAPagina();

    for (const url of ['/api/auth/sessao', '/api/portal/sessao', '/api/administracao']) {
      http.get(url).subscribe();
      servidor.expectOne(url);
      expect(contas.endereco(url)).toBe(url);
    }
    expect(contas.endereco('blob:http://localhost/123')).toBe('blob:http://localhost/123');
    servidor.verify();
  });

  it('ligada, o endereço de um arquivo leva o parâmetro, com ou sem outros', () => {
    abrirAPagina().contas.trocar(true);
    const { contas } = abrirAPagina();
    expect(contas.endereco('/api/admin/diagnosticos/7/relatorio.pdf')).toBe(
      '/api/admin/diagnosticos/7/relatorio.pdf?teste=true',
    );
    expect(contas.endereco('/api/admin/empresas/3/relatorio.pdf?visualizar=true')).toBe(
      '/api/admin/empresas/3/relatorio.pdf?visualizar=true&teste=true',
    );
  });

  it('com o armazenamento bloqueado no navegador, fica desligada', () => {
    const bloqueado = {
      getItem: () => {
        throw new Error('bloqueado');
      },
    };
    expect(abrirAPagina(bloqueado).contas.ligada()).toBe(false);
  });
});
