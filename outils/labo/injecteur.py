# rejoue les évènements evdev dans le serveur X (keycode X = keycode evdev + 8)
import ctypes, sys, os
X=ctypes.CDLL('libX11.so.6'); T=ctypes.CDLL('libXtst.so.6'); X.XOpenDisplay.restype=ctypes.c_void_p
d=ctypes.c_void_p(X.XOpenDisplay(b':77')); f=open(sys.argv[1]); j=open(sys.argv[2],'a',buffering=1)
import time
a={}; E=set(); B={0x110:1,0x111:3,0x112:2}
while True:
    l=f.readline()
    if not l: time.sleep(.003); continue
    t,c,v=map(int,l.split())
    if t==0: 
        if a: T.XTestFakeMotionEvent(d,0,a.get(0,0)*1280//65536,a.get(1,0)*800//65536,0); a={}
        X.XFlush(d); continue
    if t==1:
        # comme le noyau : un état déjà connu est ignoré
        if (c in E)==bool(v): continue
        (E.add if v else E.discard)(c)
    j.write(l)
    if t==1:
        if c in B: T.XTestFakeButtonEvent(d,B[c],v,0)
        else: T.XTestFakeKeyEvent(d,c+8,v,0)
    elif t==2:
        if c in(0,1): T.XTestFakeRelativeMotionEvent(d,v if c==0 else 0,v if c==1 else 0,0)
        elif c in(8,6):
            b=(4 if v>0 else 5) if c==8 else (7 if v>0 else 6)
            for _ in range(abs(v)): T.XTestFakeButtonEvent(d,b,1,0);T.XTestFakeButtonEvent(d,b,0,0)
    elif t==3: a[c]=v
