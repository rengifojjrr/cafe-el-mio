"""Convierte el <body> de cada code.html del export de Stitch en un componente TSX fiel.

- Conserva etiquetas, clases, estilos, alt, aria y el orden exacto.
- Los espacios entre elementos se mantienen como {" "} (JSX los borraría y cambiaría la composición).
- Cada texto visible pasa por t("…") (las claves son el texto en español); los íconos de Material
  Symbols y los textos marcados con translate="no" quedan tal cual.
- Quita scripts, estilos, comentarios, atributos de extensiones (bis_*) y manejadores en línea.
- Las clases de <body> van en el <div> raíz del componente.
Uso: python3 scripts/convert-export.py <export_dir> <salida_dir>
"""
import json, os, re, sys
from html.parser import HTMLParser

VOID = {'area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr'}
ATTR = {'class':'className','for':'htmlFor','tabindex':'tabIndex','readonly':'readOnly','maxlength':'maxLength','minlength':'minLength',
        'autocomplete':'autoComplete','colspan':'colSpan','rowspan':'rowSpan','enctype':'encType','novalidate':'noValidate','autofocus':'autoFocus',
        'inputmode':'inputMode','crossorigin':'crossOrigin','srcset':'srcSet','referrerpolicy':'referrerPolicy','allowfullscreen':'allowFullScreen',
        'frameborder':'frameBorder','viewbox':'viewBox','preserveaspectratio':'preserveAspectRatio','stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap',
        'stroke-linejoin':'strokeLinejoin','fill-rule':'fillRule','clip-rule':'clipRule','datetime':'dateTime','spellcheck':'spellCheck','enterkeyhint':'enterKeyHint',
        'accesskey':'accessKey','contenteditable':'contentEditable','formnovalidate':'formNoValidate','http-equiv':'httpEquiv','xmlns:xlink':'xmlnsXlink','xlink:href':'xlinkHref',
        'loading':'loading','decoding':'decoding'}
BOOL = {'disabled','required','hidden','multiple','readonly','checked','selected','autofocus','novalidate','open','allowfullscreen','formnovalidate','defer','async','controls','loop','muted','playsinline'}
DROP_PREFIX = ('bis_', 'on', 'data-tp')
TEXT_ATTRS = {'placeholder','alt','aria-label','title','aria-placeholder','aria-description','aria-roledescription','aria-valuetext'}

def js(s): return json.dumps(s, ensure_ascii=False)

def style_obj(css):
    parts=[]
    for decl in css.split(';'):
        if ':' not in decl: continue
        k,v=decl.split(':',1); k=k.strip(); v=v.strip()
        if not k: continue
        if k.startswith('--'): key=js(k)
        else:
            key=re.sub(r'-([a-z])', lambda m: m.group(1).upper(), k)
            if k.startswith('-ms-'): key='ms'+key[2:]
        parts.append(f'{key}: {js(v)}')
    return '{{' + ', '.join(parts) + '}}'

