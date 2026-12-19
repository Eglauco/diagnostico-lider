import { IMAGE_LOADER } from '@angular/common';
import { inject, Injector } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';

import { CatalogoDoPortal } from './catalogo-do-portal';
import { comCatalogo, comVisao, exigeConta, semConta, soEquipe } from './conta/guardas';
import { carregarImagem } from './imagens';

const acesso = () => import('./conta/acesso-pagina').then((m) => m.AcessoPagina);

/** A aba do navegador com o nome do mentor (o catálogo já foi lido pela guarda comCatalogo). */
const tituloDoMentor: ResolveFn<string> = (rota) => {
  const m = inject(CatalogoDoPortal).mentorDaRota(rota.paramMap.get('mentor'));
  return m ? `${m.nome} · Mentores · Portal do Líder` : 'Mentores · Portal do Líder';
};

/**
 * A aba do navegador com o nome do item da Loja, quando a vitrine já foi lida (vindo da Loja). Num link
 * direto, fica "Loja" para não segurar a navegação.
 */
const tituloDoItem: ResolveFn<string> = (rota) => {
  const injetor = inject(Injector);
  return import('./loja/loja-do-portal').then((m) => {
    const item = injetor.get(m.LojaDoPortal).item(rota.paramMap.get('item'));
    return item ? `${item.nome} · Loja · Portal do Líder` : 'Loja · Portal do Líder';
  });
};

/**
 * A aba do navegador com o nome do líder do perfil da comunidade (GET /api/portal/comunidade/lideres/<codigo>; a
 * página aproveita a mesma leitura). Se o servidor demora ou falha, fica "Perfil" para não segurar a navegação.
 */
const tituloDoPerfil: ResolveFn<string> = async (rota) => {
  const injetor = inject(Injector);
  const codigo = rota.paramMap.get('id');
  const padrao = 'Perfil · Comunidade · Portal do Líder';
  if (!codigo) return padrao;
  const { ComunidadeDoPortal } = await import('./comunidade/comunidade-do-portal');
  const perfil = injetor
    .get(ComunidadeDoPortal)
    .lerPerfil(codigo)
    .catch(() => null);
  const espera = new Promise<null>((fim) => setTimeout(() => fim(null), 1500));
  const p = await Promise.race([perfil, espera]);
  return p ? `${p.membro.nome} · Comunidade · Portal do Líder` : padrao;
};

/** A aba do navegador com o nome da categoria (Trilhas, Palestras… do cadastro do painel). */
const tituloDaCategoria: ResolveFn<string> = (rota) => {
  const c = inject(CatalogoDoPortal).categoria(rota.paramMap.get('categoria'));
  return c ? `${c.plural} · Portal do Líder` : 'Página não encontrada · Portal do Líder';
};

/**
 * Portal do Líder: /portal-lider, só para quem tem conta (quem concluiu o diagnóstico, os gestores
 * que acompanham a avaliação e a equipe do painel). Entrar, criar o acesso e trocar a senha ficam de
 * fora do layout; o player (tela cheia) e a avaliação dos módulos também, sem o cabeçalho, e o link
 * de parar o resumo semanal (sem conta). A equipe do painel escolhe antes a empresa que quer ver (ver-como). As
 * outras páginas dividem o cabeçalho, o rodapé e a janela de detalhes (?t=). Todas com conta leem o
 * catálogo publicado antes de abrir (comCatalogo).
 */
