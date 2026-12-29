import json,re,subprocess,time,urllib.parse
UA='commons-fetch/1.0'
def get(url,out=None):
    a=['curl','-sfL','-A',UA,url]+(['-o',out] if out else [])
    return subprocess.run(a,capture_output=True)
T=["Almáciga desde playa de Benijo.jpg","Benijo, Canarias, España - panoramio.jpg","Benijo - panoramio.jpg","Benijo Beach (140941595).jpeg","Benijo I.jpg","Benijo II.jpg","Benijo III.jpg","Benijo IV.jpg","Benijo hondartza.jpg","BenijosI.jpg","COSTA DE BENIJO - Flickr - enricrubioros1.jpg","Dragon Roque - panoramio.jpg","Playa Benijo Roque - panoramio.jpg","Playa De Benijo (205912187).jpeg","Playa de Benijo, Tenerife.jpg","Playa de Benijo.jpg"]
T+=["Playa de Benijo (Parque Rural de Anaga - Reserva de la Biosfera Macizo de Anaga) %02d.jpg"%n for n in range(1,18)]
q=urllib.parse.urlencode(dict(action='query',titles='|'.join('File:'+t for t in T),prop='imageinfo',iiprop='url|extmetadata',iiurlwidth=1280,format='json'))
d=json.loads(get('https://commons.wikimedia.org/w/api.php?'+q).stdout)
c=['# Reference photo credits','','Used only to study shapes and light. Not traced, not used as textures.','']
for p in sorted(d['query']['pages'].values(),key=lambda p:p['title']):
    i=p['imageinfo'][0];m=i['extmetadata']
    g=lambda k:re.sub('<[^>]+>','',m.get(k,{}).get('value','')).strip().replace('\n',' ')
    t=p['title'][5:]; f=re.sub(r'[^A-Za-z0-9]+','_',t.rsplit('.',1)[0])[-60:].strip('_')+'.jpg'
    r=get(i.get('thumburl') or i['url'],'photos/'+f)
    print(r.returncode,f)
    if r.returncode==0: c.append(f"- `{f}`: [{t}]({i['descriptionurl']}), {g('Artist') or 'unknown'}, {g('LicenseShortName')}")
    time.sleep(.6)
open('CREDITS.md','w').write('\n'.join(c)+'\n\nMap outlines: © OpenStreetMap contributors, ODbL.\n')
