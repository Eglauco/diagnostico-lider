import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useEffect } from 'react';

import { abrirCaixa, fecharCaixa } from '@/api/caixa-de-saida';
import { esquecerMensagens, vigiarSeSaemDoAr } from '@/api/mensagens';
import { useSessao } from '@/api/sessao';

import { anotarCaminho } from './abrir';
import { useMensagensNoAr } from './icone';

/**
 * As mensagens enquanto o app está aberto, sem nada na tela: o que a pessoa escreveu sem internet, que sai quando ela volta. A
 * linha com o servidor é a do app inteiro (ui/ouvinte-ao-vivo.tsx). Sair da conta fecha a caixa.
 */
export function OuvinteDasMensagens() {
  const { situacao, pessoa } = useSessao();
  const consultas = useQueryClient();
  const noAr = useMensagensNoAr();
  const email = situacao === 'dentro' && noAr ? pessoa?.email : undefined;
  const caminho = usePathname();

  useEffect(() => anotarCaminho(caminho), [caminho]);

  useEffect(() => {
    vigiarSeSaemDoAr(consultas);
    return () => vigiarSeSaemDoAr(null);
  }, [consultas]);

  useEffect(() => {
    if (!email) return;
    abrirCaixa(email, consultas);
    return () => {
      fecharCaixa();
      esquecerMensagens();
    };
  }, [email, consultas]);

  return null;
}
