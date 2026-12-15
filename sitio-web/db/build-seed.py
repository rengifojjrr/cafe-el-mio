"""Genera db/seed-products.json: las 64 referencias del anexo del encargo (instantánea verificada de
la tienda), con el mapa real de ID de Odoo (catálogo público) y la foto disponible de cada una.
No inventa existencias, capas, unidades de caja, descuentos ni notas de cata: la capa sale solo del
nombre o de la presentación del anexo; las piezas, solo de la presentación del anexo.
Uso: python3 db/build-seed.py"""
import json, re

MAZOS = """CIG-001 | 4 × 52
CIG-002 | 4 × 52 Maduro
CIG-003 | 4 × 60 Nub
CIG-004 | 4 × 60 Nub Maduro
CIG-005 | 4½ × 60
CIG-006 | 5 × 60
CIG-007 | 5 × 50 Robusto Box Press
CIG-008 | 5 × 50 Robusto Connecticut
CIG-009 | 5 × 58 Connecticut
CIG-010 | 6 × 52 Toro Box Press
CIG-011 | 6 × 54
CIG-012 | 6 × 60 Maduro
CIG-013 | 6 × 52 Toro Box Press Maduro
CIG-014 | 6 × 54 Box Press
CIG-015 | 6 × 54 Connecticut
CIG-016 | 6 × 56
CIG-017 | 6 × 56 Box Press
CIG-018 | 6 × 60 Gordo
CIG-019 | 6 × 60 Box Press
CIG-020 | 6 × 60 Box Press Connecticut
CIG-021 | 6 × 60 Connecticut
CIG-022 | 6½ × 54 Aleta
CIG-023 | 6½ × 54 Connecticut
CIG-024 | 6½ × 56 Aleta Connecticut
CIG-025 | 6½ × 64 Gran Toro
CIG-026 | 6½ × 54 Sublime
CIG-027 | 6½ × 54 Box Press
CIG-028 | 6½ × 56 Doble Toro
CIG-029 | 6½ × 56 Aleta
CIG-030 | 6½ × 58
CIG-031 | 6½ × 58 Aleta
CIG-032 | 6½ × 58 Connecticut
CIG-034 | 7 × 50 Box Press
CIG-035 | 7 × 56 Aleta
CIG-036 | 7 × 60 Super Gordo
CIG-037 | 7 × 60 Connecticut
CIG-038 | 7 × 60 Maduro
CIG-039 | 7 × 48 Churchill
CIG-040 | 6½ × 42 Coronita
CIG-041 | 6 × 46 Coronita
CIG-042 | 6½ × 42 Coronita Connecticut
CIG-043 | 7½ × 50 Doble Corona Connecticut
CIG-044 | 7½ × 50 Doble Corona
CIG-045 | 7½ × 38 Lancero
CIG-046 | 7 × 54 Pirámide
CIG-047 | 5 × 50 Robusto
CIG-048 | 6½ × 56 Connecticut
CIG-049 | 7¼ × 58 Salomón
CIG-050 | 7¼ × 58 Salomón Box Press
CIG-051 | 7¼ × 58 Salomón Connecticut
CIG-052 | 7¼ × 58 Salomón Maduro
CIG-053 | 6 × 52 Toro
CIG-054 | 6 × 52 Toro Connecticut
CIG-055 | 6 × 52 Toro Aleta
CIG-056 | 6⅛ × 52 Torpedo
CIG-057 | 6⅛ × 52 Torpedo Box Press
CIG-058 | 6⅛ × 52 Torpedo Connecticut
CIG-059 | 6⅛ × 52 Torpedo Maduro"""

