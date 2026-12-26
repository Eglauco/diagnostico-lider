/**
 * Um arquivo que vai junto com o build (`import url from './foto.avif' with { loader: 'file' }`): o nome ganha uma marca do
 * conteúdo, e o navegador o guarda por um ano (as pastas de arquivos que mudam de nome, em SpaWebConfig).
 */
declare module '*.avif' {
  const url: string;
  export default url;
}
declare module '*.webp' {
  const url: string;
  export default url;
}
declare module '*.filme' {
  const url: string;
  export default url;
}
declare module '*.mp4' {
  const url: string;
  export default url;
}
declare module '*.mp3' {
  const url: string;
  export default url;
}
