import sys
out=sys.argv[1]
# Flach wie AS-Cloud/AS-Management: volle Farbflächen, keine Verläufe, kein Glanz, keine Schatten.
P,O,R='#568A99','#FF914D','#E85E5E'
TONES={
 'creme':  dict(bg='#F7E2B4', back='#3F6B78', front=P, paper='#FFF8EA', bar=P),
 'dunkel': dict(bg='#1E1E20', back='#3F6B78', front=P, paper='#FFF8EA', bar=P),
 'petrol': dict(bg=P, back='#D9BC85', front='#F7E2B4', paper='#FFFFFF', bar='#3F6B78'),
}
NAMES={'creme':'hell','dunkel':'dunkel','petrol':'Petrol'}
def svg(t):
    c=TONES[t]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <title>LunaMail – Brief {NAMES[t]}</title>
  <rect width="1024" height="1024" rx="232" fill="{c['bg']}"/>
  <!-- Rückseite mit offener Klappe -->
  <path d="M196 500 L512 262 L828 500 L828 744 Q828 804 768 804 L256 804 Q196 804 196 744 Z" fill="{c['back']}" stroke="{c['back']}" stroke-width="36" stroke-linejoin="round"/>
  <!-- Brief mit den drei AS-Streifen -->
  <rect x="276" y="236" width="472" height="470" rx="30" fill="{c['paper']}"/>
  <rect x="332" y="292" width="236" height="46" rx="23" fill="{c['bar']}"/>
  <rect x="332" y="364" width="360" height="40" rx="20" fill="{O}"/>
  <rect x="332" y="430" width="296" height="40" rx="20" fill="{R}"/>
  <!-- Vorderseite -->
  <path d="M196 512 L512 704 L828 512 L828 744 Q828 804 768 804 L256 804 Q196 804 196 744 Z" fill="{c['front']}" stroke="{c['front']}" stroke-width="36" stroke-linejoin="round"/>
</svg>
'''
for t in TONES:
    open(f'{out}/brief-{t}.svg','w').write(svg(t))