# SKU | nombre en tienda | presentación (ES y EN) | precio USD | medida | vitola | capa | marcas | colección | piezas
PREMIUM = [
  ('CIG-067','Dual Edition 10 Pack','Hernandez & Moreno · Dual Edition · 10 Toro 6 × 52','Hernandez & Moreno · Dual Edition · 10 Toro 6 × 52',50,'6 × 52','Toro',None,['hernandez','moreno'],'dual-edition',10),
  ('CIG-068','HF Box Hab','Hernandez Family Cigars · Sunrise Habano · caja Toro 6 × 52','Hernandez Family Cigars · Sunrise Habano · box, Toro 6 × 52',120,'6 × 52','Toro','Habano',['hernandez'],None,None),
  ('CIG-069','HF Box Mad','Hernandez Family Cigars · Sunrise · caja (HF Box Mad)','Hernandez Family Cigars · Sunrise · box (HF Box Mad)',120,None,None,None,['hernandez'],None,None),
  ('CIG0-070','HF Cigars 5 Pack','Hernandez Family Cigars · 5 Toro 6 × 52','Hernandez Family Cigars · 5 Toro 6 × 52',25,'6 × 52','Toro',None,['hernandez'],None,5),
  ('CIG-071','HF mazos 25','Hernandez Family Cigars · mazo de 25','Hernandez Family Cigars · bundle of 25',60,None,None,None,['hernandez'],None,25),
  ('CIG-072','Moreno Cigars 5 Pack','Moreno · 5 Toro 6 × 52','Moreno · 5 Toro 6 × 52',25,'6 × 52','Toro',None,['moreno'],None,5),
]

FRAC = {'½':0.5,'¼':0.25,'¾':0.75,'⅛':0.125,'⅜':0.375,'⅝':0.625,'⅞':0.875}
WRAPPERS = ['Connecticut','Maduro','Habano']
FORMATS = ['Box Press','Aleta']
VITOLAS = ['Super Gordo','Gran Toro','Doble Toro','Doble Corona','Toro','Robusto','Torpedo','Churchill','Lancero','Salomón','Gordo','Nub','Sublime','Coronita','Pirámide']

def largo(label):
    m=re.match(r'(\d+)([½¼¾⅛⅜⅝⅞]?)$', label)
    return int(m.group(1)) + FRAC.get(m.group(2), 0)

odoo = {r['sku']: r for r in json.load(open('data/odoo-snapshot/product-map.json'))}
fotos = json.load(open('data/odoo-snapshot/photo-source.json'))
# Mazos: la foto del diseño (sin marca). Puros premium: las fotos de la marca que mandó Miguel el 14/12/2026
# (las del diseño mostraban cajas con nombres de otras marcas), con su texto alternativo.
DESIGN_IMG = {'CIG-053':'/img/stitch/mazo.webp'}
MARCA_IMG = {
  'CIG-067': ('/img/products/CIG-067-dual-edition.webp',
              {'es':'Dual Edition Hernandez & Moreno: estuche de 10 Toro 6 × 52 junto a los empaques de 5 de cada marca',
               'en':'Hernandez & Moreno Dual Edition: case of 10 Toro 6 × 52 next to each brand’s 5-pack'}),
  'CIG-068': ('/img/products/CIG-068-sunrise-habano.webp',
              {'es':'Caja Hernandez Family Cigars Sunrise Habano, Toro 6 × 52, con un puro encima',
               'en':'Hernandez Family Cigars Sunrise Habano box, Toro 6 × 52, with a cigar on top'}),
  'CIG-069': ('/img/products/CIG-069-sunrise-caja-negra.webp',
              {'es':'Caja negra Hernandez Family Cigars Sunrise con un puro encima',
               'en':'Black Hernandez Family Cigars Sunrise box with a cigar on top'}),
  'CIG-072': ('/img/products/CIG-072-moreno-pack-5.webp',
              {'es':'Empaque Moreno de 5 puros Toro 6 × 52',
               'en':'Moreno pack of 5 Toro 6 × 52 cigars'}),
}
# El diseño dibuja estas dos con su tratamiento tipográfico (tarjetas destacadas del catálogo).
# CIG0-070 también, hasta que Miguel mande una foto sola del empaque HF de 5 (la de la Dual Edition lo tapa a medias).
DESIGN_TYPO = {'CIG-054':{'big':'6 × 52','small':'Toro · Connecticut'}, 'CIG-071':{'big':'HF · 25','small':'Hernandez Family · mazo de 25'},
               'CIG0-070':{'big':'HF · 5','small':'Hernandez Family · 5 Toro 6 × 52'}}
# Orden de destacados verificado en el diseño (escritorio: ocho tarjetas; móvil: cuatro).
FEATURED_DESKTOP = ['CIG-053','CIG-054','CIG-067','CIG-068','CIG-069','CIG0-070','CIG-071','CIG-072']
FEATURED_MOBILE = ['CIG-067','CIG-068','CIG-071','CIG-053']

