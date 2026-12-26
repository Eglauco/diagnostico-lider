import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ErroDaApi } from '@/api/cliente';
import { useSessao } from '@/api/sessao';
import { problemaEmail } from '@/dominio/email';
import { Botao, Texto, Toque } from '@/ui/base';
import { Campo } from '@/ui/campo';
import { Icone } from '@/ui/icones';
import { TelaDeFormulario } from '@/ui/formulario';
import { LinksDosTermos } from '@/ui/termos';
import { cor, esp, raio } from '@/ui/tema';

/** Entrar com o e-mail e a senha (a mesma conta do site). */
export default function Entrar() {
  const { entrar, recado } = useSessao();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erroDoEmail, setErroDoEmail] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campoDaSenha = useRef<ComponentRef<typeof TextInput>>(null);

  async function enviar() {
    const problema = !email.trim() ? 'Digite o seu e-mail.' : problemaEmail(email);
    setErroDoEmail(problema);
    if (problema) return;
    if (!senha) {
      setErro('Digite a sua senha.');
      campoDaSenha.current?.focus();
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      await entrar(email.trim(), senha);
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Não deu certo agora. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TelaDeFormulario
      titulo="Entre na sua conta"
      texto="Use o e-mail e a senha da sua conta, os mesmos do site. A conta guarda o seu progresso, os seus certificados e as suas conversas."
      rodape={
        <>
          <Texto>Ainda não tem conta?</Texto>
          <Botao rotulo="Criar a minha conta" tipo="fantasma" cheio aoTocar={() => router.push('/criar-conta')} />
          <LinksDosTermos />
        </>
      }
    >
      {recado ? (
        <View style={estilos.recado} accessibilityRole="alert">
          <Icone nome="check" tamanho={20} cor={cor.sucesso} />
          <Texto style={{ flex: 1 }}>{recado}</Texto>
        </View>
      ) : null}
      <Campo
        rotulo="E-mail"
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          if (erroDoEmail) setErroDoEmail(null);
        }}
        onBlur={() => setErroDoEmail(problemaEmail(email))}
        erro={erroDoEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => campoDaSenha.current?.focus()}
        submitBehavior="submit"
        placeholder="nome@empresa.com.br"
      />
      <Campo
        ref={campoDaSenha}
        rotulo="Senha"
        senha
        value={senha}
        onChangeText={(t) => {
          setSenha(t);
          if (erro) setErro(null);
        }}
        erro={erro}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void enviar()}
      />
      <View style={{ gap: esp.xs }}>
        <Botao rotulo="Entrar" tipo="destaque" cheio carregando={enviando} aoTocar={() => void enviar()} />
        <Toque
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/esqueci-a-senha', params: { email: email.trim() } })}
          style={{ minHeight: 48, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: esp.md }}
        >
          <Texto variante="corpoForte" style={{ color: cor.texto, textDecorationLine: 'underline' }}>
            Esqueci a senha
          </Texto>
        </Toque>
      </View>
    </TelaDeFormulario>
  );
}

const estilos = StyleSheet.create({
  recado: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: esp.sm,
    padding: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
});
