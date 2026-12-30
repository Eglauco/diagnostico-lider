import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { pessoaDoApp } from '@/dominio/diagnostico';
import { VERSAO_DOS_TERMOS } from '@/dominio/termos';

import * as cofre from './armazenamento';
import { esvaziarCaixa } from './caixa-de-saida';
import { api, ErroDaApi, ouvir, usarToken } from './cliente';
import { esquecerDenuncias } from './comunidade';
import { conferirPush, soltarEndereco } from './push';
import { apagarRascunhosDe } from './rascunhos';
import { quandoARedeVoltar } from './rede';
import { esvaziarSuporte } from './suporte';
import type { Pessoa, SessaoDoApp } from './tipos';

const CHAVE_DO_TOKEN = 'acesso.portal';

/** O app abriu sem internet: de quanto em quanto tempo ele pergunta de novo quem está nele. */
const PERGUNTAR_A_CADA = 15_000;

type Situacao = 'abrindo' | 'fora' | 'dentro';

export type Finalidade = 'CADASTRO' | 'SENHA' | 'EXCLUSAO';

interface ContextoDaSessao {
  situacao: Situacao;
  pessoa: Pessoa | null;
  /** O primeiro nome, para "Continuar assistindo como Ana". */
  primeiroNome: string;
  entrar(email: string, senha: string): Promise<void>;
  pedirCodigo(email: string, finalidade: Finalidade): Promise<void>;
  /** Só com a caixa dos Termos marcada: a versão deles vai junto. */
  criarConta(dados: { email: string; codigo: string; nome: string; senha: string }): Promise<void>;
  /** Quem já tinha conta aceita os Termos de agora. */
  aceitarTermos(): Promise<void>;
  redefinirSenha(dados: { email: string; codigo: string; senha: string }): Promise<void>;
  /** Exclui a conta de vez com o código do e-mail e volta para a tela de entrar, com o aviso de que ela saiu. */
  excluirConta(dados: { email: string; codigo: string }): Promise<void>;
  /** O recado para a tela de entrar (a conta que acabou de sair); null sem recado. */
  recado: string | null;
  esquecerRecado(): void;
  sair(): Promise<void>;
  /** Lê de novo quem está no app (depois de mudar o nome ou a foto no Meu perfil). */
  atualizar(): Promise<void>;
}

const Contexto = createContext<ContextoDaSessao | null>(null);

export function useSessao(): ContextoDaSessao {
  const sessao = use(Contexto);
  if (!sessao) throw new Error('useSessao fora do ProvedorDaSessao');
  return sessao;
}

/**
 * Quem está no app. O token fica no cofre do aparelho e vai no cabeçalho de cada chamada; ao abrir, o app confere
 * com o servidor (/api/portal/sessao) se ele ainda vale. Sair apaga o token daqui e do servidor, e limpa o que
 * ficou em memória (nada de um líder aparece para o próximo).
 */
