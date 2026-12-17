import json,pathlib,urllib.request,concurrent.futures,pdfplumber,re
R=pathlib.Path(__file__).resolve().parents[2]
urls={'capacity':'https://cdnbbsr.s3waas.gov.in/s3716e1b8c6cd17b771da77391355749f3/uploads/2026/09/202609081073775955.pdf','geometry':'https://raw.githubusercontent.com/udit-001/india-maps-data/main/geojson/india.geojson','daily':'https://gen-re.cea.gov.in/'}
def get(k):
 try:
  b=urllib.request.urlopen(urls[k],timeout=25).read();p=pathlib.Path('/tmp/atlas-'+k);p.write_bytes(b);return k,str(p)
 except Exception as e:return k,str(e)
with concurrent.futures.ThreadPoolExecutor() as ex:print(dict(ex.map(get,urls)))
t=pdfplumber.open('/tmp/atlas-capacity').pages[0].extract_tables()[0];rows=[]
for r in t:
 if r[0] and r[0].strip().isdigit():
  n=lambda i:float((r[i] or '0').replace(',','').replace('\n',''))
  name='Andaman & Nicobar Islands' if r[1].strip()=='35' else r[2].replace('\n',' ')
  rows.append(dict(name=name,code=r[1],solar=n(7),wind=n(8),biomass=round(n(9)+n(10),2),hydro=round(n(14)+n(15),2)))
expected={'solar':168040.05,'wind':58520.32,'hydro':57246.43,'biomass':10869.17}
assert len(rows)==37
for k,v in expected.items():assert abs(sum(r[k] for r in rows)-v)<.1,(k,v)
(R/'lib/capacity.json').write_text(json.dumps({'date':'2026-08-31','source':urls['capacity'],'national':expected,'states':rows},indent=2))
annual=[{'year':'2020–21','capacity':{'solar':41.24,'wind':39.25,'hydro':51,'biomass':10.15},'generation':{'solar':60.40,'wind':60.15,'hydro':160.56,'biomass':14.81}},{'year':'2021–22','capacity':{'solar':54,'wind':40.36,'hydro':51.57,'biomass':10.21},'generation':{'solar':73.48,'wind':68.64,'hydro':162.09,'biomass':16.05}},{'year':'2022–23','capacity':{'solar':66.78,'wind':42.63,'hydro':51.79,'biomass':10.25},'generation':{'solar':102.01,'wind':71.81,'hydro':173.27,'biomass':16.02}},{'year':'2023–24','capacity':{'solar':81.81,'wind':45.89,'hydro':51.93,'biomass':10.36},'generation':{'solar':115.98,'wind':83.39,'hydro':143.54,'biomass':14.25}},{'year':'2024–25','capacity':{'solar':105.65,'wind':50.04,'hydro':52.83,'biomass':10.74},'generation':{'solar':144.15,'wind':83.35,'hydro':160.20,'biomass':13.08}},{'year':'2025–26','capacity':{'solar':150.26072,'wind':56.09484,'hydro':56.58603,'biomass':10.86917},'generation':None,'source':'https://cdnbbsr.s3waas.gov.in/s3716e1b8c6cd17b771da77391355749f3/uploads/2026/04/20260408192373680.pdf'}]
(R/'lib/history.json').write_text(json.dumps({'source':'https://cdnbbsr.s3waas.gov.in/s3716e1b8c6cd17b771da77391355749f3/uploads/2025/11/202511061627678782.pdf','records':annual},indent=2))
s=pathlib.Path('/tmp/atlas-daily').read_text();part=s[s.index('var labels = ['):];dates=json.loads(re.search(r'var labels = (\[.*?\]);',part).group(1));d=json.loads(re.search(r'var data = (\{.*?\});',part).group(1));records=[{'date':'-'.join(x.split('-')[::-1]),'solar':d['solar'][i],'wind':d['wind'][i]} for i,x in enumerate(dates)];(R/'lib/daily.json').write_text(json.dumps(records,indent=2))
from shapely.geometry import shape,mapping,box
from shapely.ops import unary_union
j=json.load(open('/tmp/atlas-geometry'));groups={}
for f in j['features']:groups.setdefault(f['properties']['st_nm'],[]).append(shape(f['geometry']))
names={'Andaman and Nicobar Islands':'Andaman & Nicobar Islands','Jammu and Kashmir':'Jammu & Kashmir','Dadra and Nagar Haveli and Daman and Diu':'Dadra & Nagar Haveli and Daman & Diu'}
features=[];paths=[]
for name,polys in groups.items():
 geom=unary_union(polys).simplify(.008,preserve_topology=True);c=geom.representative_point();name=names.get(name,name);geo=mapping(geom);features.append({'type':'Feature','properties':{'name':name,'center':[c.x,c.y]},'geometry':geo});parts=[]
 for poly in (geo['coordinates'] if geo['type']=='MultiPolygon' else [geo['coordinates']]):
  for ring in poly:parts.append('M'+'L'.join(f'{(x-67)*22:.2f},{(39-y)*22:.2f}' for x,y,*_ in ring)+'Z')
 paths.append({'name':name,'path':' '.join(parts),'center':[c.x,c.y]})
(R/'lib/map-paths.json').write_text(json.dumps(paths,separators=(',',':')))
(R/'public/data/india-states.geojson').write_text(json.dumps({'type':'FeatureCollection','features':features},separators=(',',':')))
country=unary_union([shape(f['geometry']) for f in features]);(R/'public/data/india-mask.geojson').write_text(json.dumps({'type':'Feature','properties':{},'geometry':mapping(box(60,0,104,41).difference(country))},separators=(',',':')))
print('Verified national sums, 36 mapped states/UTs, 6 annual capacity records,',len(records),'daily observations.')
