import { primeiroNomeDe } from '@/dominio/comunidade';
import { naoEstaRecebendo, type SituacaoComAlguem } from '@/dominio/mensagens';
import { Botao, Texto } from '@/ui/base';
import type { ItemDaFolha } from '@/ui/folha';
import { useMedidas } from '@/ui/medidas';
import { cor } from '@/ui/tema';

import { abrirConversa } from './abrir';

/** O que o botão diz conforme o que já existe entre os dois. */
const ROTULO: Partial<Record<SituacaoComAlguem['situacao'], string>> = {
  'pedido-recebido': 'Ver o pedido de conversa',
  'pedido-enviado': 'Ver o seu pedido',
};

/**
 * "Mandar mensagem", no perfil de um líder: leva à conversa (ou a começar uma). De quem não está recebendo, uma frase fica
 * no lugar do botão, a mesma para todos os motivos (e antes de a pessoa ligar as dela à toa).
 */
export function MandarMensagem({
  codigo,
  nome,
  situacao,
}: {
  codigo: string;
  nome: string;
  situacao: SituacaoComAlguem | undefined;
}) {
  const { tablet } = useMedidas();
  if (situacao && !situacao.recebe)
    return (
      <Texto variante="legenda" style={{ color: cor.texto2 }}>
        {naoEstaRecebendo(nome)}
      </Texto>
    );
  return (
    <Botao
      rotulo={ROTULO[situacao?.situacao ?? 'nova'] ?? 'Mandar mensagem'}
      icone="conversa"
      cheio={!tablet}
      aoTocar={() => abrirConversa(codigo)}
      style={tablet ? { alignSelf: 'flex-start' } : undefined}
    />
  );
}

/**
 * "Mandar mensagem para Tatiane", no ⋯ de um post ou de uma resposta: o pedido já vai com a conversa do mural de onde
 * veio. O mentor fica de fora: a página dele é que diz se ele recebe.
 */
export function mandarParaQuemEscreveu(
  autor: { codigo: string; nome: string; mentor?: string | null } | null,
  post: string,
): ItemDaFolha[] {
  if (!autor || autor.mentor) return [];
  return [
    {
      chave: 'mensagem',
      rotulo: `Mandar mensagem para ${primeiroNomeDe(autor.nome)}`,
      icone: 'conversa',
      aoTocar: () => abrirConversa(autor.codigo, { post }),
    },
  ];
}
