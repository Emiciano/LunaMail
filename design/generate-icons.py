import sys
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
def brief(bg):
    return f'''  <rect x="92" y="138" width="328" height="240" rx="40" fill="{P}"/>
  <polyline points="134,184 256,276 378,184" fill="none" stroke="{O}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  <polyline points="134,240 256,332 378,240" fill="none" stroke="{R}" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>'''
import math
def arc(cx,cy,r,a0,a1):
    # Bogen gegen den Uhrzeigersinn von a0 nach a1 (Grad, 0 = rechts, y nach unten)
    x0,y0=cx+r*math.cos(math.radians(a0)),cy-r*math.sin(math.radians(a0))
    x1,y1=cx+r*math.cos(math.radians(a1)),cy-r*math.sin(math.radians(a1))
    large=1 if (a1-a0)%360>180 else 0
    return f"M{x0:.1f} {y0:.1f} A{r} {r} 0 {large} 0 {x1:.1f} {y1:.1f}"
def mond(bg):
    return f'''  <defs>
    <mask id="sichel">
      <rect x="-32" y="-32" width="576" height="576" fill="#fff"/>
      <circle cx="300" cy="206" r="138" fill="#000"/>
    </mask>
  </defs>
  <g transform="translate(16 -8)">
  <circle cx="232" cy="270" r="158" fill="{P}" mask="url(#sichel)"/>
  <rect x="236" y="196" width="168" height="124" rx="24" fill="{O}"/>
  <polyline points="266,226 320,268 374,226" fill="none" stroke="{R}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
  </g>'''
for motif,fn,label in [('brief',brief,'Brief'),('mond',mond,'Mond')]:
    for tone in ['creme','dunkel']:
        open(f'{out}/{motif}-{tone}.svg','w').write(frame(C[tone],fn(C[tone]),f'{label} {tone}'))
