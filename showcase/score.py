"""Original 120 BPM score and Foley. No sound library, samples, model or network."""
import math

import numpy as np
from stage import RATE

PI2=2*math.pi


def hz(midi):
    return 440*2**((midi-69)/12)


def time(seconds):
    return np.arange(round(RATE*seconds))/RATE


def stereo(mono,pan=0):
    return (mono[:,None] * np.sqrt([1-pan, 1+pan])).astype('f4')


def envelope(t, attack, decay, tail=.03):
    return np.minimum(t/attack,1)*np.exp(-t/decay)*np.minimum((t[-1]-t)/tail,1)


def tap(rng,kind):
    """Plastic key, bottom-out, return spring. Modifier keys have a larger cavity."""
    heavy = kind in ("space","enter","delete")
    click = kind == "click"
    t=time(.133 if heavy else .087)
    stretch=rng.uniform(.88,1.11)*(.73 if heavy else 1.23 if click else 1)
    z = t * stretch
    noise=rng.normal(size=len(t))
    ring=sum(vol*np.sin(PI2*freq*z)*np.exp(-z/decay)
        for freq,vol,decay in [(302, .47, .014),(754, .29, .009),
                                (1271, .36, .007),(2115, .18, .005),(3336,.12,.017)])
    loose= (np.convolve(noise,np.array([.13,.31,.49,.22,-.12]),'same')*.56+ring)
    answer= .44*np.roll(loose,round(RATE*(.044 if heavy else .029)))
    gate=envelope(t,.00034,.009,.012)
    key=loose*gate+answer*np.roll(gate,round(RATE*(.044 if heavy else .029)))
    key+=.23*np.sin(PI2*z*(179-z*340))*envelope(t,.0009,.021)
    return key*(.32 if heavy else .24 if click else .16)*rng.uniform(.85,1.13)


def brush(rng,seconds,direction):
    t=time(seconds)
    p=t/seconds
    raw=np.convolve(rng.standard_normal(len(t)),np.hanning(50)/22,'same')
    return np.sin(math.pi*p)**2 * (.21*raw+.029*np.sin(PI2*(100*t+direction*230*t*p)))


def melody(note,length=.81,tone=1):
    """Damped tines with a soft inharmonic attack."""
    t=time(length)
    phase=PI2*hz(note)*t
    wave=np.sin(phase+tone*.77*np.sin(phase*2.008)*np.exp(-t*14))
    wave+=.16*np.sin(2.005*phase)*np.exp(-t*4)+.09*np.sin(4.018*phase)*np.exp(-t*9)
    return wave*envelope(t,.0038,length*.34,min(.12,length/3))


def kick():
    t=time(.37)
    return (.92*np.sin(PI2*(52*t+1.97*(1-np.exp(-t*57))))*envelope(t,.00045,.092)
           +.15*np.sin(PI2*731*t)*envelope(t,.00028,.004))


def bass(note,duration):
    t=time(duration)
    a=hz(note)*PI2*t+.39*(1-np.exp(-t*85))
    return np.tanh(1.35*np.sin(a)+.32*np.sin(2*a)+.13*np.sin(3*a))*envelope(t,.008,duration*1.3,.06)