export const ROTAS_PORTAL: Routes = [
  {
    path: '',
    providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
    children: [
      {
        path: 'entrar',
        title: 'Entrar · Portal do Líder',
        data: { modo: 'entrar' },
        canActivate: [semConta],
        loadComponent: acesso,
      },
      {
        path: 'criar-acesso',
        title: 'Criar acesso · Portal do Líder',
        data: { modo: 'criar' },
        canActivate: [semConta],
        loadComponent: acesso,
      },
      {
        path: 'esqueci-a-senha',
        title: 'Trocar a senha · Portal do Líder',
        data: { modo: 'senha' },
        loadComponent: acesso,
      },
      // O link do fim do resumo semanal: abre com ou sem conta (o token do e-mail basta) e só muda algo
      // com um toque (os filtros de segurança das empresas abrem os links sozinhos).
      {
        path: 'descadastro',
        title: 'Resumo semanal · Portal do Líder',
        loadComponent: () => import('./avisos/descadastro-pagina').then((m) => m.DescadastroPagina),
      },
      // A equipe do painel escolhe a empresa que quer ver (logo depois de entrar, e no "Trocar" do alto do portal).
      {
        path: 'ver-como',
        title: 'Escolher a empresa · Portal do Líder',
        canActivate: [exigeConta, soEquipe],
        loadComponent: () => import('./conta/ver-como-pagina').then((m) => m.VerComoPagina),
      },
      {
        path: 'assistir/:id',
        title: 'Assistir · Portal do Líder',
        canActivate: [exigeConta, comVisao, comCatalogo],
        loadComponent: () => import('./player/player-pagina').then((m) => m.PlayerPagina),
      },
      {
        path: 'avaliacao/:id/:modulo',
        title: 'Avaliação · Portal do Líder',
        canActivate: [exigeConta, comVisao, comCatalogo],
        loadComponent: () => import('./prova/prova-pagina').then((m) => m.ProvaPagina),
      },
      {
        path: '',
        canActivate: [exigeConta, comVisao, comCatalogo],
        loadComponent: () => import('./portal-layout').then((m) => m.PortalLayout),
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Início · Portal do Líder',
            loadComponent: () => import('./paginas/inicio-pagina').then((m) => m.InicioPagina),
          },
          {
            path: 'em-alta',
            title: 'Em alta · Portal do Líder',
            loadComponent: () => import('./paginas/em-alta-pagina').then((m) => m.EmAltaPagina),
          },
          {
            path: 'minha-jornada',
            title: 'Minha jornada · Portal do Líder',
            loadComponent: () =>
              import('./paginas/minha-jornada-pagina').then((m) => m.MinhaJornadaPagina),
          },
          // As páginas de cada parte da jornada (o "Ver…" dos cartões).
          {
            path: 'minha-jornada/ritmo',
            title: 'Seu ritmo · Minha jornada · Portal do Líder',
            loadComponent: () => import('./jornada/ritmo-pagina').then((m) => m.RitmoPagina),
          },
          {
            path: 'minha-jornada/avaliacoes',
            title: 'Suas avaliações · Minha jornada · Portal do Líder',
            loadComponent: () =>
              import('./jornada/avaliacoes-pagina').then((m) => m.AvaliacoesPagina),
          },
          {
            path: 'minha-jornada/curva',
            title: 'Sua curva · Minha jornada · Portal do Líder',
            loadComponent: () => import('./jornada/curva-pagina').then((m) => m.CurvaPagina),
          },
          {
            path: 'minha-jornada/certificados',
            title: 'Seus certificados · Minha jornada · Portal do Líder',
            loadComponent: () =>
              import('./jornada/certificados-pagina').then((m) => m.CertificadosPagina),
          },
          {
            path: 'ranking',
            title: 'Ranking · Portal do Líder',
            loadComponent: () => import('./ranking/ranking-pagina').then((m) => m.RankingPagina),
          },
          {
            path: 'loja',
            title: 'Loja · Portal do Líder',
            loadComponent: () => import('./loja/loja-pagina').then((m) => m.LojaPagina),
          },
          {
            path: 'loja/pedidos',
            title: 'Meus pedidos · Loja · Portal do Líder',
            loadComponent: () => import('./loja/pedidos-pagina').then((m) => m.PedidosPagina),
          },
          {
            path: 'loja/extrato',
            title: 'Extrato · Loja · Portal do Líder',
            loadComponent: () => import('./loja/extrato-pagina').then((m) => m.ExtratoPagina),
          },
          {
            path: 'loja/:item',
            title: tituloDoItem,
            loadComponent: () =>
              import('./loja/item-da-loja-pagina').then((m) => m.ItemDaLojaPagina),
          },
          // A Loja se chamava Store até 18/12: os endereços antigos (/portal-lider/store, /store/pedidos,
          // /store/extrato e /store/<item>), que e-mails e avisos já enviados ainda trazem, levam ao mesmo lugar
          // na Loja. O redirecionamento relativo troca só o "store" e mantém o resto do caminho, a consulta (?) e
          // o fragmento (#).
          { path: 'store', redirectTo: 'loja' },
          {
            path: 'temas',
            title: 'Temas · Portal do Líder',
            loadComponent: () => import('./paginas/temas-pagina').then((m) => m.TemasPagina),
          },
          {
            path: 'mentores',
            title: 'Mentores · Portal do Líder',
            loadComponent: () => import('./paginas/mentores-pagina').then((m) => m.MentoresPagina),
          },
          {
            path: 'mentores/:mentor',
            title: tituloDoMentor,
            loadComponent: () => import('./paginas/mentor-pagina').then((m) => m.MentorPagina),
          },
          {
            path: 'avisos',
            title: 'Avisos · Portal do Líder',
            loadComponent: () => import('./avisos/avisos-pagina').then((m) => m.AvisosPagina),
          },
          {
            path: 'avisos/preferencias',
            title: 'Avisos e e-mails · Portal do Líder',
            loadComponent: () =>
              import('./avisos/preferencias-pagina').then((m) => m.PreferenciasPagina),
          },
          {
            path: 'busca',
            title: 'Busca · Portal do Líder',
            loadComponent: () => import('./paginas/busca-pagina').then((m) => m.BuscaPagina),
          },
          {
            path: 'meu-perfil',
            title: 'Meu perfil · Portal do Líder',
            loadComponent: () =>
              import('./perfil/meu-perfil-pagina').then((m) => m.MeuPerfilPagina),
          },
          // A Comunidade (/api/portal/comunidade): o mural da sua comunidade (com as janelas da conversa e do
          // "Escrever"), a página de uma conversa, o perfil de cada líder (com a janela "Editar perfil") e a decisão da
          // moderação sobre algo seu (o aviso do sino leva até ela). O trio saiu por enquanto (14/12): trio-pagina.ts e
          // relato-pagina.ts ficam no projeto, fora das rotas. As perguntas ao mentor ficam só na aula (o painel
          // Perguntas do player).
          {
            path: 'comunidade',
            title: 'Comunidade · Portal do Líder',
            loadComponent: () => import('./comunidade/mural-pagina').then((m) => m.MuralPagina),
          },
          // A busca da comunidade: líderes, rodas de conteúdo e conversas (?q=, ?tipo=).
          {
            path: 'comunidade/busca',
            title: 'Busca na comunidade · Portal do Líder',
            loadComponent: () =>
              import('./comunidade/resultados-da-busca').then((m) => m.ResultadosDaBusca),
          },
          {
            path: 'comunidade/conversa/:id',
            title: 'Conversa · Comunidade · Portal do Líder',
            loadComponent: () =>
              import('./comunidade/conversa-pagina').then((m) => m.ConversaPagina),
          },
          {
            path: 'comunidade/lider/:id',
            title: tituloDoPerfil,
            loadComponent: () => import('./comunidade/perfil-pagina').then((m) => m.PerfilPagina),
          },
          {
            path: 'comunidade/moderacao/:id',
            title: 'Moderação · Comunidade · Portal do Líder',
            loadComponent: () =>
              import('./comunidade/moderacao-pagina').then((m) => m.ModeracaoPagina),
          },
          // O "Escrever" virou uma janela por cima do mural (?escrever=1): o endereço antigo leva até ela, com o
          // conteúdo que ele trazia.
          {
            path: 'comunidade/escrever',
            redirectTo: ({ queryParams }) =>
              `/portal-lider/comunidade?${new URLSearchParams({ ...queryParams, escrever: '1' })}`,
          },
          // A página de cada categoria (/portal-lider/trilhas…). Fica por último: os endereços acima
          // valem antes (o painel não deixa uma categoria usar um deles).
          {
            path: ':categoria',
            title: tituloDaCategoria,
            loadComponent: () => import('./paginas/vitrine-pagina').then((m) => m.VitrinePagina),
          },
        ],
      },
    ],
  },
];
