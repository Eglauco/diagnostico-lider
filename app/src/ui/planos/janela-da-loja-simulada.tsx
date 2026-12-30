import { StyleSheet, Text, View } from 'react-native';

import { useLojaSimulada, type RespostaDaSimulada } from '@/api/loja-simulada';
import { porPeriodo } from '@/dominio/planos';

import { Botao } from '../base';
import { Folha } from '../folha';
import { cor, esp, fonte } from '../tema';

const OPCOES: { resposta: RespostaDaSimulada; rotulo: string }[] = [
  { resposta: 'assinar', rotulo: 'Assinar' },
  { resposta: 'pendente', rotulo: 'Deixar à espera de aprovação' },
  { resposta: 'recusar', rotulo: 'Recusar o pagamento' },
];

/** A janela da loja de mentira, no lugar da de verdade (api/loja-simulada.ts): só em desenvolvimento. */
export function JanelaDaLojaSimulada() {
  const pedido = useLojaSimulada((e) => e.pedido);
  return (
    <Folha aberta={!!pedido} titulo="Compra de teste" aoFechar={() => pedido?.responder('cancelar')}>
      <View style={estilos.conteudo}>
        <Text style={estilos.texto}>
          {pedido?.oferta.produto}: {pedido?.oferta.valor} {pedido ? porPeriodo(pedido.oferta.preco.periodo) : ''}. Nada
          é cobrado.
        </Text>
        {OPCOES.map((o, i) => (
          <Botao
            key={o.resposta}
            rotulo={o.rotulo}
            tipo={i ? 'secundario' : 'primario'}
            aoTocar={() => pedido?.responder(o.resposta)}
          />
        ))}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  conteudo: { gap: esp.xs, paddingHorizontal: esp.md },
  texto: { marginBottom: esp.xs, fontFamily: fonte.texto, fontSize: 16, lineHeight: 23, color: cor.texto },
});