class Conv(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out=[]; self.stack=[]; self.inbody=False; self.body_attrs={}; self.skip=0; self.ind=2
        self.icon_depth=0; self.notr_depth=0; self.select_stack=[]
    def w(self, s): self.out.append(s)
    def attrs_jsx(self, tag, attrs):
        a=[]; cls=''
        d=dict(attrs)
        for k,v in attrs:
            if any(k.startswith(p) for p in DROP_PREFIX) and k not in ('open',): continue
            if k=='class': cls=v or ''
            if k=='style':
                if v and v.strip(): a.append(f'style={style_obj(v)}')
                continue
            if k=='value' and tag in ('input','textarea'):
                if (d.get('type') or '') in ('checkbox','radio','submit','button','hidden'):
                    a.append(f'value={js(v or "")}')
                else:
                    a.append(f'defaultValue={js(v or "")}')
                continue
            if k=='checked': a.append('defaultChecked'); continue
            if k=='selected':
                continue
            name=ATTR.get(k,k)
            if k in BOOL and (v is None or v=='' or v==k):
                a.append(name); continue
            if v is None: a.append(name); continue
            if name in ('rows','cols','size','colSpan','rowSpan','maxLength','minLength','tabIndex','span') and re.fullmatch(r'-?\d+', v.strip()):
                a.append(f'{name}={{{int(v)}}}'); continue
            if k in TEXT_ATTRS and v.strip() and not (self.icon_depth or self.notr_depth):
                a.append(f'{name}={{t({js(v)})}}'); continue
            a.append(f'{name}={js(v)}')
        return a, cls
    def handle_starttag(self, tag, attrs):
        if tag=='body':
            self.inbody=True; self.body_attrs=dict(attrs); return
        if not self.inbody: return
        if tag in ('script','style','noscript','template'): self.skip+=1; return
        if self.skip: return
        a, cls = self.attrs_jsx(tag, attrs)
        d=dict(attrs)
        if tag=='select':
            pass
        is_icon='material-symbols' in cls
        if is_icon: self.icon_depth+=1
        if d.get('translate')=='no': self.notr_depth+=1
        self.w(f'<{tag}' + (' ' + ' '.join(a) if a else '') + (' />' if tag in VOID else '>'))
        if tag not in VOID: self.stack.append((tag,is_icon,d.get('translate')=='no'))
    def handle_startendtag(self, tag, attrs):
        if not self.inbody or self.skip: return
        a,_=self.attrs_jsx(tag, attrs)
        self.w(f'<{tag}' + (' ' + ' '.join(a) if a else '') + ' />')
    def handle_endtag(self, tag):
        if tag in ('script','style','noscript','template'):
            if self.skip: self.skip-=1
            return
        if tag=='body': self.inbody=False; return
        if not self.inbody or self.skip or tag in VOID: return
        while self.stack:
            t,ic,nt=self.stack.pop()
            if ic: self.icon_depth-=1
            if nt: self.notr_depth-=1
            self.w(f'</{t}>')
            if t==tag: break
    def handle_data(self, data):
        if not self.inbody or self.skip: return
        if not data: return
        if not data.strip():
            self.w('{" "}'); return
        lead=data[:len(data)-len(data.lstrip())]; trail=data[len(data.rstrip()):]
        txt=' '.join(data.split())
        if lead: self.w('{" "}')
        if self.icon_depth or self.notr_depth or not re.search(r'[A-Za-zÀ-ÿ]', txt):
            self.w('{' + js(txt) + '}')
        else:
            self.w('{t(' + js(txt) + ')}')
        if trail: self.w('{" "}')
    def handle_comment(self, data): pass

def convert(path):
    c=Conv(); c.feed(open(path, encoding='utf-8').read())
    body='\n'.join(c.out)
    return c.body_attrs.get('class',''), body

def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    names={'01':'gate','02':'home','03':'catalog','04':'product','05':'brands','06':'wholesale','07':'company','08':'cart'}
    report=[]
    for d in sorted(os.listdir(src)):
        m=re.match(r'(\d\d)\.', d)
        if not m or not os.path.exists(os.path.join(src,d,'code.html')): continue
        kind='mobile' if 'm_vil' in d else 'desktop'
        key=names[m.group(1)]
        body_cls, jsx = convert(os.path.join(src,d,'code.html'))
        comp=f'Raw{key.capitalize()}{kind.capitalize()}'
        out=f'''// Generado por scripts/convert-export.py desde design-reference/export/{d}/code.html (no editar a mano:
// el componente con datos y comportamiento vive en src/views/{key}/{kind.capitalize()}.tsx).
/* eslint-disable */
import type {{ T }} from '@/lib/i18n';

export const bodyClass = {js(body_cls)};

export default function {comp}({{ t }}: {{ t: T }}) {{
  return (
<div className={{bodyClass}}>
{jsx}
</div>
  );
}}
'''
        open(os.path.join(dst, f'{key}-{kind}.tsx'),'w',encoding='utf-8').write(out)
        report.append((key, kind, len(out)))
    for r in report: print(*r)

main()
