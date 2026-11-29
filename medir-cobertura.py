#!/usr/bin/env python3
"""Mide la cobertura de las reglas de `bizEmoji` sobre los negocios aprobados.

Uso:  python3 medir-cobertura.py [negocios-aprobados-2026-11-28.json]
Los datos se leen con pg.sh (ver README implícito en el PR):
  ~/workspace/citymap-tours-usd/pg.sh \
    'https://dpkjxhjkzdlkvyotoeai.supabase.co/rest/v1/businesses?select=name,category,subcategory,emoji&status=eq.approved&limit=1000'
Espejo en Python de BIZ_EMOJI_RULES de src/lib/utils.js. Si cambia una
regla en JS, hay que cambiarla aquí también y volver a medir.
"""
import json, re, sys, unicodedata
from collections import Counter

def norm(s):
    if not s:
        return ''
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode('ascii').lower()
    return re.sub(r"['\u2019]", "'", s)

RULES = [
 ('🍣', [r'sushi', r'kaiseki', r'omakase', r'izakaya', r'yakitori', r'sakura', r'japones']),
 ('🌮', [r'taqueri', r'tacos?\b', r'birria', r'antojito', r'cenaduria', r'tortas?\b', r'loncheria']),
 ('🍕', [r'pizz', r'pizzeria']),
 ('🦐', [r'mariscos?\b', r'camaron', r'pescado', r'ostion', r'ceviche', r'pescaderia', r'sinaloense']),
 ('🍝', [r'trattoria', r'italian', r'pasta\b', r'spaghetti', r'litali', r"(?:^|[\s'])osteria"]),
 ('🍔', [r'hamburguesa', r'burger', r'burguer', r'mcdonald', r'wendy', r"carl's", r'carls jr', r'shake shack', r'five guys', r'burger king']),
 ('🍗', [r'kfc', r'pollo', r'alitas', r'wing']),
 ('🍜', [r'ramen', r'noodle', r'corean', r'thai', r'vietnam', r'\bwok\b', r'dim sum', r'\bchina\b', r'chino']),
 ('☕', [r'caf[eé]', r'coffee', r'barista', r'espresso', r'latte', r'starbucks']),
 ('🥐', [r'panaderia', r'panificadora']),
 ('🍰', [r'pasteleria', r'reposteria', r'crep', r'postre', r'dulceria', r'churro']),
 ('🍦', [r'heladeria', r'helado', r'nieve', r'gelato', r'paleteria']),
 ('🍳', [r'desayuno', r'brunch', r'huevo', r'chilaquiles']),
 ('🥩', [r'steak', r'parrilla', r'asador', r'asada', r'brasa', r'churrasco', r'barbecue', r'\bbbq\b', r'bife', r'ganadera', r'argentin', r'cowboy', r'ribeye', r'\bribs\b', r'carnes?\b', r'karne', r'\bcorte\b', r'brisket', r'entrecote']),
 ('🥗', [r'vegan', r'vegetarian', r'ensalada', r'saludable', r'organico', r'healthy', r'\bbowl\b']),
 ('🍖', [r'costilla', r'barbacoa', r'carnitas', r'lechon', r'cochinita']),
 ('🍲', [r'pozole', r'menudo', r'caldo', r'sopa', r'fonda', r'cocina economica']),
 ('🥘', [r'paella', r'arroz']),
 ('🧀', [r'queso', r'quesadilla', r'fondue']),
 ('🍫', [r'chocolat']),
 ('🍩', [r'\bdonas?\b', r'donut']),
 ('🌯', [r'burrito', r'wrap', r'kebab', r'shawarma']),
 ('🍞', [r'sandwich']),
 ('🥤', [r'jugo', r'smoothie', r'licuado', r'refresqueria', r'raspa']),
 ('🍺', [r'cantina', r'cerveceria', r'mezcaleria', r'tequileria', r'cocteleria', r'michelada', r'chela', r'cerveza', r'mezcal', r'tequila', r'antro', r'coctel', r'\bbar\b', r'\bpub\b']),
 ('🍷', [r'\bvino\b', r'wine', r'vinos', r'vinedo']),
]
RULES = [(em, [re.compile(p) for p in pats]) for em, pats in RULES]
FOOD_CATS = {'restaurantes', 'cafeterias', 'cafe', 'antros y bares', 'snacks', 'foodies'}

def pick(r):
    h = norm((r.get('name') or '') + ' ' + (r.get('subcategory') or ''))
    for em, pats in RULES:
        for p in pats:
            if p.search(h):
                return em, p.pattern
    return None, None

rows = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'negocios-aprobados-2026-11-28.json'))
covered, generic, own = Counter(), Counter(), Counter()
conflicts = []
for r in rows:
    if (r.get('category') or '').lower() not in FOOD_CATS:
        continue
    if r.get('emoji'):
        own[r['emoji']] += 1
        em, pat = pick(r)
        if em and em != r['emoji']:
            conflicts.append((r['name'], r['emoji'], em, pat))
        continue
    em, _ = pick(r)
    if em:
        covered[em] += 1
    else:
        generic[r.get('category')] += 1

tot = sum(covered.values()) + sum(generic.values()) + sum(own.values())
print('negocios de comida:', tot)
print('emoji propio (se respeta):', sum(own.values()))
print('cubiertos por reglas:', dict(covered.most_common()), 'total', sum(covered.values()))
print('genérico de categoría:', dict(generic), 'total', sum(generic.values()))
print('con icono específico (propio+regla):', sum(own.values()) + sum(covered.values()), 'de', tot)
print('conflictos propio-vs-regla (gana el propio):', len(conflicts))
for c in conflicts:
    print('  ', c)
