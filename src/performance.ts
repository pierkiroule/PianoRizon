// Passive MIDI: no local-control, patch, volume or loopback commands.
export function pianoEvent(data: Uint8Array | number[]) {
  if(data.length<3 || data[1]>127 || data[2]>127) return null
  const [status,n,v]=data, op=status&240
  if((op===144||op===128)&&n>=21&&n<=108)
    return {kind:op===144&&v?'on':'off',n,v} as const
  if(op===176&&(n===64||n===66)) return {kind:n===64?'sustain':'middle',on:v>=64} as const
  if(op===176&&(n===120||n===123)) return {kind:'reset'} as const
  return null
}
export function keyPan(n:number,width=1){return Math.max(-.72,Math.min(.72,(n-64.5)/43.5*.72*width))||0}
