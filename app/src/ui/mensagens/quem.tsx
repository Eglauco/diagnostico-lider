import { StyleSheet, View } from 'react-native';

import { inicialDe } from '@/dominio/comunidade';
import type { PessoaDaConversa } from '@/dominio/mensagens';
import { Avatar } from '@/ui/avatar';
import { Icone } from '@/ui/icones';
import { cor } from '@/ui/tema';

/** A foto (ou a inicial na cor) de quem está na conversa; sem a pessoa, a conta foi excluída. */
export function AvatarDe({ pessoa, tamanho }: { pessoa: PessoaDaConversa | null; tamanho: number }) {
  if (!pessoa)
    return (
      <View style={[estilos.semConta, { width: tamanho, height: tamanho, borderRadius: tamanho / 2 }]} aria-hidden>
        <Icone nome="pessoa" tamanho={tamanho * 0.5} cor={cor.texto3} />
      </View>
    );
  return (
    <Avatar
      foto={pessoa.foto}
      foco={pessoa.foco}
      inicial={inicialDe(pessoa.nome)}
      tamanho={tamanho}
      fundo={pessoa.cor}
    />
  );
}

const estilos = StyleSheet.create({
  semConta: { alignItems: 'center', justifyContent: 'center', backgroundColor: cor.camada3 },
});
