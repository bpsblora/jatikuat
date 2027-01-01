"""Import Dukcapil KCDA and count unique RT/RW from Wilkerstat by village."""
import sys, zipfile, xml.etree.ElementTree as E, json, re, collections
z = zipfile.ZipFile(sys.argv[1])

def xml(s):
    return E.fromstring(z.read('xl/' + s + '.xml'))
ss = [''.join(s.itertext()) for s in xml('sharedStrings')]

def rows(i):
    for r in xml('worksheets/sheet' + str(i)).findall('.//{*}row'):
        d = {}
        for c in r:
            v = c.findtext('{*}v')
            if v:
                d[re.sub('\\d', '', c.get('r'))] = ss[int(v)] if c.get('t') == 's' else v
        if d:
            yield d
assert [s.get('name') for s in xml('workbook').findall('.//{*}sheet')][:2] == ['JML PDKK', 'USIA']

def features(name):
    with open('js/peta/' + name + '.geojson', encoding='utf-8-sig') as stream:
        return [f['properties'] for f in json.load(stream)['features']]
rt = collections.defaultdict(set)
rw = collections.defaultdict(set)
for p in features('3316 EDIT REKON final (2)'):
    m = re.match('^(?:RT\\s+(\\d+[A-Z]?)\\s+)?RW\\s+(\\d+)\\b', p['nmsls'])
    if m:
        rw[p['iddesa']].add(m[2])
        if m[1]:
            rt[p['iddesa']].add(m.groups())

def norm(s):
    return re.sub('[^A-Z]', '', s.upper())
codes = {(norm(p['nmkec']), norm(p['nmdesa'])): p['iddesa'] for p in features('FINAL_DESA_202513316')}

def keyed(data):
    result = {}
    for r in data:
        if r.get('B'):
            k = norm(r['B'])
        if 'C' not in r:
            continue
        d = norm(r['C'])
        if d in ('JUMLAH', 'JMLJIKEN'):
            continue
        if (k, d) == ('RANDUBLATUNG', 'SUMBEREJO'):
            d = 'SUMBERJO'
        code = codes['KOTABLORA' if k == 'BLORA' else k, 'CABEYAN' if (k, d) == ('CEPU', 'CABEAN') else d]
        assert code not in result
        result[code] = r
    assert len(result) == len(codes) == 295
    return result
a = keyed(list(rows(1))[2:])
b = keyed(list(rows(2))[3:])
cols = [chr(65 + i) if i < 26 else 'A' + chr(65 + i - 26) for i in range(3, 51)]
out = {}
for code, r in sorted(a.items()):
    male, female, total, family = [int(float(r[c])) for c in 'DEFG']
    assert male + female == total
    ages = [int(float(b[code][c])) for c in cols]
    assert all((ages[i] + ages[i + 1] == ages[i + 2] for i in range(0, 48, 3))), code
    assert sum(ages[::3]) == male and sum(ages[1::3]) == female, code
    assert rt[code] and rw[code]
    out[code] = dict(male=male, female=female, total=total, family=family, area=float(r['H']), density=float(r['I']), ratio=float(r['J']), rt=len(rt[code]), rw=len(rw[code]), ages=[ages[i:i + 2] for i in range(0, 48, 3)])
print(len(out), sum((r['total'] for r in out.values())), sum(map(len, rt.values())), sum(map(len, rw.values())))
with open('js/villages-2025.js', 'w', encoding='utf8') as output:
    output.write('const villageData = ' + json.dumps(out, separators=(',', ':')) + ';\n')
