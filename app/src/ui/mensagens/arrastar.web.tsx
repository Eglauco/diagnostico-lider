import { View } from 'react-native';

import type { PropsDoArrastar } from './arrastar';

/** No navegador não se arrasta (o mouse seleciona e rola): responder fica no menu da mensagem. */
export function Arrastar({ ref, style, children }: PropsDoArrastar) {
  return (
    <View ref={ref} style={style}>
      {children}
    </View>
  );
}
