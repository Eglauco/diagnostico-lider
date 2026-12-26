import { KeyboardController } from 'react-native-keyboard-controller';

/** Se o aviso de que ele saiu não chegar até aqui, segue assim mesmo. */
const DEMOROU = 500;

/** Fecha o teclado e espera ele sair da tela. Já fechado (ou no navegador), segue na hora. */
export function fecharOTeclado(): Promise<void> {
  return Promise.race([
    KeyboardController.dismiss(),
    new Promise<void>((seguir) => {
      setTimeout(seguir, DEMOROU);
    }),
  ]);
}
