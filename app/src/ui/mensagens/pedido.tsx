import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErroDaApi } from '@/api/cliente';
import {
  aceitarPedido,
  buscarMudancas,
  mandarJa,
  marcarLeitura,
  recusarPedido,
  relerSituacao,
  useInicioDasMensagens,
} from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { convidarParaOPush, dispensarAvisosDaConversa } from '@/api/push';
import { useSessao } from '@/api/sessao';
import { mesEAno, primeiroNomeDe } from '@/dominio/comunidade';
import { numero } from '@/dominio/formatos';
import { diaDaConversa, horaDe, LIMITE_DO_PEDIDO, pedidosRecebidos, type Conversa } from '@/dominio/mensagens';
import { useAbrirPerfil } from '@/ui/abrir-perfil';
import { Botao, BotaoDeIcone, Chip, tocar, Toque } from '@/ui/base';
import { DialogoDeBloqueio, type AlvoParaBloquear } from '@/ui/bloquear';
import { Icone } from '@/ui/icones';
import { avisarNoApp } from '@/ui/recado-do-app';
import { SeloDoMentor } from '@/ui/selo-do-mentor';
import { cor, esp, fonte } from '@/ui/tema';

import { useAgora } from './agora';
import { useChaveDoEnvio } from './chave-do-envio';
import { DeOndeVeio, emComumDe, Fatos } from './comeco-da-conversa';
import { useEmDia } from './em-dia';
import { Formulario } from './formulario';
import { useDuasColunas } from './larga';
import { useNaFrente, voltarParaAsMensagens } from './na-frente';
import { useTextoParaOCampo } from './passar';
import { AvatarDe } from './quem';
import { useRascunho } from './rascunho';
import { MotivoParado } from './rodape-parado';
import { tom } from './tons';

/**
 * A primeira mensagem para alguém é um pedido: a pessoa aceita ou não. Só texto, até 300 caracteres, com o assunto (um dos
 * temas do perfil dela) ou a conversa do mural de onde veio.
 */
