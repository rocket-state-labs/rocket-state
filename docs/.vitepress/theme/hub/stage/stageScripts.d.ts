/**
 * What an import of a stage's module with `?stage` or `?frame` gives: the address of its
 * script, bundled as a developer runs it (`stageFrames.ts`).
 */
declare module '*?stage' {
  const address: string;
  export default address;
}
declare module '*?frame' {
  const address: string;
  export default address;
}
declare module '*?frame&react=18' {
  const address: string;
  export default address;
}
declare module '*?stage&react=18' {
  const address: string;
  export default address;
}
