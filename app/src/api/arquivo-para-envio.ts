import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * Um arquivo do aparelho dentro de um FormData. O fetch do Expo não aceita o { uri, name, type } do React Native: a chamada
 * nem sai, e a tela diria que falta internet. O File lê o arquivo na hora do envio, com o nome e o tipo pela extensão. No
 * navegador, vai o próprio conteúdo.
 */
export const arquivoParaEnvio = async (uri: string): Promise<Blob> =>
  Platform.OS === 'web' ? (await fetch(uri)).blob() : new File(uri);