export function PedidoAEscrever({
  conversa: c,
  tema: temaDaRota,
  post,
}: {
  conversa: Conversa;
  tema?: string;
  post?: string;
}) {
  const { codigo, nome, pessoa } = c;
  const primeiro = primeiroNomeDe(nome);
  const consultas = useQueryClient();
  const dono = useSessao().pessoa?.email ?? '';
  const rascunho = useRascunho(codigo, dono, null, false);
  const [texto, setTexto] = useState(rascunho.atual);
  const [tema, setTema] = useState(temaDaRota ?? null);
  const [comPost, setComPost] = useState(!!post);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [emUso, setEmUso] = useState(false);
  const envio = useChaveDoEnvio();
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const fatos = emComumDe(c);
  const escolheTema = !tema && !comPost && c.temas.length > 0;
  const emComum = fatos.length ? (
    <View style={estilos.fatos}>
      <Fatos fatos={fatos} />
    </View>
  ) : null;

  function escreveu(novo: string) {
    setTexto(novo);
    setErro(null);
    rascunho.escreveu(novo);
  }

  async function enviar() {
    const limpo = texto.trim();
    if (!limpo) {
      setErro(`Escreva a sua mensagem para ${primeiro}.`);
      campo.current?.focus();
      return;
    }
    setEnviando(true);
    setErro(null);
    const corpo = { tipo: 'texto' as const, texto: limpo, ...(tema ? { tema } : comPost && post ? { post } : {}) };
    try {
      await mandarJa(consultas, codigo, { chave: envio.chave(corpo), ...corpo });
      rascunho.mandou();
      tocar(true);
      convidarParaOPush('mensagens', 1_500);
      // A conversa volta do servidor como "pedido enviado" e ocupa o lugar deste formulário.
      setTimeout(() => setEnviando(false), 6_000);
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para enviar agora. O texto continua aqui: tente de novo.'));
      setEnviando(false);
      // O que dá para fazer aqui mudou (o de antes já tinha chegado, por exemplo): a tela conta como ficou.
      if (e instanceof ErroDaApi && e.status === 409) relerSituacao(consultas, codigo);
    }
  }

  return (
    <Formulario
      titulo={`Falar com ${primeiro}`}
      naPilha
      botao={
        c.impedimento ? undefined : { rotulo: 'Enviar pedido', carregando: enviando, aoTocar: () => void enviar() }
      }
      erro={erro}
    >
      <View style={estilos.quem}>
        <AvatarDe pessoa={pessoa} tamanho={48} />
        <View style={{ flex: 1 }}>
          <View style={estilos.linhaDoNome}>
            <Text style={estilos.nome} numberOfLines={1}>
              {nome}
            </Text>
            {pessoa?.mentor ? <SeloDoMentor /> : null}
          </View>
          {pessoa?.linha ? (
            <Text style={estilos.detalhe} numberOfLines={2}>
              {pessoa.linha}
            </Text>
          ) : null}
        </View>
      </View>

      {c.impedimento ? (
        <>
          {emComum}
          <View style={[estilos.parado, { marginTop: emComum ? esp.sm : esp.md }]}>
            <MotivoParado codigo={codigo} impedimento={c.impedimento} frase={c.frase} />
          </View>
        </>
      ) : (
        <>
          {escolheTema ? (
            <View style={{ gap: 8, marginBottom: esp.sm }}>
              <Text style={estilos.rotulo}>
                Sobre o quê? <Text style={estilos.seQuiser}>Se quiser</Text>
              </Text>
              <View style={estilos.temas}>
                {c.temas.map((t) => (
                  <Chip
                    key={t}
                    rotulo={t}
                    aoTocar={() => {
                      tocar();
                      setTema(t);
                    }}
                  />
                ))}
              </View>
            </View>
          ) : null}
          <View style={[estilos.caixa, emUso && { borderColor: cor.texto }, !!erro && { borderColor: cor.erro }]}>
            {tema || comPost ? (
              <View style={estilos.etiqueta}>
                <Icone nome={tema ? 'conversa' : 'comunidade'} tamanho={16} cor={tom.claro} />
                <Text style={estilos.sobre} numberOfLines={2}>
                  {tema ?? 'Sobre a conversa no mural'}
                </Text>
                <BotaoDeIcone
                  icone="fechar"
                  rotulo={tema ? `Tirar o tema ${tema}` : 'Tirar a conversa do mural'}
                  tamanho={15}
                  corDoIcone={cor.texto3}
                  aoTocar={() => {
                    if (tema) setTema(null);
                    else setComPost(false);
                  }}
                />
              </View>
            ) : null}
            <TextInput
              ref={campo}
              value={texto}
              onChangeText={escreveu}
              accessibilityLabel={`A sua mensagem para ${primeiro}`}
              placeholder="Conte o que você está vivendo e faça uma pergunta"
              placeholderTextColor={cor.texto3}
              selectionColor={cor.destaque}
              multiline
              autoFocus
              editable={!enviando}
              autoCapitalize="sentences"
              maxLength={LIMITE_DO_PEDIDO}
              textAlignVertical="top"
              onFocus={() => setEmUso(true)}
              onBlur={() => setEmUso(false)}
              style={estilos.campo}
            />
            <Text
              style={estilos.contador}
              accessibilityLabel={`${numero(texto.length)} de ${LIMITE_DO_PEDIDO} caracteres`}
            >
              {numero(texto.length)} de {LIMITE_DO_PEDIDO}
            </Text>
          </View>
          <Text style={estilos.nota}>
            {primeiro} decide se aceita e responde quando puder. Links e telefone, só depois disso. Aqui a conversa é
            profissional: sem cantada e sem venda.
          </Text>
          {emComum}
        </>
      )}
    </Formulario>
  );
}

