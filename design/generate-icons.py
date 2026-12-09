import sys, math
out=sys.argv[1]
C={'creme':'#F7E2B4','dunkel':'#1E1E20'}
P,O,R='#568A99','#FF914D','#E85E5E'
def frame(bg,inner,name):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <title>LunaMail – {name}</title>
  <rect width="512" height="512" rx="116" fill="{bg}"/>
{inner}
</svg>
'''
# A: Streifen-Brief – Umschlag aus drei Bändern, Klappe als Ausschnitt
def streifen(bg):
    return f'''  <defs>
    <clipPath id="umschlag"><rect x="80" y="128" width="352" height="256" rx="48"/></clipPath>
  </defs>
  <g clip-path="url(#umschlag)">
    <rect x="80" y="128" width="352" height="86" fill="{P}"/>
    <rect x="80" y="213" width="352" height="86" fill="{O}"/>
    <rect x="80" y="298" width="352" height="86" fill="{R}"/>
  </g>
  <polyline points="122,166 256,268 390,166" fill="none" stroke="{bg}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>'''
# B: Regenbogen-Mond – drei verschachtelte Sicheln
def mond(bg):
    cx,cy=236,278
    cxc,cyc=348,166
    bands=[(180,158,P),(136,158,O),(92,158,R)]
    defs=[];parts=[]
    for i,(r,rc,col) in enumerate(bands):
        defs.append(f'<mask id="m{i}"><rect x="-50" y="-50" width="612" height="612" fill="#fff"/><circle cx="{cxc}" cy="{cyc}" r="{rc}" fill="#000"/></mask>')
        parts.append(f'  <circle cx="{cx}" cy="{cy}" r="{r}" fill="{col}" mask="url(#m{i})"/>')
    return "  <defs>"+"".join(defs)+"</defs>\n"+"\n".join(parts)
# C: Bogen-Brief – AS-Cloud-Bogen steigt aus dem Umschlag
def bogen(bg):
    return f'''  <path d="M136 300 A120 120 0 0 1 376 300" fill="none" stroke="{O}" stroke-width="44" stroke-linecap="round"/>
  <path d="M196 300 A60 60 0 0 1 316 300" fill="none" stroke="{R}" stroke-width="44" stroke-linecap="round"/>
  <path d="M88 236 L256 344 L424 236 L424 352 Q424 400 376 400 L136 400 Q88 400 88 352 Z" fill="{P}" stroke="{P}" stroke-width="8" stroke-linejoin="round"/>'''
for motif,fn,label in [('streifen',streifen,'Streifen-Brief'),('bogen',bogen,'Bogen-Brief')]:
    for tone in ['creme','dunkel']:
        open(f'{out}/{motif}-{tone}.svg','w').write(frame(C[tone],fn(C[tone]),f'{label} {tone}'))
