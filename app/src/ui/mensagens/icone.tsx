import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useContadorDeMensagens } from '@/api/mensagens';
import { useSessao } from '@/api/sessao';
import { contar } from '@/dominio/comunidade';
import { usaMensagens } from '@/dominio/mensagens';
import { BotaoDeIcone } from '@/ui/base';
import { cor, fonte } from '@/ui/tema';

/** As mensagens estão no ar para esta conta: a equipe do painel não tem, e a plataforma pode desligar para todos. */
export function useMensagensNoAr(): boolean {
  const { pessoa } = useSessao();
  const usa = usaMensagens(pessoa);
  return useContadorDeMensagens(usa).data?.disponivel !== false && usa;
}

/** O ícone das mensagens, ao lado do sino, com o número do que espera a pessoa (conversas e pedidos). */
export function BotaoDasMensagens({ tamanho = 26 }: { tamanho?: number }) {
  const { pessoa } = useSessao();
  const total = useContadorDeMensagens(usaMensagens(pessoa)).data?.total ?? 0;
  if (!useMensagensNoAr()) return null;
  return (
    <View>
      <BotaoDeIcone
        icone="conversa"
        rotulo={total ? `Mensagens, ${contar(total, 'conversa nova', 'conversas novas')}` : 'Mensagens'}
        aoTocar={() => router.push('/mensagens')}
        tamanho={tamanho}
      />
      {total ? (
        <View style={estilos.contador} pointerEvents="none" aria-hidden>
          <Text style={estilos.numero} allowFontScaling={false}>
            {total > 9 ? '9+' : total}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contador: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.destaque,
  },
  numero: { fontFamily: fonte.textoNegrito, fontSize: 11, color: cor.sobreDestaque },
});
