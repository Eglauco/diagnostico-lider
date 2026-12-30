import { useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { enderecoDaPagina } from '@/api/cliente';
import { mudarAjustes } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { ateQuando, type AjustesDasMensagens } from '@/dominio/mensagens';
import { Botao, tocar } from '@/ui/base';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { avisarNoApp } from '@/ui/recado-do-app';
import { cor, fonte } from '@/ui/tema';

import { AceiteDasRegras } from './regras';

/** Abre a decisão da equipe no site (a página dela não existe no app). */
export const abrirDecisao = (decisao: string) =>
  void WebBrowser.openBrowserAsync(enderecoDaPagina(`/portal-lider/comunidade/moderacao/${decisao}`));

/** O que está fora do comum nas minhas mensagens (pausadas pela equipe ou desligadas) e o que fazer, quando há. */
export function AvisosDoEstado({
  ajustes: a,
  agora,
  temConversas,
  semLigar,
}: {
  ajustes: AjustesDasMensagens;
  agora: number;
  /** Só com alguma conversa faz sentido dizer que ela continua guardada. */
  temConversas?: boolean;
  /** Nos ajustes, a chave grande já diz que estão desligadas. */
  semLigar?: boolean;
}) {
  const consultas = useQueryClient();
  const [ligando, setLigando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function ligar() {
    setLigando(true);
    setErro(null);
    try {
      await mudarAjustes(consultas, { ligadas: true, aceitoAsRegras: true });
      tocar(true);
      avisarNoApp({ texto: 'Mensagens ligadas.' });
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para ligar agora. Confira a internet e tente de novo.'));
    } finally {
      setLigando(false);
    }
  }

  const decisao = a.decisao;
  const verOMotivo = decisao ? { rotulo: 'Ver o motivo', aoTocar: () => abrirDecisao(decisao) } : undefined;

  // O prazo venceu com a tela aberta: some já, sem esperar a próxima leitura.
  if (a.suspensaAte && Date.parse(a.suspensaAte) > agora)
    return (
      <Cartao icone="alerta" titulo="As suas mensagens estão pausadas." acao={verOMotivo}>
        {`A equipe pausou ${ateQuando(a.suspensaAte, agora)}.${temConversas ? ' Você continua lendo o que já foi conversado.' : ''}`}
      </Cartao>
    );
  if (a.ligadas === false && !semLigar)
    return (
      <Cartao
        icone="interruptor"
        titulo="As suas mensagens estão desligadas."
        acao={{ rotulo: 'Ligar', aoTocar: () => void ligar(), carregando: ligando }}
        aceite={!a.aceitouRegras}
        erro={erro}
      >
        {`Ninguém manda mensagem para você, e você também não manda.${temConversas ? ' O que já foi conversado continua aqui.' : ''}`}
      </Cartao>
    );
  return null;
}

function Cartao({
  icone,
  titulo,
  acao,
  aceite,
  erro,
  children,
}: {
  icone: NomeDoIcone;
  titulo: string;
  acao?: { rotulo: string; aoTocar: () => void; carregando?: boolean };
  /** Tocar no botão também aceita as regras da comunidade. */
  aceite?: boolean;
  erro?: string | null;
  children: string;
}) {
  return (
    <View style={estilos.cartao}>
      <Icone nome={icone} tamanho={22} cor={cor.texto2} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={estilos.titulo}>{titulo}</Text>
        <Text style={estilos.texto}>{children}</Text>
        {erro ? (
          <Text style={[estilos.texto, { color: cor.erro }]} role="alert">
            {erro}
          </Text>
        ) : null}
        {acao ? (
          <Botao
            rotulo={acao.rotulo}
            tipo="secundario"
            carregando={acao.carregando}
            aoTocar={acao.aoTocar}
            style={estilos.botao}
          />
        ) : null}
        {aceite ? <AceiteDasRegras ao="ligar" /> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 12,
    marginBottom: 6,
    padding: 14,
    borderRadius: 12,
    backgroundColor: cor.camada,
  },
  titulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 21, color: cor.texto },
  texto: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  botao: { alignSelf: 'flex-start', marginTop: 6 },
});
