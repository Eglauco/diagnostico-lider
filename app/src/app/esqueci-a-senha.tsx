import { useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { View, TextInput } from 'react-native';

import { ErroDaApi } from '@/api/cliente';
import { useSessao } from '@/api/sessao';
import { problemaEmail } from '@/dominio/email';
import { Botao, Texto } from '@/ui/base';
import { Campo } from '@/ui/campo';
import { ReenviarCodigo } from '@/ui/codigo';
import { TelaDeFormulario } from '@/ui/formulario';
import { cor, esp } from '@/ui/tema';

const SENHA_MINIMA = 8;

/** Esqueci a senha: o código chega no e-mail e, com ele, a pessoa escolhe a senha nova e já entra. */
export default function EsqueciASenha() {
  const { email: doEntrar } = useLocalSearchParams<{ email?: string }>();
  const { pedirCodigo, redefinirSenha } = useSessao();
  const [passo, setPasso] = useState<1 | 2>(1);
  const [email, setEmail] = useState(doEntrar ?? '');
  const [codigo, setCodigo] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<Record<string, string | null>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviadoEm, setEnviadoEm] = useState(0);
  const campoDaSenha = useRef<ComponentRef<typeof TextInput>>(null);

  async function enviarCodigo() {
    const problema = !email.trim() ? 'Digite o seu e-mail.' : problemaEmail(email);
    setErros({ email: problema });
    if (problema) return;
    setErro(null);
    setEnviando(true);
    try {
      await pedirCodigo(email.trim(), 'SENHA');
      setEnviadoEm(Date.now());
      setPasso(2);
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Não deu certo agora. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  async function trocar() {
    const novos = {
      codigo: /^\d{6}$/.test(codigo) ? null : 'Digite os 6 números do código.',
      senha: senha.length >= SENHA_MINIMA ? null : `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`,
    };
    setErros(novos);
    if (novos.codigo || novos.senha) return;
    setErro(null);
    setEnviando(true);
    try {
      await redefinirSenha({ email: email.trim(), codigo, senha });
    } catch (e) {
      if (e instanceof ErroDaApi && e.campo && e.campo in novos) setErros({ ...novos, [e.campo]: e.message });
      else setErro(e instanceof ErroDaApi ? e.message : 'Não deu certo agora. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  if (passo === 1) {
    return (
      <TelaDeFormulario
        voltar
        titulo="Crie uma senha nova"
        texto="Digite o e-mail da sua conta. Vamos mandar um código para você escolher a senha nova."
      >
        <Campo
          rotulo="E-mail"
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            setErros({});
            setErro(null);
          }}
          onBlur={() => setErros({ email: problemaEmail(email) })}
          erro={erros.email ?? erro}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          returnKeyType="send"
          onSubmitEditing={() => void enviarCodigo()}
          placeholder="nome@empresa.com.br"
        />
        <Botao
          rotulo="Enviar o código"
          tipo="destaque"
          cheio
          carregando={enviando}
          aoTocar={() => void enviarCodigo()}
        />
      </TelaDeFormulario>
    );
  }

  return (
    <TelaDeFormulario
      voltar
      titulo="Escolha a senha nova"
      texto={`Se ${email.trim()} tem conta, o código de 6 números chegou lá. Ele vale por 10 minutos.`}
    >
      <View style={{ gap: esp.xs }}>
        <Campo
          rotulo="Código do e-mail"
          value={codigo}
          onChangeText={(t) => {
            const so = t.replace(/\D/g, '').slice(0, 6);
            setCodigo(so);
            setErros((e) => ({ ...e, codigo: null }));
            if (so.length === 6) campoDaSenha.current?.focus();
          }}
          erro={erros.codigo}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          placeholder="000000"
        />
        <ReenviarCodigo
          enviadoEm={enviadoEm}
          aoReenviar={async () => {
            try {
              await pedirCodigo(email.trim(), 'SENHA');
              setEnviadoEm(Date.now());
            } catch (e) {
              setErro(e instanceof ErroDaApi ? e.message : 'Não deu certo agora. Tente de novo.');
            }
          }}
        />
      </View>
      <Campo
        ref={campoDaSenha}
        rotulo="Senha nova"
        senha
        value={senha}
        onChangeText={(t) => {
          setSenha(t);
          setErros((e) => ({ ...e, senha: null }));
        }}
        erro={erros.senha}
        ajuda={`Pelo menos ${SENHA_MINIMA} caracteres.`}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void trocar()}
        maxLength={128}
      />
      {erro ? (
        <Texto style={{ color: cor.erro }} accessibilityRole="alert">
          {erro}
        </Texto>
      ) : null}
      <Botao rotulo="Salvar e entrar" tipo="destaque" cheio carregando={enviando} aoTocar={() => void trocar()} />
    </TelaDeFormulario>
  );
}
