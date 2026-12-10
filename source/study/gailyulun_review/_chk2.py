import re, json
s=open('drill.js',encoding='utf-8').read()
m=re.search(r'window\.DRILL=(\{.*\});?\s*$', s, re.S)
d=json.loads(m.group(1))
tot=sum(len(v) for v in d.values())
empty=[(k,q['no']) for k,v in d.items() for q in v if not q.get('a')]
imgs=len(re.findall(r'math/[0-9a-f]{10}\.png', s))
print('kps',len(d),'qs',tot,'imgs',imgs,'empty',empty)
# 重复标记
for pat in ['1, 1,','其他其他','，，','。。','..']:
    print(pat, s.count(pat))
