import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { usePlano, useVenda } from '@/api/planos';
import type { Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { numero } from '@/dominio/formatos';
import { ondeFicou, oQueAbreJunto } from '@/dominio/o-que-abre';
import { estaEmPausa, oQueFechou, porPeriodo } from '@/dominio/planos';

import { Texto, Toque } from '../base';
import { Icone } from '../icones';
import { cor, esp, fonte, raio } from '../tema';
import { mostrarPlano } from './abrir';
import { CadeadoDeLuz } from './cadeado-de-luz';

/**
 * Na página de um conteúdo do plano pago: que o plano abre este e todos os outros (ou onde a pessoa parou, se já assinou), com o preço. O
 * toque leva à tela do plano. O do site: sobreOPlano(), em portal/detalhes/janela-detalhes.ts.
 */
export function ConviteDoConteudo({ titulo: t }: { titulo: Titulo }) {
  const plano = usePlano();
  const venda = useVenda();
  const { titulos } = useCatalogo();
  const parou = useEstado((e) => e.dados.progresso[t.id]?.aula);
  if (!plano)
    return (
      <View style={estilos.neutro}>
        <Icone nome="trancado" tamanho={18} cheio />
        <Texto style={{ flex: 1, color: cor.texto }}>{oQueFechou('conteudo')}.</Texto>
      </View>
    );
  const ficou = ondeFicou(t, parou);
  const outros = oQueAbreJunto(titulos, t).titulos.length;
  const este = `${outros ? `Este e mais ${numero(outros)} ${outros === 1 ? 'conteúdo' : 'conteúdos'} abrem` : 'Este conteúdo abre'} com o ${plano.pago}.`;
  const oferta = venda.ofertas[0];
  const texto = estaEmPausa(plano)
    ? 'Tudo volta a abrir assim que o pagamento da sua assinatura for feito.'
    : venda.estado === 'sem-venda'
      ? 'As assinaturas ainda não começaram. Veja tudo o que ele abre.'
      : `${ficou ? este : 'Todas as aulas, os materiais e os certificados.'}${oferta ? ` ${oferta.valor} ${porPeriodo(oferta.preco.periodo)}.` : ''}`;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityHint={`Mostra o que o ${plano.pago} abre`}
      onPress={() => mostrarPlano(t)}
      style={estilos.cartao}
    >
      <LinearGradient
        colors={['rgba(242, 166, 90, 0.2)', 'rgba(242, 166, 90, 0.07)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <CadeadoDeLuz tamanho={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.chamada}>{ficou ? `Você parou ${ficou}.` : este}</Text>
        <Text style={estilos.texto}>{texto}</Text>
      </View>
      <Icone nome="direita" tamanho={18} cor={cor.texto2} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    marginVertical: esp.xxs,
    paddingVertical: esp.sm,
    paddingHorizontal: 14,
    borderRadius: raio.folha,
    backgroundColor: cor.camada,
    overflow: 'hidden',
  },
  chamada: { fontFamily: fonte.textoNegrito, fontSize: 16, lineHeight: 21, color: cor.texto },
  texto: { fontFamily: fonte.texto, fontSize: 14.5, lineHeight: 20, color: cor.texto2 },
  neutro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    padding: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
});
