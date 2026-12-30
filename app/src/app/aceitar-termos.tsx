import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useSessao } from '@/api/sessao';
import { falhaDe } from '@/api/perguntas';
import { PLANOS_NO_APP } from '@/dominio/planos';
import { FALTA_MARCAR } from '@/dominio/termos';
import { Botao, Texto, Toque } from '@/ui/base';
import { TelaDeFormulario } from '@/ui/formulario';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { abrirTermos } from '@/ui/paginas-da-marca';
import { useSairDoApp } from '@/ui/sair';
import { AvisoDaPrivacidade, CaixaDosTermos } from '@/ui/termos';
import { cor, esp, fonte, raio } from '@/ui/tema';

/**
 * Quem já tem conta e ainda não aceitou os Termos para aqui, ao entrar e ao abrir o app: as outras telas nem existem até ela
 * aceitar (o _layout as tira do caminho). Quem não aceita continua com o que é dela: os certificados, a assinatura (para cancelar),
 * o Suporte, sair e excluir a conta.
 */
export default function AceitarTermos() {
  const { pessoa, aceitarTermos } = useSessao();
  const sair = useSairDoApp();
  const [marcada, setMarcada] = useState(false);
  const [semMarcar, setSemMarcar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function continuar() {
    setSemMarcar(!marcada);
    setErro(null);
    if (!marcada) return;
    setEnviando(true);
    try {
      // Deu certo: o _layout troca esta tela pelo Início.
      await aceitarTermos();
    } catch (e) {
      setErro(falhaDe(e, 'Não deu certo agora. Tente de novo.'));
    } finally {
      setEnviando(false);
    }
  }

  const assina = PLANOS_NO_APP && !!pessoa?.plano?.situacao;
  const caminhos: { rotulo: string; icone: NomeDoIcone; aoTocar: () => void }[] = [
    { rotulo: 'Meus certificados', icone: 'certificado', aoTocar: () => router.push('/certificados') },
    ...(assina ? [{ rotulo: 'Meu plano', icone: 'cartao' as const, aoTocar: () => router.push('/meu-plano') }] : []),
    { rotulo: 'Suporte', icone: 'suporte', aoTocar: () => router.push('/suporte') },
    { rotulo: 'Excluir a conta', icone: 'lixeira', aoTocar: () => router.push('/excluir-conta') },
    { rotulo: 'Sair', icone: 'sair', aoTocar: sair },
  ];

  return (
    <TelaDeFormulario
      titulo="Leia e aceite os Termos de uso"
      texto="Em resumo: o app é só para maiores de 18 anos, o que você publica continua sendo seu, e há regras de respeito na comunidade."
      rodape={
        <View style={estilos.semAceitar}>
          <Texto>
            Se preferir não aceitar, você ainda pode baixar os seus certificados,{' '}
            {assina ? 'cancelar a sua assinatura, ' : ''}falar com o Suporte ou excluir a conta.
          </Texto>
          <View style={estilos.caminhos}>
            {caminhos.map((c, i) => (
              <Toque
                key={c.rotulo}
                accessibilityRole="button"
                onPress={c.aoTocar}
                style={[estilos.caminho, i > 0 && estilos.entre]}
              >
                <Icone nome={c.icone} tamanho={22} cor={cor.texto2} />
                <Text style={estilos.nome}>{c.rotulo}</Text>
                <Icone nome="direita" tamanho={18} cor={cor.texto3} />
              </Toque>
            ))}
          </View>
        </View>
      }
    >
      <Botao rotulo="Ler os Termos de uso" tipo="secundario" cheio aoTocar={abrirTermos} />
      <View style={{ gap: esp.xs }}>
        <CaixaDosTermos
          marcada={marcada}
          aoMudar={(nova) => {
            setMarcada(nova);
            setSemMarcar(false);
          }}
          erro={semMarcar ? FALTA_MARCAR : null}
        />
        <AvisoDaPrivacidade />
      </View>
      {erro ? (
        <Texto style={{ color: cor.erro }} accessibilityRole="alert">
          {erro}
        </Texto>
      ) : null}
      <Botao rotulo="Continuar" tipo="destaque" cheio carregando={enviando} aoTocar={() => void continuar()} />
    </TelaDeFormulario>
  );
}

const estilos = StyleSheet.create({
  semAceitar: { width: '100%', gap: esp.sm },
  caminhos: { borderRadius: raio.campo, backgroundColor: cor.camada, overflow: 'hidden' },
  caminho: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 52, paddingHorizontal: esp.md },
  entre: { borderTopWidth: 1, borderTopColor: cor.linha },
  nome: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 16, lineHeight: 21, color: cor.texto },
});