def rhythm(seconds,offset):
    # Repeat the insert's original six-second progression under the paired exports.
    rng=np.random.default_rng(7726+offset)
    bus=np.zeros((round(seconds*RATE),2),dtype="f4")
    def add(when,sound,gain,pan=0):
        i=round((when-offset)*RATE)
        if i>=len(bus) or i+len(sound)<=0:
            return
        start=max(0,-i)
        j=max(0,i)
        n=min(len(bus)-j,len(sound)-start)
        if n>0:
            bus[j:j+n]+=stereo(sound[start:start+n]*gain,pan)
    chords=[(38,[53,57,60,64]),(34,[53,57,62,65]),(31,[53,58,62,69]),(33,[55,58,61,64])]
    for bar in range(offset//2, (offset+seconds)//2):
        b=bar*2
        finale=bar==25
        root,notes=chords[(bar-22 if bar>=22 else bar)%4]
        if finale:
            root,notes=chords[0]
        gain=.66 if bar in (1,2,3,5,9,10,11,17,19,20,21) else 1
        for k,at in enumerate([0] if finale else [0,.765,1.38]):
            for j,note in enumerate(notes):
                length=.87 if k==0 else .46
                if finale:
                    length=2.55
                add(b+at+.008*j,melody(note,length,.67),gain*(.039 if k==0 else .025),j*.33-.52)
        for at,n,d in [(0.027,0,.34),(.397,12,.16),(.758,0,.44),(1.37,7,.26),(1.765,12,.18)]:
            if bar in (0,25) and at>.01:
                continue
            add(b+at,bass(root+n,d),.112*gain)
        if finale:
            add(b,bass(root,1.14),.105*gain)
            continue
        for at in (0,.75,1,1.758) if bar%2==0 else (0,1,1.382):
            if bar in (0,3,5,11,16,21,24) and at>1.06:
                continue
            add(b+at,kick(),.27*gain)
        for step in range(8):
            hit=b+step*.25+(.009 if step%2 else 0)
            if bar<1 or bar in (3,5,11,21) and step>=6:
                continue
            t=time(.105)
            h=rng.standard_normal(len(t))
            h=np.diff(h,prepend=0)*.63
            add(hit,h*envelope(t,.001,.013 if step%2 else .005),(.019 if step%2 else .007)*gain,(-1)**step*.35)
            if step in (2,6):
                t=time(.21)
                noise=rng.standard_normal(len(t))
                noise=np.convolve(noise,[.22,.44,.3,-.12,-.44,-.24,-.16],'same')
                snap=noise*envelope(t,.0009,.028)
                snap+=.43*np.sin(PI2*(202*t+.63*(1-np.exp(-t*36))))*envelope(t,.0004,.023)
                add(hit+.005,snap,.113*gain,.08)
                add(hit+.018,snap,.044*gain,-.32)
        # Reprise the motif as a high response on the print reveal.
        if bar in (0,4,6,7,8,10,12,13,14,15,16,18,20,22,23,24):
            for j,(when,n) in enumerate(((0,2),(.38,1),(.756,3),(1.268,2))):
                note=notes[n]+12
                add(b+when,melody(note,.54),.043*gain,.13*(-1)**j)
                add(b+when+.26,melody(note,.43),.011*gain,-.33*(-1)**j)
    if offset==0:
        for n,at in [(69,50),(72,50.19),(76,50.407),(74,50.72)]:
            add(at,melody(n,1.55,.55),.073,.16*math.sin(n))
            add(at+.28,melody(n,1.18,.5),.023,-.34)
        add(50,kick(),.28)
        for when in (.17,12.012,30.012,50.12):
            add(when,tap(rng,"space"),.45)
        for when,pitch in [(14.25,53),(15,57),(15.75,60),(16.5,64)]:
            add(when,kick(),.22)
            add(when,melody(pitch+12,.49,.53),.057)
    t=time(seconds)
    crackle=rng.uniform(.0,1.,len(t))
    dust=np.where(crackle<.00078,rng.normal(0,.014,size=len(t)),0)
    dust=np.convolve(dust,[.4,.8,1.,.4,.1,-.6,-.2],'same')
    bus+=stereo(dust+np.convolve(rng.normal(0,.00185,size=len(t)),np.ones(7)*.22,'same'))
    bus*=np.minimum(1,(t[-1]-t)/(.21 if offset else .85))[:,None]
    return bus


def tracks(seconds,fps,events,plate,bed=None):
    """Add all diegetic cues on the exact frames that drive the graphics."""
    if bed is None:
        bed=rhythm(seconds,24 if plate else 0)
    levels=[(e["frame"],e["value"]) for e in events if e["type"]=="gain"]
    if levels:
        xs,ys=zip(*levels)
        start,stop=round(xs[0]*RATE/fps),round(xs[-1]*RATE/fps)
        bed[start:stop]*=np.interp(np.arange(start,stop)*fps/RATE,xs,ys)[:,None]
    rng=np.random.default_rng(1242)
    cues=[]
    def cue(f,sound,pan=0):
        cues.append((f,stereo(sound,pan)))
    for e in events:
        kind,f=e["type"],e["frame"]
        if kind in ("key","space","enter","delete","click"):
            cue(f,tap(rng,kind),e.get("pan",0))
        if kind=="enter":
            cue(f+1,melody(69,.37)*.053)
        if kind=="confirm":
            cue(f,melody(74,.63)*.065,-.15)
            cue(f+6,melody(81,.88)*.052,.25)
        if kind=="sweep":
            cue(f,brush(rng,.38,e.get("direction",1)),e.get("pan",.12))
        if kind=="flick":
            cue(f,brush(rng,.09,1)*.58,e["pan"])
            cue(f,tap(rng,"key")*.43,e["pan"])
        if kind=="snap":
            cue(f,tap(rng,"space")*.66)
    if plate:
        for f in (107,198):
            cue(f,brush(rng,.38,1),.19 if f==107 else -.16)
    return bed,cues
