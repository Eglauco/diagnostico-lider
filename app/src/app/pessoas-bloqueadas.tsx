import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErroDaApi } from '@/api/cliente';
import { bloquear } from '@/api/comunidade';
import { useBloqueados } from '@/api/consultas';
import type { Bloqueado } from '@/api/tipos';
import { inicialDe } from '@/dominio/comunidade';
import { diaCurto } from '@/dominio/loja';
import { Avatar } from '@/ui/avatar';
import { Botao, Falha, Texto, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { useColuna, useOQueFlutua } from '@/ui/medidas';
import { cor, esp, MARGEM, raio } from '@/ui/tema';

/**
 * Pessoas bloqueadas: quem você bloqueou, o mais recente primeiro, com o desbloquear. Vale para a comunidade e para as
 * mensagens. Desbloquear não avisa ninguém; as conversas e o perfil voltam a aparecer para os dois.
 */
export default function PessoasBloqueadas() {
  const lista = useBloqueados();
  const fim = useSafeAreaInsets().bottom + esp.xxl + useOQueFlutua();
  const coluna = useColuna();
  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Pessoas bloqueadas" />
      {lista.isError && !lista.data ? (
        <Falha
          mensagem="Não deu para carregar a lista agora. Confira a conexão e tente de novo."
          aoTentar={() => void lista.refetch()}
        />
      ) : !lista.data ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : !lista.data.length ? (
        <Vazio
          icone="bloquear"
          titulo="Você não bloqueou ninguém"
          texto="Para bloquear alguém, toque nos três pontos de um post, de uma resposta, do perfil ou da conversa com a pessoa."
        />
      ) : (
        <ScrollView contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: fim }]}>
          <Texto>
            Vocês não se falam e não veem as conversas, as respostas e o perfil um do outro. A equipe da comunidade fica
            sabendo do bloqueio; a pessoa, não. Ao desbloquear, tudo volta a aparecer, e ninguém é avisado.
          </Texto>
          <View style={estilos.lista}>
            {lista.data.map((b) => (
              <Linha key={b.membro.codigo} bloqueado={b} />
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

function Linha({ bloqueado: b }: { bloqueado: Bloqueado }) {
  const consultas = useQueryClient();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function desbloquear() {
    setEnviando(true);
    setErro(null);
    try {
      await bloquear(consultas, b.membro.codigo, false);
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Não deu para desbloquear agora. Tente de novo.');
      setEnviando(false);
    }
  }

  return (
    <View style={estilos.linha}>
      <View style={estilos.quem}>
        <Avatar
          foto={b.membro.foto}
          foco={b.membro.foco}
          inicial={inicialDe(b.membro.nome)}
          tamanho={44}
          fundo={b.membro.cor}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto variante="corpoForte" numberOfLines={2}>
            {b.membro.nome}
          </Texto>
          <Texto variante="legenda">Desde {diaCurto(b.desde)}</Texto>
        </View>
        <Botao rotulo="Desbloquear" tipo="secundario" carregando={enviando} aoTocar={() => void desbloquear()} />
      </View>
      {erro ? (
        <Texto variante="legenda" style={{ color: cor.erro }} accessibilityRole="alert">
          {erro}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: {
    paddingHorizontal: MARGEM,
    paddingTop: esp.sm,
    gap: esp.lg,
  },
  lista: { borderRadius: raio.campo, backgroundColor: cor.camada, overflow: 'hidden' },
  linha: {
    gap: esp.xs,
    paddingHorizontal: esp.md,
    paddingVertical: esp.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: cor.linha,
  },
  quem: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
});
