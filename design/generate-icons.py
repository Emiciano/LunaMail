import sys
out=sys.argv[1]
TONES={
 'creme':  dict(bg1='#FCEFCF', bg2='#EFD49F', rim='rgba(255,255,255,0.65)', shade='0.22', gloss='0.28', back1='#3E6B78', back2='#2F5560', f1='#6AA5B5', f2='#4B7F8E', paper1='#FFFDF8', paper2='#F3EADB'),
 'dunkel': dict(bg1='#34343A', bg2='#141416', rim='rgba(255,255,255,0.12)', shade='0.55', gloss='0.07', back1='#3E6B78', back2='#2B4D57', f1='#6AA5B5', f2='#4B7F8E', paper1='#FFFDF8', paper2='#EFE4D1'),
 'petrol': dict(bg1='#6FA9B8', bg2='#467A89', rim='rgba(255,255,255,0.35)', shade='0.30', gloss='0.22', back1='#D9BE8A', back2='#C4A570', f1='#FCEFCF', f2='#EBCF98', paper1='#FFFFFF', paper2='#F4EEE4'),
}
NAMES={'creme':'hell','dunkel':'dunkel','petrol':'Petrol'}
O1,O2='#FFA266','#F5853F'; R1,R2='#EF7070','#D94F52'; P1,P2='#6AA5B5','#4B7F8E'
def svg(t):
    c=TONES[t]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <title>LunaMail – Brief {NAMES[t]}</title>
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c['bg1']}"/><stop offset="1" stop-color="{c['bg2']}"/></linearGradient>
    <linearGradient id="back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c['back1']}"/><stop offset="1" stop-color="{c['back2']}"/></linearGradient>
    <linearGradient id="front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c['f1']}"/><stop offset="1" stop-color="{c['f2']}"/></linearGradient>
    <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c['paper1']}"/><stop offset="1" stop-color="{c['paper2']}"/></linearGradient>
    <linearGradient id="o" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{O1}"/><stop offset="1" stop-color="{O2}"/></linearGradient>
    <linearGradient id="r" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{R1}"/><stop offset="1" stop-color="{R2}"/></linearGradient>
    <linearGradient id="p" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{P1}"/><stop offset="1" stop-color="{P2}"/></linearGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="{c['gloss']}"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="26"/></filter>
    <filter id="lift" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000" flood-opacity="0.18"/></filter>
    <filter id="up" x="-20%" y="-40%" width="140%" height="160%"><feDropShadow dx="0" dy="-8" stdDeviation="12" flood-color="#000" flood-opacity="0.22"/></filter>
    <clipPath id="icon"><rect width="1024" height="1024" rx="232"/></clipPath>
  </defs>
  <g clip-path="url(#icon)">
    <rect width="1024" height="1024" fill="url(#bg)"/>
    <ellipse cx="512" cy="836" rx="330" ry="46" fill="#000" opacity="{c['shade']}" filter="url(#soft)"/>
    <!-- Rückseite mit offener Klappe -->
    <path d="M196 500 L512 262 L828 500 L828 744 Q828 804 768 804 L256 804 Q196 804 196 744 Z" fill="url(#back)" stroke="url(#back)" stroke-width="36" stroke-linejoin="round"/>
    <!-- Brief -->
    <g filter="url(#lift)">
      <rect x="276" y="236" width="472" height="470" rx="30" fill="url(#paper)"/>
      <rect x="336" y="300" width="230" height="34" rx="17" fill="url(#p)"/>
      <rect x="336" y="356" width="352" height="22" rx="11" fill="url(#o)"/>
      <rect x="336" y="400" width="300" height="22" rx="11" fill="url(#r)"/>
      <rect x="336" y="452" width="352" height="16" rx="8" fill="#000" opacity="0.08"/>
      <rect x="336" y="490" width="270" height="16" rx="8" fill="#000" opacity="0.08"/>
    </g>
    <!-- Vorderseite -->
    <g filter="url(#up)">
      <path d="M196 512 L512 704 L828 512 L828 744 Q828 804 768 804 L256 804 Q196 804 196 744 Z" fill="url(#front)" stroke="url(#front)" stroke-width="36" stroke-linejoin="round"/>
    </g>
    <path d="M214 780 L452 640 M810 780 L572 640" stroke="#000" stroke-opacity="0.10" stroke-width="10" stroke-linecap="round"/>
    <path d="M196 512 L512 704 L828 512" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Glanz und Kante -->
    <rect width="1024" height="1024" fill="url(#gloss)"/>
  </g>
  <rect x="3" y="3" width="1018" height="1018" rx="229" fill="none" stroke="{c['rim']}" stroke-width="6"/>
</svg>
'''
for t in TONES:
    open(f'{out}/brief-{t}.svg','w').write(svg(t))
