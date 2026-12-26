import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { View, TextInput } from 'react-native';

import { ErroDaApi } from '@/api/cliente';
import { useSessao } from '@/api/sessao';
import { problemaEmail } from '@/dominio/email';
import { FALTA_MARCAR_PARA_CRIAR } from '@/dominio/termos';
import { Botao, Texto } from '@/ui/base';
import { Campo } from '@/ui/campo';
import { ReenviarCodigo } from '@/ui/codigo';
import { TelaDeFormulario } from '@/ui/formulario';
import { AvisoDaPrivacidade, CaixaDosTermos } from '@/ui/termos';
import { cor, esp } from '@/ui/tema';

const SENHA_MINIMA = 8;

/**
 * Criar a conta direto no app, sem o diagnóstico (decisão do dono, 21/12/2026): o e-mail recebe um código de 6
 * números e, com ele, a pessoa escolhe o nome e a senha. Dois passos, com o passo à vista.
 */
export default function CriarConta() {
  const { pedirCodigo, criarConta } = useSessao();
  const [passo, setPasso] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [nome, setNome] = useState('');
  const [senha, setSenha] = useState('');
  const [aceitou, setAceitou] = useState(false);
  const [erros, setErros] = useState<Record<string, string | null>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviadoEm, setEnviadoEm] = useState(0);
  const campoDoNome = useRef<ComponentRef<typeof TextInput>>(null);
  const campoDaSenha = useRef<ComponentRef<typeof TextInput>>(null);

  async function enviarCodigo() {
    const problema = !email.trim() ? 'Digite o seu e-mail.' : problemaEmail(email);
    setErros({ email: problema });
    if (problema) return;
    setErro(null);
    setEnviando(true);
    try {
      await pedirCodigo(email.trim(), 'CADASTRO');
      setEnviadoEm(Date.now());
      setPasso(2);
    } catch (e) {
      setErro(e instanceof ErroDaApi ? e.message : 'Não deu certo agora. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  async function criar() {
    const novos: Record<string, string | null> = {
      codigo: /^\d{6}$/.test(codigo) ? null : 'Digite os 6 números do código.',
      nome: nome.trim().length >= 2 ? null : 'Digite o seu nome (como quer ser chamado na comunidade).',
      senha: senha.length >= SENHA_MINIMA ? null : `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`,
      termos: aceitou ? null : FALTA_MARCAR_PARA_CRIAR,
    };
    setErros(novos);
    if (Object.values(novos).some(Boolean)) return;
    setErro(null);
    setEnviando(true);
    try {
      await criarConta({ email: email.trim(), codigo, nome: nome.trim(), senha });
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
        titulo="Crie a sua conta"
        texto="Passo 1 de 2. Vamos mandar um código para o seu e-mail, para confirmar que ele é seu."
        rodape={
          <>
            <Texto>Já tem conta?</Texto>
            <Botao rotulo="Entrar" tipo="fantasma" cheio aoTocar={() => router.replace('/entrar')} />
          </>
        }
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
          textContentType="emailAddress"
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
      titulo="Confirme e escolha a senha"
      texto={`Passo 2 de 2. Mandamos um código de 6 números para ${email.trim()}. Ele vale por 10 minutos.`}
    >
      <View style={{ gap: esp.xs }}>
        <Campo
          rotulo="Código do e-mail"
          value={codigo}
          onChangeText={(t) => {
            const so = t.replace(/\D/g, '').slice(0, 6);
            setCodigo(so);
            setErros((e) => ({ ...e, codigo: null }));
            if (so.length === 6) campoDoNome.current?.focus();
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
              await pedirCodigo(email.trim(), 'CADASTRO');
              setEnviadoEm(Date.now());
            } catch (e) {
              setErro(e instanceof ErroDaApi ? e.message : 'Não deu certo agora. Tente de novo.');
            }
          }}
        />
      </View>
      <Campo
        ref={campoDoNome}
        rotulo="Seu nome"
        value={nome}
        onChangeText={(t) => {
          setNome(t);
          setErros((e) => ({ ...e, nome: null }));
        }}
        erro={erros.nome}
        ajuda="Aparece na comunidade e no ranking. No ranking, dá para mostrar só as iniciais."
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => campoDaSenha.current?.focus()}
        submitBehavior="submit"
        maxLength={120}
      />
      <Campo
        ref={campoDaSenha}
        rotulo="Crie uma senha"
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
        onSubmitEditing={() => void criar()}
        maxLength={128}
      />
      <View style={{ gap: esp.xs }}>
        <CaixaDosTermos
          marcada={aceitou}
          aoMudar={(marcada) => {
            setAceitou(marcada);
            setErros((e) => ({ ...e, termos: null }));
          }}
          erro={erros.termos}
        />
        <AvisoDaPrivacidade />
      </View>
      {erro ? (
        <Texto style={{ color: cor.erro }} accessibilityRole="alert">
          {erro}
        </Texto>
      ) : null}
      <Botao rotulo="Criar a conta" tipo="destaque" cheio carregando={enviando} aoTocar={() => void criar()} />
    </TelaDeFormulario>
  );
}
