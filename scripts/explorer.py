"""Bundle pinned public-domain MIDI and CC0 piano, served only on demand."""
import hashlib, json, pathlib, re, shutil, subprocess, tempfile
P=pathlib.Path
out=P('public/explorer')
out.mkdir(parents=True,exist_ok=True)
def get(url,path,sha):
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest()!=sha:
        subprocess.run(['curl','-fsSL','--retry','3','--max-time','60',url,'-o',str(path)],check=True)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=sha: raise ValueError(url)
base='https://www.mutopiaproject.org/ftp/'
get(base+'SatieE/gymnopedie_1/gymnopedie_1.mid',out/'satie.mid','09ce7337b4bf42ba12e1aa64b4c7dc7fcfa6455f1070cb12f8880a755df97384')
get(base+'BeethovenLv/WoO59/fur_Elise_WoO59/fur_Elise_WoO59.mid',out/'beethoven.mid','1c12c21c7bbf4cf163896732672648a69d497636059837abd153c71abe50215a')
# Reuse only an exact, previously verified generated bank. This makes repeat
# builds possible offline and avoids an extraction dependency in that case.
expected = {
    'kw.bin': 'b64957617058f711acc7f5e464b8c25935f9625ff8363e89c76ef8a99012e85a',
    'kw.json': 'b8f7ac4512fb1b9f3609ebfd9834a33c42778a8623335b7dde12131f79af8cf8',
}
def valid_bank():
    return all((out/name).is_file() and hashlib.sha256((out/name).read_bytes()).hexdigest()==sha for name,sha in expected.items())
if valid_bank():
    print('Verified cached demo piano')
    raise SystemExit(0)
with tempfile.TemporaryDirectory() as d:
    p=P(d)/'kw.7z'
    get('https://freepats.zenvoid.org/Piano/UprightPianoKW/UprightPianoKW-small-SFZ+FLAC-20190703.7z',p,'e346ef198fcda0694fc66ddb80c2db2a1c700e96e3a1801930e3cebfed37047f')
    if shutil.which('7z'): subprocess.run(['7z','x',str(p),'-o'+d],check=True)
    else:
        import py7zr
        with py7zr.SevenZipFile(p) as z: z.extractall(d)
    f=next(P(d).rglob('*.sfz'))
    zones=[]
    with (out/'kw.bin').open('wb') as bank:
        for part in f.read_text().split('<region>')[1:]:
            a=dict(re.findall(r'(\w+)=(\S+)',part))
            data=(f.parent/a['sample']).read_bytes()
            zones.append([int(a.get(k,0)) for k in ['lokey','hikey','pitch_keycenter','loop_start','loop_end']]+[bank.tell(),len(data)])
            bank.write(data)
    assert len(zones)==26
    (out/'kw.json').write_text(json.dumps(zones))

if not valid_bank():
    raise ValueError('Extracted demo piano does not match the pinned bank')
