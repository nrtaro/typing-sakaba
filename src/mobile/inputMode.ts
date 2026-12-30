/** どちらの版を開くか。?input=flick / ?input=keyboard があればそれを優先し、なければ端末で決める */
export function inputMode(search: string, touchOnly: boolean): 'flick' | 'keyboard' {
  const want = new URLSearchParams(search).get('input');
  return want === 'flick' || want === 'keyboard' ? want : touchOnly ? 'flick' : 'keyboard';
}