def image_for(sku):
    if sku in DESIGN_TYPO: return None, 'tipografico'
    if sku in MARCA_IMG:
        assert fotos.get(sku)=='marca', sku
        return MARCA_IMG[sku][0], 'marca'
    if sku in DESIGN_IMG: return DESIGN_IMG[sku], 'diseno'
    if fotos.get(sku)=='tienda': return f'/img/products/{sku}.webp', 'tienda'
    return None, 'tipografico'

def alt_for(sku):
    return MARCA_IMG[sku][1] if sku in MARCA_IMG else None

out=[]
for line in MAZOS.splitlines():
    sku, name = [x.strip() for x in line.split('|')]
    m=re.match(r'(\S+) × (\d+)\s*(.*)$', name)
    L, ring, rest = m.group(1), int(m.group(2)), m.group(3)
    wrapper=next((w for w in WRAPPERS if w in rest), None)
    fmt=next((f for f in FORMATS if f in rest), None)
    vit=next((v for v in VITOLAS if re.search(r'(^|\s)'+re.escape(v)+r'(\s|$)', rest)), None)
    img, kind = image_for(sku)
    typo = DESIGN_TYPO.get(sku) or {'big': f'{L} × {ring}', 'small': ' · '.join([x for x in [vit, wrapper, fmt] if x]) or 'Mazo'}
    out.append({'sku':sku,'category':'mazos','name':name,'storeName':name,'presentation':{'es':'Mazo','en':'Bundle'},
      'measure':f'{L} × {ring}','lengthLabel':L,'lengthIn':largo(L),'ring':ring,'vitola':vit,'wrapper':wrapper,'format':fmt,
      'brands':[],'collection':None,'pieces':None,'priceCents':4000,
      'image':img,'imageSource':kind,'imageAlt':alt_for(sku),'typo':typo,
      'featuredDesktop': FEATURED_DESKTOP.index(sku) if sku in FEATURED_DESKTOP else None,
      'featuredMobile': FEATURED_MOBILE.index(sku) if sku in FEATURED_MOBILE else None})
for sku,store,pes,pen,price,measure,vit,wrapper,brands,col,pieces in PREMIUM:
    L=ring=None
    if measure:
        L, ring = measure.split(' × '); ring=int(ring)
    img, kind = image_for(sku)
    typo = DESIGN_TYPO.get(sku) or {'big': measure or store, 'small': ' · '.join([x for x in [vit, wrapper] if x]) or 'Puros premium'}
    out.append({'sku':sku,'category':'premium','name':store,'storeName':store,'presentation':{'es':pes,'en':pen},
      'measure':measure,'lengthLabel':L,'lengthIn':largo(L) if L else None,'ring':ring,'vitola':vit,'wrapper':wrapper,'format':None,
      'brands':brands,'collection':col,'pieces':pieces,'priceCents':price*100,
      'image':img,'imageSource':kind,'imageAlt':alt_for(sku),'typo':typo,
      'featuredDesktop': FEATURED_DESKTOP.index(sku) if sku in FEATURED_DESKTOP else None,
      'featuredMobile': FEATURED_MOBILE.index(sku) if sku in FEATURED_MOBILE else None})
# Etiqueta y subtítulo de la tarjeta (formato del diseño, con los datos corregidos del anexo).
BADGE={'CIG-067':'Puros premium','CIG-068':'Habano','CIG-069':'Puros premium','CIG0-070':'5 Pack','CIG-071':'Puros premium','CIG-072':'5 Pack'}
for x in out:
    if x['category']=='mazos':
        x['badge']=x['wrapper'] or 'Mazos'
        x['subtitle']={'es':' · '.join([v for v in [x['vitola'],x['wrapper'],x['format'],x['measure']] if v]), 'en':None}
    else:
        x['badge']=BADGE[x['sku']]
        x['subtitle']={'es':x['presentation']['es'],'en':x['presentation']['en']}
assert len(out)==64
assert sum(p['category']=='mazos' for p in out)==58
json.dump(out, open('db/seed-products.json','w'), indent=1, ensure_ascii=False)
from collections import Counter
print(len(out), Counter(p['imageSource'] for p in out), Counter(p['vitola'] for p in out).most_common(20))
print([ (p['sku'],p['typo']) for p in out if p['imageSource']=='tipografico'][:5])
