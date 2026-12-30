import { IMAGE_LOADER } from '@angular/common';
import { inject, Injector } from '@angular/core';
import { CanActivateFn, ResolveFn, Routes } from '@angular/router';

import { DIAGNOSTICO_INDIVIDUAL } from '../compartilhado/nomes';
import { CatalogoDoPortal } from './catalogo-do-portal';
import { comCatalogo, exigeConta, exigeTermos, semConta, soConteudoAberto } from './conta/guardas';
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

/**
 * O mentor tem uma página só: o endereço do perfil dele na comunidade (dos posts, do ranking e de links antigos) leva
 * a ela, já na parte da comunidade. Se o servidor demora, o perfil abre e leva depois (perfil-pagina.ts).
 */
const mentorNaPaginaDele: CanActivateFn = async (rota) => {
  const injetor = inject(Injector);
  const codigo = rota.paramMap.get('id');
  if (!codigo) return true;
  const [{ ComunidadeDoPortal }, { CaminhoDoPerfil }] = await Promise.all([
    import('./comunidade/comunidade-do-portal'),
    import('./comunidade/para-o-perfil'),
  ]);
  const perfil = injetor
    .get(ComunidadeDoPortal)
    .lerPerfil(codigo)
    .catch(() => null);
  const espera = new Promise<null>((fim) => setTimeout(() => fim(null), 1500));
  const p = await Promise.race([perfil, espera]);
  return (p && injetor.get(CaminhoDoPerfil).doMentor(p.membro)) ?? true;
};

/** A aba do navegador com o nome da categoria (Trilhas, Palestras… do cadastro do painel). */
const tituloDaCategoria: ResolveFn<string> = (rota) => {
  const c = inject(CatalogoDoPortal).categoria(rota.paramMap.get('categoria'));
  return c ? `${c.plural} · Portal do Líder` : 'Página não encontrada · Portal do Líder';
};

