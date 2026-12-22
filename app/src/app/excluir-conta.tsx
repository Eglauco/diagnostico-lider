import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErroDaApi } from '@/api/cliente';
import { useSessao } from '@/api/sessao';
import { Botao, Texto } from '@/ui/base';
import { Cabecalho, voltar } from '@/ui/cabecalho';
import { Campo } from '@/ui/campo';
import { ReenviarCodigo } from '@/ui/codigo';
import { Dialogo } from '@/ui/dialogo';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { cor, esp, MARGEM, raio } from '@/ui/tema';

const SEM_CONEXAO = 'Não deu certo agora. Confira a conexão e tente de novo.';

/** O que sai com a conta (o servidor apaga tudo isso em cascata, V53). */
const O_QUE_SAI: { icone: NomeDoIcone; texto: string }[] = [
  {
    icone: 'jornada',
    texto: 'O seu progresso nos conteúdos, as avaliações e os certificados (o link de verificação deixa de valer).',
  },
  {
    icone: 'ranking',
    texto: 'Os pontos do ranking, os créditos e os pedidos da Loja, inclusive os que estão em andamento.',
  },
  { icone: 'comunidade', texto: 'O seu perfil, as conversas e as respostas na comunidade.' },
  { icone: 'pessoa', texto: 'A foto, o nome, o WhatsApp e os aparelhos conectados.' },
];

/**
 * Excluir a conta (Apple 5.1.1(v), Google e LGPD): o que sai, o código no e-mail para confirmar que é você e a
 * confirmação final. Depois, o app volta para a tela de entrar com o aviso de que a conta saiu.
 */
export default function ExcluirConta() {
  const { pessoa, pedirCodigo, excluirConta } = useSessao();
  const margens = useSafeAreaInsets();
  const email = pessoa?.email ?? '';
  const [passo, setPasso] = useState<1 | 2>(1);
  const [codigo, setCodigo] = useState('');
  const [erroDoCodigo, setErroDoCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviadoEm, setEnviadoEm] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  async function enviarCodigo() {
    setErro(null);
    setEnviando(true);
    try {
      await pedirCodigo(email, 'EXCLUSAO');
      setEnviadoEm(Date.now());
      setPasso(2);
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : SEM_CONEXAO);
    } finally {
      setEnviando(false);
    }
  }

  function pedirConfirmacao() {
    if (!/^\d{6}$/.test(codigo)) {
      setErroDoCodigo('Digite os 6 números do código.');
      return;
    }
    setErro(null);
    setConfirmando(true);
  }

  async function excluir() {
    setExcluindo(true);
    try {
      await excluirConta({ email, codigo });
      // A sessão saiu: o app vai sozinho para a tela de entrar, com o aviso.
    } catch (e) {
      setConfirmando(false);
      setExcluindo(false);
      const mensagem = e instanceof ErroDaApi ? e.message : SEM_CONEXAO;
      if (e instanceof ErroDaApi && (e.campo === 'codigo' || /c[oó]digo/i.test(mensagem))) setErroDoCodigo(mensagem);
      else setErro(mensagem);
    }
  }

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Excluir a conta" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[estilos.conteudo, { paddingBottom: margens.bottom + esp.xxl }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <View style={{ gap: esp.xs }}>
            <Texto variante="titulo" accessibilityRole="header">
              Excluir a sua conta
            </Texto>
            <Texto>A conta sai de vez, com tudo o que está nela. Não dá para desfazer.</Texto>
          </View>

          <View style={estilos.cartao}>
            <Texto variante="corpoForte">O que sai junto</Texto>
            {O_QUE_SAI.map((item) => (
              <View key={item.icone} style={estilos.item}>
                <Icone nome={item.icone} tamanho={20} cor={cor.texto2} />
                <Texto style={{ flex: 1 }}>{item.texto}</Texto>
              </View>
            ))}
          </View>

          <View style={estilos.item}>
            <Icone nome="alerta" tamanho={20} cor={cor.texto3} />
            <Texto variante="legenda" style={{ flex: 1 }}>
              O diagnóstico de carreira respondido no site não faz parte desta conta e não sai com ela. Se quiser voltar
              depois, você pode criar uma conta nova com o mesmo e-mail, começando do zero.
            </Texto>
          </View>

          {passo === 1 ? (
            <View style={{ gap: esp.sm }}>
              <Texto>
                Para confirmar que é você, vamos mandar um código de 6 números para{' '}
                <Texto variante="corpoForte">{email}</Texto>.
              </Texto>
              {erro ? (
                <Texto style={{ color: cor.erro }} accessibilityRole="alert">
                  {erro}
                </Texto>
              ) : null}
              <Botao
                rotulo="Enviar o código"
                tipo="secundario"
                cheio
                carregando={enviando}
                aoTocar={() => void enviarCodigo()}
              />
              <Botao rotulo="Manter a minha conta" tipo="fantasma" cheio aoTocar={voltar} />
            </View>
          ) : (
            <View style={{ gap: esp.md }}>
              <View style={{ gap: esp.xs }}>
                <Campo
                  rotulo="Código do e-mail"
                  value={codigo}
                  onChangeText={(t) => {
                    setCodigo(t.replace(/\D/g, '').slice(0, 6));
                    setErroDoCodigo(null);
                  }}
                  erro={erroDoCodigo}
                  ajuda={`O código foi para ${email} e vale por 10 minutos.`}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={6}
                  returnKeyType="done"
                  onSubmitEditing={pedirConfirmacao}
                  placeholder="000000"
                />
                <ReenviarCodigo
                  enviadoEm={enviadoEm}
                  aoReenviar={async () => {
                    try {
                      await pedirCodigo(email, 'EXCLUSAO');
                      setEnviadoEm(Date.now());
                    } catch (e) {
                      setErro(e instanceof ErroDaApi ? e.message : SEM_CONEXAO);
                    }
                  }}
                />
              </View>
              {erro ? (
                <Texto style={{ color: cor.erro }} accessibilityRole="alert">
                  {erro}
                </Texto>
              ) : null}
              <Botao rotulo="Excluir a minha conta" tipo="perigo" icone="lixeira" cheio aoTocar={pedirConfirmacao} />
              <Botao rotulo="Manter a minha conta" tipo="fantasma" cheio aoTocar={voltar} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Dialogo
        aberto={confirmando}
        titulo="Excluir a conta de vez?"
        texto="Tudo o que está na conta sai agora: o progresso, os certificados, os créditos, os pedidos e o que você escreveu na comunidade. Não dá para desfazer."
        sim="Excluir de vez"
        nao="Cancelar"
        perigo
        carregando={excluindo}
        aoConfirmar={() => void excluir()}
        aoFechar={() => setConfirmando(false)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: {
    paddingHorizontal: MARGEM,
    paddingTop: esp.sm,
    gap: esp.lg,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  cartao: { gap: esp.md, padding: esp.md, borderRadius: raio.campo, backgroundColor: cor.camada },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
});