/** Alguém que ainda não conversa comigo escreveu: quem é, o que quer e a escolha, com calma. */
export function PedidoRecebido({ conversa: c }: { conversa: Conversa }) {
  const { codigo, nome, pessoa } = c;
  const primeiro = primeiroNomeDe(nome);
  const consultas = useQueryClient();
  const margens = useSafeAreaInsets();
  const duas = useDuasColunas();
  const agora = useAgora();
  const naFrente = useNaFrente();
  const abrirPerfil = useAbrirPerfil();
  const pedidos = pedidosRecebidos(useInicioDasMensagens(false).data?.conversas ?? []);
  const [fazendo, setFazendo] = useState<'aceitar' | 'recusar' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [bloqueando, setBloqueando] = useState<AlvoParaBloquear | null>(null);

  // Quem escreveu pode apagar o pedido com ele aberto aqui.
  useEmDia(codigo, naFrente);

  // Visto: sai do número do ícone. Quem pediu nunca fica sabendo.
  const ultima = c.mensagens.at(-1)?.seq ?? 0;
  useEffect(() => {
    if (!naFrente || !ultima) return;
    marcarLeitura(consultas, codigo, ultima).catch(() => undefined);
    void dispensarAvisosDaConversa(codigo, nome);
  }, [naFrente, ultima, consultas, codigo, nome]);

  async function decidir(como: 'aceitar' | 'recusar') {
    setFazendo(como);
    setErro(null);
    try {
      if (como === 'aceitar') {
        // A conversa abre no lugar do pedido, com o campo pronto para a resposta.
        useTextoParaOCampo.setState({ codigo, texto: '', combinado: null });
        await aceitarPedido(consultas, codigo);
        tocar(true);
        convidarParaOPush('mensagens', 2_500);
      } else {
        await recusarPedido(consultas, codigo);
        tocar(true);
        avisarNoApp({ texto: `Pedido recusado. Não avisamos ${primeiro}.` });
        voltarParaAsMensagens();
      }
    } catch (e) {
      useTextoParaOCampo.setState({ codigo: null });
      setFazendo(null);
      const frase = falhaDe(e, 'Não deu agora. Confira a internet e tente de novo.');
      if (e instanceof ErroDaApi && e.status === 409) {
        // Mudou neste instante (quem escreveu apagou o pedido): a tela se atualiza, e a frase continua à vista.
        avisarNoApp({ texto: frase, erro: true });
        buscarMudancas(consultas, codigo).catch(() => undefined);
      } else setErro(frase);
    }
  }

  const aqui = pedidos.findIndex((p) => p.codigo === codigo);
  const irPara = (quantos: number) => {
    const outro = pedidos[aqui + quantos];
    if (outro) router.replace({ pathname: '/mensagens/[codigo]', params: { codigo: outro.codigo } });
  };
  // O tempo na comunidade tem o lugar dele, embaixo do nome.
  const fatos = emComumDe({ ...c, naComunidadeDesde: null });
  const quem = (
    <>
      <AvatarDe pessoa={pessoa} tamanho={84} />
      <Text style={estilos.nomeGrande}>{nome}</Text>
      {pessoa?.mentor ? <SeloDoMentor /> : null}
      {pessoa?.linha ? <Text style={estilos.linhaDela}>{pessoa.linha}</Text> : null}
    </>
  );

  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      <View style={[estilos.barra, duas && { paddingLeft: 20, minHeight: 64 }]}>
        {duas ? null : <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltarParaAsMensagens} />}
        <Text style={estilos.titulo} accessibilityRole="header" numberOfLines={1}>
          Pedido de conversa
        </Text>
        {pedidos.length > 1 && aqui >= 0 ? (
          <>
            <BotaoDeIcone
              icone="voltar"
              rotulo="Pedido anterior"
              tamanho={18}
              corDoIcone={cor.texto2}
              desligado={aqui === 0}
              style={aqui === 0 && { opacity: 0.35 }}
              aoTocar={() => irPara(-1)}
            />
            <Text style={estilos.quantos}>
              {aqui + 1} de {numero(pedidos.length)}
            </Text>
            <BotaoDeIcone
              icone="direita"
              rotulo="Próximo pedido"
              tamanho={18}
              corDoIcone={cor.texto2}
              desligado={aqui === pedidos.length - 1}
              style={aqui === pedidos.length - 1 && { opacity: 0.35 }}
              aoTocar={() => irPara(1)}
            />
          </>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={[estilos.recebido, { paddingBottom: margens.bottom + esp.lg }]}>
        {pessoa && c.recebe ? (
          <Toque
            accessibilityRole="button"
            accessibilityLabel={[nome, pessoa.mentor && 'mentor', pessoa.linha].filter(Boolean).join(', ')}
            accessibilityHint="Abre o perfil"
            onPress={() => abrirPerfil(pessoa)}
            style={estilos.pessoa}
          >
            {quem}
          </Toque>
        ) : (
          <View style={estilos.pessoa}>{quem}</View>
        )}
        {c.naComunidadeDesde ? (
          <View style={estilos.desde}>
            <Icone nome="calendario" tamanho={16} cor={cor.texto3} />
            <Text style={estilos.textoDoDesde}>Na comunidade desde {mesEAno(c.naComunidadeDesde)}</Text>
          </View>
        ) : null}

        <View style={estilos.cartao}>
          {c.sobre ? <DeOndeVeio sobre={c.sobre} meuTema /> : null}
          {c.mensagens.map((m) => (
            <View key={m.chave} style={{ gap: 8 }}>
              <Text style={estilos.mensagem} selectable>
                {m.texto}
              </Text>
              <Text style={estilos.quando}>
                {diaDaConversa(m.em, agora)}, {horaDe(m.em)}
              </Text>
            </View>
          ))}
        </View>
        {fatos.length ? (
          <View style={estilos.fatosDoPedido}>
            <Fatos fatos={fatos} />
          </View>
        ) : null}
        <View style={estilos.semAviso}>
          <Icone nome="trancado" tamanho={16} cor={cor.texto3} style={{ marginTop: 1 }} />
          <Text style={estilos.textoDoSemAviso}>
            Se você recusar, não avisamos {primeiro}. Outra mensagem só chega se você aceitar.
          </Text>
        </View>

        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
        <View style={estilos.botoes}>
          {c.impedimento ? (
            <View style={estilos.parado}>
              <MotivoParado codigo={codigo} impedimento={c.impedimento} frase={c.frase} />
            </View>
          ) : (
            <Botao
              rotulo="Aceitar e responder"
              carregando={fazendo === 'aceitar'}
              desligado={fazendo === 'recusar'}
              aoTocar={() => void decidir('aceitar')}
              cheio
            />
          )}
          <Botao
            rotulo="Recusar"
            tipo="secundario"
            carregando={fazendo === 'recusar'}
            desligado={fazendo === 'aceitar'}
            aoTocar={() => void decidir('recusar')}
            cheio
          />
        </View>
        {pessoa ? (
          <View style={estilos.serio}>
            <Toque accessibilityRole="button" onPress={() => setBloqueando({ codigo, nome })} style={estilos.acaoSeria}>
              <Text style={estilos.textoSerio}>Bloquear</Text>
            </Toque>
            <Toque
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/mensagens/denunciar', params: { codigo } })}
              style={estilos.acaoSeria}
            >
              <Text style={estilos.textoSerio}>Denunciar</Text>
            </Toque>
          </View>
        ) : null}
      </ScrollView>
      <DialogoDeBloqueio
        alvo={bloqueando}
        aoFechar={() => setBloqueando(null)}
        aoBloquear={() => {
          avisarNoApp({ texto: `Você bloqueou ${primeiro}.` });
          voltarParaAsMensagens();
        }}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  // escrever
  quem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, marginBottom: esp.sm },
  linhaDoNome: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  detalhe: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  parado: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, backgroundColor: cor.camada },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  seQuiser: { fontFamily: fonte.textoMedio, color: cor.texto3 },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  caixa: {
    minHeight: 176,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada2,
  },
  etiqueta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    marginTop: -4,
    marginRight: -14,
    marginBottom: 2,
  },
  sobre: { flex: 1, fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: tom.claro },
  campo: {
    flex: 1,
    minHeight: 100,
    padding: 0,
    fontFamily: fonte.texto,
    fontSize: 17,
    lineHeight: 25,
    color: cor.texto,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  contador: { alignSelf: 'flex-end', fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  nota: {
    marginTop: 10,
    paddingHorizontal: 2,
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
  fatos: { marginTop: esp.md, padding: 14, borderRadius: 12, backgroundColor: cor.camada },
  // receber
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: esp.xxs },
  titulo: { flex: 1, marginLeft: esp.xxs, fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, color: cor.texto },
  quantos: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  recebido: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 12 },
  pessoa: { alignItems: 'center', gap: 4, paddingHorizontal: 12 },
  nomeGrande: {
    marginTop: 8,
    textAlign: 'center',
    fontFamily: fonte.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: cor.texto,
  },
  linhaDela: { textAlign: 'center', fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  desde: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8 },
  textoDoDesde: {
    flexShrink: 1,
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
    color: cor.texto3,
  },
  cartao: { gap: 10, marginTop: 22, padding: 16, borderRadius: 16, backgroundColor: cor.camada },
  mensagem: { fontFamily: fonte.texto, fontSize: 17, lineHeight: 25, color: cor.texto },
  quando: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  fatosDoPedido: { marginTop: 14, paddingHorizontal: 14 },
  semAviso: { flexDirection: 'row', gap: 8, marginTop: 14, paddingHorizontal: 14 },
  textoDoSemAviso: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto3 },
  erro: {
    marginTop: 14,
    paddingHorizontal: 14,
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 20,
    color: cor.erro,
  },
  botoes: { gap: 8, marginTop: 24 },
  serio: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 8 },
  acaoSeria: { minWidth: 96, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  textoSerio: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.erro },
});
