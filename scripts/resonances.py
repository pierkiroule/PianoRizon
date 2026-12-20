"""Generate attack-free CC0 tails from a checkout of freepats/upright-piano-KW.
Usage: python3 scripts/resonances.py /path/to/upright-piano-KW
Requires ffmpeg; no third-party Python packages. Committed output is lossless FLAC.
"""
import pathlib, subprocess, sys, json, hashlib, math, array
src=pathlib.Path(sys.argv[1])/'samples'
out=pathlib.Path('public/resonances')
out.mkdir(parents=True,exist_ok=True)
manifest=[]
for n in [21,27,33,39,45,51,57,63,69,75,81,87,93,99,105,108]:
    name=('C','C#','D','D#','E','F','F#','G','G#','A','A#','B')[n%12]+str(n//12-1)+'vL.flac'
    # Never retain the hammer transient; a raised-cosine entrance is also baked in.
    raw=subprocess.check_output(['ffmpeg','-v','error','-ss','0.19','-i',str(src/name),'-t','2.1','-ac','1','-ar','32000','-f','f32le','-'])
    samples=array.array('f');samples.frombytes(raw)
    if not samples or max(map(abs,samples))<1e-5: raise ValueError(name)
    peak=max(map(abs,samples))
    # source normalization preserves decay; no compression/no looping.
    scale=.72/peak
    for i,x in enumerate(samples):
        a=min(1,i/3200);b=min(1,(len(samples)-1-i)/4800)
        samples[i]=x*scale*(.5-.5*math.cos(math.pi*a))*(.5-.5*math.cos(math.pi*b))
    path=out/f'{n}.flac'
    subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar','32000','-ac','1','-i','-','-sample_fmt','s16','-compression_level','8',str(path)],input=samples.tobytes(),check=True)
    manifest.append(dict(note=n,source=name,seconds=round(len(samples)/32000,4),sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
(out/'manifest.json').write_text(json.dumps({'source':'https://github.com/freepats/upright-piano-KW','revision':'570f6c60ed2eff67accad3b85d5b452e57a3ad28','license':'CC0-1.0','samples':manifest},indent=2)+'\n')
