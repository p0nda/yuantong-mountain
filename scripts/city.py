"""Compile the park surroundings from a local OSM XML map extract.
Source © OpenStreetMap contributors, ODbL 1.0. See research/README.md.
Usage: python scripts/city.py survey/kunming.osm  (requires Shapely 2).
"""
import json
import math
import sys
from xml.etree import ElementTree
from pathlib import Path
from shapely.geometry import Polygon

origin = (102.7084869, 25.0566489)
east = 111320 * math.cos(math.radians(origin[1]))
osm = ElementTree.parse(sys.argv[1])
nodes = {n.get('id'): ((float(n.get('lon'))-origin[0])*east,
                        (origin[1]-float(n.get('lat')))*110775)
         for n in osm.findall('node')}

def polygon(way):
    ring = [nodes[n.get('ref')] for n in way.findall('nd')]
    if len(ring) >= 4 and ring[0] == ring[-1]:
        return Polygon(ring)

park = polygon(osm.find("way[@id='35842505']"))
rows = []
for way in osm.findall('way'):
    tags = {t.get('k'): t.get('v') for t in way.findall('tag')}
    if tags.get('building') in (None, 'roof', 'no'):
        continue
    shape = polygon(way)
    if not shape or not shape.is_valid or shape.area < 110 or park.intersects(shape):
        continue
    if shape.distance(park) > 340:
        continue
    # Preserve unknown values. Only the renderer uses a fallback storey count.
    def number(k):
        try:
            return float(tags[k].strip(' m'))
        except (KeyError, ValueError):
            return None
    pts = [[round(x,1),round(z,1)] for x,z in list(shape.simplify(.35).exterior.coords)[:-1]]
    rows.append([int(way.get('id')),number('height'),number('building:levels'),pts])
rows.sort()
file = Path(__file__).resolve().parents[1] / 'city-data.js'
with file.open('w') as out:
    out.write('// © OpenStreetMap contributors, ODbL 1.0. Run scripts/city.py to generate.\n')
    out.write('// [way, height in metres, levels, outline] in the same coordinates as park-data.js.\nexport const blocks = [\n')
    for rec in rows:
        out.write('  '+json.dumps(rec,separators=(',',':'))+',\n')
    out.write(']\n')
print(len(rows),sum(bool(h or l) for _,h,l,_ in rows))
