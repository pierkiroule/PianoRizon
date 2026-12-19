type Port={id:string;name:string|null;manufacturer?:string|null}
type AudioPort={deviceId:string;label:string}
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
const brands=['yamaha','roland','kawai','casio','korg','studiologic','kurzweil','nord','dexibell','arturia']
const brand=(s:string)=>brands.find(x=>s.toLowerCase().includes(x))
const safeAudio=(p:AudioPort)=>p.deviceId&&!['default','communications'].includes(p.deviceId)&&p.label&&!/built[ -]?in|internal|intégré|webcam|headset|earbuds|bluetooth|casque|speakerphone|caméra|phone mic|microphone|microphone intégré/i.test(p.label)
export function matchingOutput<T extends Port>(input:Port,outputs:T[]):T|undefined{
 // Do not guess if the system has multiple I/O pairs; send to an explicitly matched device only.
 const exact=outputs.filter(p=>norm(p.name||'')&&norm(p.name||'')===norm(input.name||'')&&(!p.manufacturer||!input.manufacturer||norm(p.manufacturer)===norm(input.manufacturer)))
 return exact.length===1?exact[0]:undefined
}
export function matchingAudio<T extends AudioPort>(input:Port,ports:T[]):T|undefined{
 const label=[input.name,input.manufacturer].filter(Boolean).join(' ')
 const b=brand(label)
 const identity=norm(input.name||'')
 const candidates=ports.filter(p=>safeAudio(p))
 const exact=candidates.filter(p=>identity.length>=5&&norm(p.label).includes(identity))
 if(exact.length===1)return exact[0]
 if(!b)return
 const matched=candidates.filter(p=>brand(p.label)===b&&/piano|usb|clp|clavinova|privia|celviano|digital|rd[ -]?\d|fp[ -]?\d|es[ -]?\d|ca[ -]?\d|cn[ -]?\d/i.test(p.label))
 // Brand alone isn't sufficient when there are named but conflicting numbered models.
 const model=label.match(/\b([a-z]{1,5})[ -]?(\d{2,4})\b/i)
 const safe=model?matched.filter(p=>norm(p.label).includes(norm(model[0]))||/usb audio/i.test(p.label)&&!/[a-z]{1,5}[ -]?\d{2,4}/i.test(p.label)):matched
 return safe.length===1?safe[0]:undefined
}
