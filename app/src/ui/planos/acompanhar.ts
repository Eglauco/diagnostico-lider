import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { compraACaminho } from '@/api/compras';
import { oPlanoEstaMudando, useConferirOPlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { quandoOPlanoMudar } from '@/api/tempo-real';
import { VENDE_NO_APP } from '@/dominio/planos';

import { tocar } from '../base';
import { avisarNoApp } from '../recado-do-app';

/** Aqui, a própria tela mostra que tudo se abriu. */
const TELAS_DO_PLANO = ['/planos', '/meu-plano', '/tudo-aberto'];

/**
 * O plano muda fora do app (a pessoa assina no site, o pagamento passa, a equipe abre tudo para ela). Com o app na frente, o servidor avisa
 * na hora; de volta para o app, ele pergunta de novo. Se mudou, lê outra vez o catálogo, que é onde estão os cadeados, e a página do plano.
 * Vale também quando o app não fala de planos. Fica na raiz, sem desenhar nada: assim, o resto dela não se redesenha junto.
 *
 * Quem conta à pessoa, no app que vende: um recado, onde ela estiver. No que não vende, é AssinouNoSite.
 */
export function AcompanhaOPlano(): null {
  useConferirOPlano();
  const { pessoa, atualizar } = useSessao();
  const plano = pessoa?.plano;
  const consultas = useQueryClient();
  const caminho = usePathname();
  const comPlanos = !!plano;
  const completo = plano?.completo;
  const pago = plano?.pago;

  const perguntar = useRef(atualizar);
  useEffect(() => {
    perguntar.current = atualizar;
  }, [atualizar]);
  useEffect(() => {
    if (!comPlanos) return;
    // Sem internet, fica o que já se sabia.
    const agora = () => void perguntar.current().catch(() => undefined);
    const voltou = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') agora();
    });
    const pararDeOuvir = quandoOPlanoMudar(() => {
      agora();
      void consultas.invalidateQueries({ queryKey: ['planos'] });
    });
    return () => {
      voltou.remove();
      pararDeOuvir();
    };
  }, [comPlanos, consultas]);

  const era = useRef(completo);
  useEffect(() => {
    if (era.current !== undefined && completo !== undefined && era.current !== completo && !oPlanoEstaMudando()) {
      const lidos = Promise.all(
        [['catalogo'], ['planos']].map((queryKey) => consultas.invalidateQueries({ queryKey })),
      );
      if (completo && VENDE_NO_APP && !compraACaminho() && !TELAS_DO_PLANO.includes(caminho)) {
        // O recado vem com os conteúdos já abertos na tela, e não ao lado de um cadeado.
        void lidos.then(() => {
          tocar(true);
          avisarNoApp({ texto: `O ${pago} abriu tudo para você.` });
        });
      }
    }
    era.current = completo;
  }, [completo, pago, caminho, consultas]);
  return null;
}
