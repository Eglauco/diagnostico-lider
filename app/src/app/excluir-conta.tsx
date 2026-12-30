import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErroDaApi } from '@/api/cliente';
import { useMeuPlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { LOJA_NO_APP } from '@/dominio/loja';
import { PLANOS_NO_APP } from '@/dominio/planos';
import { Botao, Texto } from '@/ui/base';
import { Cabecalho, voltar } from '@/ui/cabecalho';
import { Campo } from '@/ui/campo';
import { ReenviarCodigo } from '@/ui/codigo';
import { Dialogo } from '@/ui/dialogo';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { abrirNaLoja } from '@/ui/planos/na-loja';
import { RolagemDeCampos } from '@/ui/rolagem';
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
    texto: LOJA_NO_APP
      ? 'Os pontos do ranking, os créditos e os pedidos da Loja, inclusive os que estão em andamento.'
      : 'Os seus pontos e a sua posição no ranking.',
  },
  { icone: 'comunidade', texto: 'O seu perfil, as conversas e as respostas na comunidade.' },
  {
    icone: 'conversa',
    texto:
      'As mensagens que você escreveu, que somem também para quem recebeu. O texto fica guardado por 30 dias, só para o caso de uma denúncia.',
  },
  {
    icone: 'suporte',
    texto:
      'As conversas com o Suporte e as imagens que você mandou. Ficam só os números de cada atendimento, sem o seu nome.',
  },
  { icone: 'pessoa', texto: 'A foto, o nome, o WhatsApp e os aparelhos conectados.' },
];

/** Só para quem assina: é a primeira coisa que a pessoa precisa saber. */
const A_ASSINATURA: (typeof O_QUE_SAI)[number] = {
  icone: 'cartao',
  texto:
    'A sua assinatura, que é cancelada na hora, sem nenhuma cobrança nova. Nos primeiros 7 dias, o valor volta inteiro.',
};
const JA_CANCELADA: (typeof O_QUE_SAI)[number] = {
  icone: 'cartao',
  texto: 'O que resta da sua assinatura. Ela já está cancelada, e nada mais é cobrado.',
};
/** O app que não fala de planos não sabe onde a assinatura foi feita. */
const SEM_SABER_ONDE: (typeof O_QUE_SAI)[number] = {
  icone: 'cartao',
  texto:
    'A sua assinatura. Se ela foi feita no iPhone, cancele antes, em Ajustes, no seu nome, Assinaturas: a Apple só aceita o pedido da própria pessoa e, sem ele, continua cobrando.',
};

/**
 * O que fica, e por quanto tempo: o mesmo da página do site e da política de privacidade. As respostas de fora da conta são as do
 * diagnóstico de carreira, que só existe no site: o app não fala dele.
 */
const O_QUE_FICA: { icone: NomeDoIcone; texto: string }[] = [
  {
    icone: 'relogio',
    texto: 'O registro de acesso (a data, a hora e o endereço de internet), por 6 meses, porque a lei manda.',
  },
  {
    icone: 'envelope',
    texto:
      'As respostas que você já deu no nosso site, fora desta conta, e o registro dos e-mails. Escreva para contato@liderancaadulta.com.br e eles também saem.',
  },
];

/**
 * Excluir a conta (Apple 5.1.1(v), Google e LGPD): o que sai, o código no e-mail para confirmar que é você e a
 * confirmação final. Depois, o app volta para a tela de entrar com o aviso de que a conta saiu.
 */
export default function ExcluirConta() {
  const { pessoa, pedirCodigo, excluirConta } = useSessao();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const email = pessoa?.email ?? '';
  const assina = !!pessoa?.plano?.situacao;
  const assinatura = useMeuPlano({ aoAbrir: true }).data?.meu.assinatura;
  /** A App Store só cancela a pedido da pessoa: se ela não pedir, continua cobrando de quem já não tem conta. */
  const daApple = assina && assinatura?.loja?.codigo === 'apple' && assinatura.renova ? assinatura.loja : null;
  const daAssinatura = !assina
    ? []
    : !PLANOS_NO_APP
      ? [SEM_SABER_ONDE]
      : daApple
        ? []
        : [assinatura?.renova === false ? JA_CANCELADA : A_ASSINATURA];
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
      <RolagemDeCampos contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.xxl }]}>
        <View style={{ gap: esp.xs }}>
          <Texto variante="titulo" accessibilityRole="header">
            Excluir a sua conta
          </Texto>
          <Texto>A conta sai de vez, com tudo o que está nela. Não dá para desfazer.</Texto>
        </View>

        {daApple ? (
          <View style={[estilos.cartao, estilos.antes]}>
            <View style={estilos.item}>
              <Icone nome="alerta" tamanho={22} cor={cor.ouro} cheio />
              <Texto variante="corpoForte" accessibilityRole="header" style={{ flex: 1 }}>
                Antes, cancele a sua assinatura
              </Texto>
            </View>
            <Texto>
              Ela foi feita na App Store, e a Apple só aceita o seu pedido. Se você excluir a conta sem cancelar, a
              cobrança continua.
            </Texto>
            <Botao rotulo="Cancelar na App Store" cheio aoTocar={() => abrirNaLoja(daApple)} />
          </View>
        ) : null}

        <View style={estilos.cartao}>
          <Texto variante="corpoForte">O que sai junto</Texto>
          {[...daAssinatura, ...O_QUE_SAI].map((item) => (
            <View key={item.icone} style={estilos.item}>
              <Icone nome={item.icone} tamanho={20} cor={cor.texto2} />
              <Texto style={{ flex: 1 }}>{item.texto}</Texto>
            </View>
          ))}
        </View>

        <View style={estilos.cartao}>
          <Texto variante="corpoForte">O que fica</Texto>
          {O_QUE_FICA.map((item) => (
            <View key={item.icone} style={estilos.item}>
              <Icone nome={item.icone} tamanho={20} cor={cor.texto2} />
              <Texto style={{ flex: 1 }}>{item.texto}</Texto>
            </View>
          ))}
        </View>

        <Texto variante="legenda">
          Se quiser voltar depois, você pode criar uma conta nova com o mesmo e-mail, começando do zero.
        </Texto>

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
      </RolagemDeCampos>

      <Dialogo
        aberto={confirmando}
        titulo="Excluir a conta de vez?"
        texto={`Tudo o que está na conta sai agora: o progresso, os certificados, ${LOJA_NO_APP ? 'os créditos, os pedidos' : 'os pontos'} e o que você escreveu na comunidade, nas mensagens e no Suporte.${daApple ? ' A assinatura da App Store só acaba se você a cancelar lá.' : assina && PLANOS_NO_APP && assinatura?.renova ? ' A sua assinatura é cancelada na hora.' : ''} Não dá para desfazer.`}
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
  },
  cartao: { gap: esp.md, padding: esp.md, borderRadius: raio.campo, backgroundColor: cor.camada },
  antes: { borderWidth: 1, borderColor: cor.ouro },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
});
