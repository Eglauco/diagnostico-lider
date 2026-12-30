import { StyleSheet, Text, View } from 'react-native';

import { useQuaseTudoFechado } from '@/api/consultas';
import { usePlano } from '@/api/planos';
import { useEstado } from '@/dominio/estado';

import { BotaoDeIcone } from '../base';
import { cor, esp, fonte, MARGEM, raio } from '../tema';
import { Cadeado } from './selo-do-plano';

/** A chave no estado da conta, a mesma do site: fechada no celular, não volta no computador. */
const CHAVE = 'cadeado-do-plano';

/** O que o cadeado dos cartazes quer dizer, uma vez, embaixo da primeira fileira. Só quando ele aparece sozinho, sem a palavra. */
export function LegendaDoPlano() {
  const plano = usePlano();
  const soCadeados = useQuaseTudoFechado();
  const aVer = useEstado((e) => e.carregado && !e.dados.avisos.includes(CHAVE));
  const fechar = useEstado((e) => e.fecharAviso);
  if (!plano || plano.completo || !soCadeados || !aVer) return null;
  return (
    <View style={estilos.legenda}>
      <Cadeado tamanho={24} />
      <Text style={estilos.texto}>O cadeado dourado marca os conteúdos do {plano.pago}.</Text>
      <BotaoDeIcone
        icone="fechar"
        rotulo="Fechar o recado sobre o cadeado"
        tamanho={17}
        corDoIcone={cor.texto2}
        aoTocar={() => fechar(CHAVE)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  legenda: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: esp.xs,
    marginHorizontal: MARGEM,
    marginTop: esp.sm,
    paddingLeft: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  texto: {
    flexShrink: 1,
    paddingVertical: esp.xs,
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 19,
    color: cor.texto,
  },
});