/**
 * Portal do Líder: /portal-lider, só para quem tem conta: a que a própria pessoa cria, como no app, a do cadastro de
 * mentor e a da equipe do painel. Entrar, criar a conta e trocar a senha ficam de
 * fora do layout; o player (tela cheia) e a avaliação dos módulos também, sem o cabeçalho, e o link
 * de parar o resumo semanal (sem conta). A equipe do painel entra direto, como os líderes (o portal é um só). As
 * outras páginas dividem o cabeçalho, o rodapé e a janela de detalhes (?t=). Todas com conta leem o
 * catálogo publicado antes de abrir (comCatalogo). Quem ainda não aceitou os Termos de uso só abre as que têm
 * data.semAceite (os certificados, o Suporte e Meu plano): nas outras, o layout mostra a tela do aceite.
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
        title: 'Criar a conta · Portal do Líder',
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
      // A escolha da empresa da equipe saiu em 20/12/2026 (o portal é um só): o endereço antigo leva ao início.
      { path: 'ver-como', redirectTo: '/portal-lider' },
      {
        // Trocar de aula só muda o ?aula=: a trava confere de novo.
        path: 'assistir/:id',
        title: 'Assistir · Portal do Líder',
        canActivate: [exigeConta, exigeTermos, comCatalogo, soConteudoAberto],
        runGuardsAndResolvers: 'pathParamsOrQueryParamsChange',
        loadComponent: () => import('./player/player-pagina').then((m) => m.PlayerPagina),
      },
      {
        path: 'avaliacao/:id/:modulo',
        title: 'Avaliação · Portal do Líder',
        canActivate: [exigeConta, exigeTermos, comCatalogo, soConteudoAberto],
        loadComponent: () => import('./prova/prova-pagina').then((m) => m.ProvaPagina),
      },
      {
        path: '',
        canActivate: [exigeConta, comCatalogo],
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
            // A curva é a do diagnóstico individual: com ele desligado, um link guardado leva à Minha jornada.
            path: 'minha-jornada/curva',
            ...(DIAGNOSTICO_INDIVIDUAL
              ? {
                  title: 'Sua curva · Minha jornada · Portal do Líder',
                  loadComponent: () => import('./jornada/curva-pagina').then((m) => m.CurvaPagina),
                }
              : { redirectTo: '/portal-lider/minha-jornada' }),
          },
          {
            path: 'minha-jornada/certificados',
            title: 'Seus certificados · Minha jornada · Portal do Líder',
            data: { semAceite: true },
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
            data: { presoEmbaixo: 'numa-coluna' },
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
          // A tela do plano pago, para onde vai todo "Desbloquear" (?conteudo= diz o que a pessoa tocou), e o plano dela (?assinatura= é a volta da página do pagamento). Quem
          // ainda não aceitou uma versão nova dos Termos chega ao plano: dá para cancelar a qualquer hora.
          {
            path: 'planos',
            title: 'Planos · Portal do Líder',
            data: { semAvisos: true, presoEmbaixo: 'sempre' },
            loadComponent: () => import('./planos/planos-pagina').then((m) => m.PlanosPagina),
          },
          {
            path: 'meu-plano',
            title: 'Meu plano · Portal do Líder',
            data: { semAceite: true, semAvisos: true },
            loadComponent: () => import('./planos/meu-plano-pagina').then((m) => m.MeuPlanoPagina),
          },
          // As perguntas das aulas: as suas e a tela dos mentores, para responder.
          {
            path: 'minhas-perguntas',
            title: 'Minhas perguntas · Portal do Líder',
            loadComponent: () =>
              import('./comunidade/minhas-perguntas-pagina').then((m) => m.MinhasPerguntasPagina),
          },
          {
            path: 'mentor',
            title: 'Perguntas das aulas · Portal do Líder',
            loadComponent: () => import('./mentor/mentor-pagina').then((m) => m.MentorPagina),
          },
          // A Comunidade (/api/portal/comunidade): o mural da sua comunidade (com as janelas da conversa e do
          // "Escrever"), a página de uma conversa, o perfil de cada líder (com a janela "Editar perfil") e a decisão da
          // moderação sobre algo seu (o aviso do sino leva até ela). O trio saiu por enquanto (14/12): trio-pagina.ts e
          // relato-pagina.ts ficam no projeto, fora das rotas.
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
            data: { presoEmbaixo: 'sempre' },
            loadComponent: () =>
              import('./comunidade/conversa-pagina').then((m) => m.ConversaPagina),
          },
          {
            path: 'comunidade/lider/:id',
            canActivate: [mentorNaPaginaDele],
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
          // O Suporte: começar um atendimento, a conversa com a equipe e "Meus atendimentos". Uma página só para os três
          // (ela lê o endereço): a primeira mensagem vira a conversa sem refazer a tela. Numa coluna só, ela tem o topo dela.
          // Se os conteúdos não vieram, ela abre assim mesmo (semCatalogo).
          {
            path: 'suporte',
            title: 'Suporte · Portal do Líder',
            loadComponent: () => import('./suporte/suporte-pagina').then((m) => m.SuportePagina),
            children: ['', 'atendimentos', ':id'].map((path) => ({
              path,
              title: path === 'atendimentos' ? 'Meus atendimentos · Portal do Líder' : undefined,
              pathMatch: 'full' as const,
              data: { telaCheia: true, semCabecalho: true, semCatalogo: true, semAceite: true },
              children: [],
            })),
          },
          // As Mensagens: a lista e, ao lado (no celular, por cima), a conversa com um líder (o código do perfil dele),
          // os pedidos, uma mensagem nova e os ajustes. A tela tem a altura da janela, sem o rodapé (telaCheia) e, no
          // celular com algo aberto, sem o cabeçalho do portal (semCabecalho).
          {
            path: 'mensagens',
            title: 'Mensagens · Portal do Líder',
            data: { telaCheia: true },
            loadComponent: () =>
              import('./mensagens/mensagens-pagina').then((m) => m.MensagensPagina),
            children: [
              {
                path: '',
                pathMatch: 'full',
                loadComponent: () =>
                  import('./mensagens/inicio-das-mensagens').then((m) => m.InicioDasMensagens),
              },
              {
                path: 'nova',
                title: 'Nova mensagem · Portal do Líder',
                data: { semCabecalho: true },
                loadComponent: () => import('./mensagens/nova-pagina').then((m) => m.NovaPagina),
              },
              {
                path: 'pedidos',
                title: 'Pedidos de conversa · Portal do Líder',
                data: { semCabecalho: true },
                loadComponent: () =>
                  import('./mensagens/pedidos-pagina').then((m) => m.PedidosPagina),
              },
              {
                path: 'ajustes',
                title: 'Ajustes das mensagens · Portal do Líder',
                data: { semCabecalho: true },
                loadComponent: () =>
                  import('./mensagens/ajustes-pagina').then((m) => m.AjustesPagina),
              },
              {
                path: 'ajustes/bloqueadas',
                title: 'Pessoas bloqueadas · Portal do Líder',
                data: { semCabecalho: true },
                loadComponent: () =>
                  import('./mensagens/bloqueadas-pagina').then((m) => m.BloqueadasPagina),
              },
              {
                path: 'ajustes/cuidados',
                title: 'Como cuidamos das suas mensagens · Portal do Líder',
                data: { semCabecalho: true },
                loadComponent: () =>
                  import('./mensagens/cuidados-pagina').then((m) => m.CuidadosPagina),
              },
              // O nome de quem está na conversa não vai para o título: ele ficaria no histórico do navegador.
              {
                path: ':codigo',
                title: 'Mensagens · Portal do Líder',
                data: { semCabecalho: true },
                loadComponent: () =>
                  import('./mensagens/conversa-pagina').then((m) => m.ConversaPagina),
              },
            ],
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
