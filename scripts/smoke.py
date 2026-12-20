"""Optional production UI smoke test. Run with a local Vite preview and Python Playwright.
This exercises a simulated hardware boundary, not a physical Yamaha.
"""
import os
from playwright.sync_api import sync_playwright
from pathlib import Path
import struct
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--single-process','--no-zygote','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required'])
    context=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True,accept_downloads=True)
    page=context.new_page()
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script('''(() => {
      const log=window.midiLog=[];
      const input={id:'i',name:'Yamaha CLP-825',manufacturer:'Yamaha',state:'connected',open:async()=>{},close:async()=>{}};
      const output={id:'o',name:'Yamaha CLP-825',manufacturer:'Yamaha',state:'connected',open:async()=>{},close:async()=>{},send:(d)=>log.push([...d])};
      const access={inputs:new Map([['i',input]]),outputs:new Map([['o',output]])};
      Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
      window.press=(...d)=>input.onmidimessage?.({data:Uint8Array.from(d)});
      // Hardware fixture: exercise the native bridge boundary without claiming a real piano.
      window.usbInputs=()=>[{deviceId:'native-piano',kind:'audioinput',label:'USB Yamaha CLP-825'},{deviceId:'native-mic',kind:'audioinput',label:'USB microphone'}];
      window.readUsb=async(id,replay,signal,tail)=>{
        if(id!=='native-piano')throw Error('wrong input '+id);
        window.captureCount=(window.captureCount||0)+1;
        const start=log.length;await replay();signal.throwIfAborted();
        const notes=log.slice(start).filter(d=>d[0]===145&&d[2]>0);
        const rate=44100,frames=rate*3,L=new Float32Array(frames),R=new Float32Array(frames);
        let peak=0;
        for(let i=8820;i<frames;i++){const t=(i-8820)/rate;let v=0;
          for(const d of notes)v+=.08*Math.sin(2*Math.PI*440*2**((d[1]-69)/12)*t)*Math.exp(-t*2)*Math.min(1,t*120);
          L[i]=v;R[i]=.91*v+.012*Math.sin(2*Math.PI*276*t)*Math.exp(-t*2)*Math.min(1,t*120);peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));}
        return {rate,frames,channels:[L,R],peak,replayOffsetMs:200};
      };
    })()''')
    page.goto(os.environ.get('PIANORIZON_URL','http://127.0.0.1:4173/'),wait_until='networkidle')
    page.get_by_role('button',name='Connecter mon piano').click()
    page.get_by_role('button',name='Piano connecté',exact=True).wait_for(timeout=15000)
    page.get_by_text('Mécanique & résonances stéréo prêtes').wait_for(timeout=20000)
    page.get_by_role('button',name='Atelier',exact=True).click()
    page.get_by_role('button',name='Cathédrale',exact=True).click()
    page.get_by_role('button',name='Pluie',exact=True).click()
    page.get_by_role('slider',name='Intimité mécanique').fill('0.78')
    page.get_by_role('textbox',name='Nom de ma version').fill('Test Production')
    page.locator('dialog[open]').get_by_role('button',name='Enregistrer',exact=True).click()
    page.get_by_text('O•° enregistré.',exact=True).wait_for()
    page.get_by_role('button',name='Fermer',exact=True).click()
    page.get_by_role('button',name='Enregistrer une improvisation MIDI').click()
    page.evaluate('press(144,48,88);press(144,72,82)')
    page.wait_for_timeout(350)
    page.evaluate('press(128,48,0);press(128,72,0)')
    page.wait_for_timeout(200)
    page.get_by_role('button',name='Terminer la prise').click()
    page.get_by_role('button',name='Créer mon audio HD').wait_for()
    assert page.get_by_text('USB microphone',exact=True).count()==0
    page.get_by_role('button',name='Créer mon audio HD').click()
    page.get_by_role('button',name='Écouter le rendu HD').wait_for(timeout=60000)
    assert page.evaluate('captureCount')>=3
    with page.expect_download() as dw:
        page.get_by_role('button',name='Exporter WAV 24 bits').click()
    wav=Path(dw.value.path()).read_bytes()
    assert wav[:4]==b'RIFF' and struct.unpack_from('<H',wav,22)[0]==2 and struct.unpack_from('<H',wav,34)[0]==24
    print('MIDI fixture -> selective USB passes -> stereo WAV24: OK',len(wav),flush=True)
    with page.expect_download(timeout=60000) as dw:
        page.get_by_role('button',name='Exporter MP3').click()
    mp3=Path(dw.value.path()).read_bytes()
    assert len(mp3)>3000
    print('MP3 encode: OK',len(mp3),flush=True)
    page.get_by_role('button',name='Fermer',exact=True).click()
    page.get_by_role('button',name='Piano connecté',exact=True).click()
    page.get_by_text('Paramètres avancés · équilibre sonore').click()
    assert page.get_by_role('button',name='Tester la stéréo · deux notes').is_visible()
    page.get_by_role('button',name='Déconnecter',exact=True).click()
    assert page.evaluate('midiLog.some(d=>d[0]===176&&d[1]===122&&d[2]===127)')
    print('MIDI teardown and diagnostic access OK',flush=True)
    assert not errors,errors
    print('Page errors:',errors,flush=True)
    browser.close()
