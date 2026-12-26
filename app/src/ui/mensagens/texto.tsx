import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { rotaDoLink } from '@/dominio/links';
import { TEXTO_LONGO } from '@/dominio/mensagens';
import { cor, fonte } from '@/ui/tema';

const LINK = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
/** A pontuação do fim da frase não é do endereço. */
const PONTUACAO_NO_FIM = /[.,;:!?)\]}…]+$/;
/** Além destas linhas, também corta: uma lista comprida ocupa a tela tanto quanto um texto comprido. */
const LINHAS = 16;
const CORTE = 480;

/** O texto em pedaços: os endereços separados, para abrir com um toque. */
export function pedacosDe(texto: string): { texto: string; link: boolean }[] {
  const pedacos: { texto: string; link: boolean }[] = [];
  let ate = 0;
  for (const achado of texto.matchAll(LINK)) {
    const link = achado[0].replace(PONTUACAO_NO_FIM, '');
    if (link.length < 8) continue;
    if (achado.index > ate) pedacos.push({ texto: texto.slice(ate, achado.index), link: false });
    pedacos.push({ texto: link, link: true });
    ate = achado.index + link.length;
  }
  if (ate < texto.length) pedacos.push({ texto: texto.slice(ate), link: false });
  return pedacos;
}

export const linkDe = (texto: string | null) => pedacosDe(texto ?? '').find((p) => p.link)?.texto ?? null;

/** Um link do portal abre a tela do app; o resto, no navegador. */
export function abrirLink(link: string): void {
  const endereco = /^www\./i.test(link) ? `https://${link}` : link;
  const rota = rotaDoLink(endereco);
  if (rota) router.push(rota);
  else void WebBrowser.openBrowserAsync(endereco).catch(() => undefined);
}

const EMENDA = 0x200d;
const VARIACAO = 0xfe0f;

/** Só emojis (até três): aparecem grandes, sem a bolha. */
export function soEmojis(texto: string | null): boolean {
  let quantos = 0;
  let emendado = false;
  for (const letra of (texto ?? '').trim()) {
    const c = letra.codePointAt(0)!;
    if (c === VARIACAO || (c >= 0x1f3fb && c <= 0x1f3ff)) continue;
    if (c === EMENDA) {
      emendado = true;
      continue;
    }
    const emoji = (c >= 0x1f300 && c <= 0x1faff) || (c >= 0x2600 && c <= 0x27bf) || (c >= 0x2b00 && c <= 0x2bff);
    if (!emoji) return false;
    if (!emendado) quantos++;
    emendado = false;
  }
  return quantos > 0 && quantos <= 3;
}

/** O começo de um texto comprido, até o fim de uma palavra (nulo: cabe inteiro). */
function comeco(texto: string): string | null {
  const linhas = texto.split('\n');
  if (texto.length <= TEXTO_LONGO && linhas.length <= LINHAS) return null;
  const curto = linhas
    .slice(0, LINHAS - 4)
    .join('\n')
    .slice(0, CORTE);
  return `${curto.replace(/\s+\S*$/, '')}…`;
}

/** O texto de uma mensagem, com os endereços abrindo com um toque e o "Ler mais" no comprido. */
export function TextoDaMensagem({
  texto,
  style,
  corDoLink = cor.destaque,
  aoSegurar,
  fim,
}: {
  texto: string;
  style?: StyleProp<TextStyle>;
  corDoLink?: string;
  /** Segurar um endereço (ou o "Ler mais") faz o mesmo que segurar o resto da mensagem: o toque para nele. */
  aoSegurar?: () => void;
  /** O que vem na mesma linha, no fim ("editada"). */
  fim?: ReactNode;
}) {
  const [tudo, setTudo] = useState(false);
  const cortado = tudo ? null : comeco(texto);
  return (
    <Text style={[estilos.texto, style]}>
      {pedacosDe(cortado ?? texto).map((p, i) =>
        p.link ? (
          <Text
            key={i}
            style={{ color: corDoLink, textDecorationLine: 'underline' }}
            onPress={() => abrirLink(p.texto)}
            onLongPress={aoSegurar}
            accessibilityRole="link"
          >
            {p.texto}
          </Text>
        ) : (
          p.texto
        ),
      )}
      {cortado ? (
        <Text style={[estilos.lerMais, { color: corDoLink }]} onPress={() => setTudo(true)} onLongPress={aoSegurar}>
          {' Ler\u00a0mais'}
        </Text>
      ) : null}
      {fim}
    </Text>
  );
}

const estilos = StyleSheet.create({
  texto: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 22, color: cor.texto },
  lerMais: { fontFamily: fonte.textoForte },
});
