#!/usr/bin/env python3
"""Gera a versão estática em inglês (en/*.html) a partir das páginas em português.

O texto em português continua sendo a fonte: cada elemento marcado com
data-i18n / data-i18n-attr é trocado pela tradução de assets/i18n/<página>.js.
Rode de novo sempre que mudar texto ou dicionário:

    python3 tools/build-en.py

Opcional: informe o domínio para gerar hreflang/canonical/og absolutos
(necessário para o Google e para os scrapers de preview):

    SITE_URL=https://seudominio.com.br python3 tools/build-en.py
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ['index', 'mcp-cupom', 'mcp-clinica', 'erp-demo']
VOID = {'meta', 'link', 'img', 'br', 'input', 'hr', 'source', 'area', 'base', 'col', 'embed', 'track', 'wbr'}
SITE = os.environ.get('SITE_URL', '').rstrip('/')

TOKEN = re.compile(r'<!--.*?-->|<script\b.*?</script>|<style\b.*?</style>|<(/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>', re.S)


def load_dict(page):
    t = open(f'{ROOT}/assets/i18n/{page}.js', encoding='utf-8').read()
    return json.loads(t[t.index('I18N.add(') + 9:t.rindex(');')])['en']


def esc_attr(v):
    return v.replace('&', '&amp;').replace('"', '&quot;')


def bake(html, en, page):
    ops, stack = [], []  # ops: (start, end, texto)
    for m in TOKEN.finditer(html):
        close, name, attrs = m.group(1), m.group(2), m.group(3)
        if name is None:
            continue
        name = name.lower()
        if close:
            for i in range(len(stack) - 1, -1, -1):
                if stack[i][0] == name:
                    _, key, inner_start = stack[i]
                    del stack[i:]
                    if key is not None and key in en:
                        ops.append((inner_start, m.start(), en[key]))
                    break
            continue
        tag = m.group(0)
        am = re.search(r'\bdata-i18n-attr="([^"]*)"', tag)
        if am:
            new = tag
            for pair in am.group(1).split(';'):
                a, _, k = pair.partition(':')
                a, k = a.strip(), k.strip()
                if k in en:
                    new = re.sub(r'(\b' + re.escape(a) + r'=")[^"]*(")', lambda x: x.group(1) + esc_attr(en[k]) + x.group(2), new, count=1)
            if new != tag:
                ops.append((m.start(), m.end(), new))
        if name in VOID or tag.endswith('/>'):
            continue
        km = re.search(r'\bdata-i18n="([^"]*)"', attrs)
        stack.append((name, km.group(1) if km else None, m.end()))
    # aplica de trás para frente; ignora operações aninhadas em outra já aplicada
    ops.sort()
    kept, last_end = [], -1
    for s, e, t in ops:
        if s >= last_end:
            kept.append((s, e, t)); last_end = e
    for s, e, t in reversed(kept):
        html = html[:s] + t + html[e:]
    return html


def seo_block(page, lang):
    if not SITE:
        return ''
    pt_url = f'{SITE}/' if page == 'index' else f'{SITE}/{page}.html'
    en_url = f'{SITE}/en/' if page == 'index' else f'{SITE}/en/{page}.html'
    own = en_url if lang == 'en' else pt_url
    out = [f'<link rel="canonical" href="{own}">',
           f'<link rel="alternate" hreflang="pt-BR" href="{pt_url}">',
           f'<link rel="alternate" hreflang="en" href="{en_url}">',
           f'<link rel="alternate" hreflang="x-default" href="{pt_url}">']
    if page == 'index':
        out += [f'<meta property="og:url" content="{own}">',
                f'<meta property="og:locale" content="{"en_US" if lang == "en" else "pt_BR"}">']
    return '    <!-- seo:start -->\n' + ''.join(f'    {l}\n' for l in out) + '    <!-- seo:end -->\n'


def put_seo(html, block, page):
    html = re.sub(r'    <!-- seo:start -->.*?<!-- seo:end -->\n', '', html, flags=re.S)
    if block:
        html = html.replace('</head>', block + '</head>', 1)
    if SITE and page == 'index':
        html = re.sub(r'(<meta (?:property="og:image"|name="twitter:image") content=")(?:\.\./)?assets/', r'\g<1>' + SITE + '/assets/', html)
    return html


def main():
    os.makedirs(f'{ROOT}/en', exist_ok=True)
    for page in PAGES:
        src_path = f'{ROOT}/{page}.html'
        pt = open(src_path, encoding='utf-8').read()
        en_dict = load_dict(page)

        # português (raiz): aponta para a versão en e, se houver domínio, hreflang
        pt = re.sub(r'<html lang="pt-BR"[^>]*>', f'<html lang="pt-BR" data-alt-en="en/{page}.html">', pt, count=1)
        pt = put_seo(pt, seo_block(page, 'pt'), page)
        open(src_path, 'w', encoding='utf-8').write(pt)

        html = bake(pt, en_dict, page)
        html = re.sub(r'<html [^>]*>', f'<html lang="en" data-static-lang="en" data-alt-pt="../{page}.html">', html, count=1)
        html = re.sub(r'\b(src|href|data-modal-img)="assets/', r'\1="../assets/', html)
        if page == 'index':
            t, d = en_dict['meta.title'], en_dict['meta.desc']
            html = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + esc_attr(t), html)
            html = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + esc_attr(d), html)
            html = re.sub(r'(<meta property="og:image" content=")assets/', r'\1../assets/', html)
            html = re.sub(r'(<meta name="twitter:image" content=")assets/', r'\1../assets/', html)
        html = put_seo(html, seo_block(page, 'en'), page)
        left = re.findall(r'(?:src|href)="(?!https?:|#|\.\./|\./|mailto:|data:)[^"]*"', html)
        if left:
            print(f'  aviso {page}: caminhos relativos não reescritos: {set(left)}', file=sys.stderr)
        open(f'{ROOT}/en/{page}.html', 'w', encoding='utf-8').write(html)
        print(f'en/{page}.html')


if __name__ == '__main__':
    main()