export function ProvedorDaSessao({ children }: { children: ReactNode }) {
  const consultas = useQueryClient();
  const [situacao, setSituacao] = useState<Situacao>('abrindo');
  const [pessoa, setPessoa] = useState<Pessoa | null>(null);
  const [recado, setRecado] = useState<string | null>(null);

  const limpar = useCallback(async () => {
    usarToken(null);
    await cofre.apagar(CHAVE_DO_TOKEN);
    consultas.clear();
    esquecerDenuncias();
    setPessoa(null);
    setSituacao('fora');
  }, [consultas]);

  const comecar = useCallback(
    async (sessao: SessaoDoApp) => {
      usarToken(sessao.token);
      await cofre.gravar(CHAVE_DO_TOKEN, sessao.token);
      consultas.clear();
      setRecado(null);
      setPessoa(pessoaDoApp(sessao.pessoa));
      setSituacao('dentro');
    },
    [consultas],
  );

  useEffect(() => {
    ouvir({
      // Um token novo é um acesso novo: o push deste aparelho passa a valer por ele.
      tokenNovo: (token) => {
        void cofre.gravar(CHAVE_DO_TOKEN, token);
        void conferirPush(true);
      },
      semAcesso: () => void limpar(),
    });
    let vivo = true;
    void (async () => {
      const guardado = await cofre.ler(CHAVE_DO_TOKEN);
      if (!guardado) {
        if (vivo) setSituacao('fora');
        return;
      }
      usarToken(guardado);
      try {
        const { pessoa: quem } = await api<{ pessoa: Pessoa | null }>('/api/portal/sessao');
        if (!vivo) return;
        if (quem) {
          setPessoa(pessoaDoApp(quem));
          setSituacao('dentro');
        } else {
          await limpar();
        }
      } catch {
        // Sem rede ao abrir: entra com o que tem; as telas mostram o aviso de conexão e tentam de novo.
        if (vivo) setSituacao('dentro');
      }
    })();
    return () => {
      vivo = false;
    };
  }, [limpar]);

  // Abriu sem internet: o app está dentro, mas ainda não sabe quem é (e sem isso não há mensagens, foto nem papel). Pergunta
  // de novo quando a rede volta, quando a pessoa volta para o app e de tempos em tempos.
  const semSaberQuem = situacao === 'dentro' && !pessoa;
  useEffect(() => {
    if (!semSaberQuem) return;
    let vivo = true;
    const perguntar = () =>
      void api<{ pessoa: Pessoa | null }>('/api/portal/sessao').then(
        ({ pessoa: quem }) => {
          if (!vivo) return;
          if (quem) setPessoa(pessoaDoApp(quem));
          else void limpar();
        },
        () => undefined,
      );
    const relogio = setInterval(perguntar, PERGUNTAR_A_CADA);
    const parar = quandoARedeVoltar(perguntar);
    const voltou = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') perguntar();
    });
    return () => {
      vivo = false;
      clearInterval(relogio);
      parar();
      voltou.remove();
    };
  }, [semSaberQuem, limpar]);

  const valor = useMemo<ContextoDaSessao>(
    () => ({
      situacao,
      pessoa,
      primeiroNome: pessoa?.nome.trim().split(/\s+/)[0] ?? '',
      async entrar(email, senha) {
        await comecar(await api<SessaoDoApp>('/api/app/v1/entrar', { metodo: 'POST', corpo: { email, senha } }));
      },
      async pedirCodigo(email, finalidade) {
        await api('/api/app/v1/codigo', { metodo: 'POST', corpo: { email, finalidade } });
      },
      async criarConta(dados) {
        const corpo = { ...dados, termos: VERSAO_DOS_TERMOS };
        await comecar(await api<SessaoDoApp>('/api/app/v1/cadastro', { metodo: 'POST', corpo }));
      },
      async aceitarTermos() {
        const { pessoa: quem } = await api<{ pessoa: Pessoa }>('/api/portal/termos', {
          metodo: 'POST',
          corpo: { versao: VERSAO_DOS_TERMOS },
        });
        // O servidor já tem Termos mais novos que os deste app: aceitar os de antes não adianta.
        if (quem.aceitarTermos)
          throw new ErroDaApi(409, 'Os Termos de uso mudaram. Atualize o aplicativo para ler e aceitar os de agora.');
        setPessoa(pessoaDoApp(quem));
      },
      async redefinirSenha(dados) {
        await comecar(await api<SessaoDoApp>('/api/app/v1/senha', { metodo: 'POST', corpo: dados }));
      },
      async excluirConta(dados) {
        await api('/api/app/v1/excluir-conta', { metodo: 'POST', corpo: dados });
        setRecado('Sua conta foi excluída, com tudo o que estava nela. A confirmação foi para o seu e-mail.');
        esvaziarCaixa(dados.email);
        esvaziarSuporte(dados.email);
        apagarRascunhosDe(dados.email);
        await limpar();
      },
      recado,
      esquecerRecado: () => setRecado(null),
      async sair() {
        try {
          await api('/api/app/v1/sair', { metodo: 'POST' });
        } catch {
          // Sem rede: o token sai daqui mesmo assim (e vence sozinho no servidor), e os avisos da conta param.
          await soltarEndereco();
        }
        await limpar();
      },
      async atualizar() {
        const { pessoa } = await api<{ pessoa: Pessoa | null }>('/api/portal/sessao');
        if (!pessoa) return limpar();
        const quem = pessoaDoApp(pessoa);
        // Nada mudou: fica o mesmo objeto, e as telas não se redesenham.
        setPessoa((antes) => (JSON.stringify(antes) === JSON.stringify(quem) ? antes : quem));
      },
    }),
    [situacao, pessoa, recado, comecar, limpar],
  );

  return <Contexto value={valor}>{children}</Contexto>;
}
