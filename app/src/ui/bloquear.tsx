import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { bloquear } from '@/api/comunidade';
import { ErroDaApi } from '@/api/cliente';
import { primeiroNome } from '@/dominio/catalogo';

import { tocar } from './base';
import { Dialogo } from './dialogo';

/** O líder a bloquear: o código do perfil e o nome que aparece. */
export interface AlvoParaBloquear {
  codigo: string;
  nome: string;
}

/**
 * Confirma o bloqueio de um líder (Apple 1.2 e Google pedem nos apps com conteúdo de outras pessoas). Depois do
 * bloqueio, nenhum dos dois manda mensagem nem vê mais as conversas, as respostas e o perfil do outro; quem foi bloqueado
 * não fica sabendo, e a equipe da comunidade fica. Não depende de ter aceitado as regras da comunidade.
 */
export function DialogoDeBloqueio({
  alvo,
  aoFechar,
  aoBloquear,
}: {
  alvo: AlvoParaBloquear | null;
  aoFechar: () => void;
  /** Depois do bloqueio (a tela do perfil ou da conversa do bloqueado volta). */
  aoBloquear?: (alvo: AlvoParaBloquear) => void;
}) {
  const consultas = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // O nome continua no diálogo enquanto ele fecha (o alvo já saiu).
  const [ultimo, setUltimo] = useState(alvo);
  if (alvo && alvo !== ultimo) setUltimo(alvo);
  const nome = primeiroNome((alvo ?? ultimo)?.nome ?? '');

  async function confirmar() {
    if (!alvo) return;
    setEnviando(true);
    setErro(null);
    try {
      await bloquear(consultas, alvo.codigo, true);
      tocar(true);
      aoFechar();
      aoBloquear?.(alvo);
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Não deu para bloquear agora. Confira a conexão e tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialogo
      aberto={!!alvo}
      titulo={`Bloquear ${nome}?`}
      texto={`Vocês deixam de se falar e de ver as conversas, as respostas e o perfil um do outro, e os avisos de um não chegam ao outro. A equipe da comunidade fica sabendo do bloqueio; a pessoa, não. Você pode desbloquear quando quiser, em Pessoas bloqueadas.`}
      sim="Bloquear"
      nao="Cancelar"
      perigo
      carregando={enviando}
      erro={erro}
      aoConfirmar={() => void confirmar()}
      aoFechar={() => {
        setErro(null);
        aoFechar();
      }}
    />
  );
}
