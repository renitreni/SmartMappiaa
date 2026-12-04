"""Conservative, source-addressed catalog preview. No database writes.

Run catalog_inventory.py first. Uncertain prices/images remain review entries.
"""
import argparse, collections, hashlib, json, pathlib, re, unicodedata

MERCHANTS = [
    ('chowking','Chowking','food','CHOWKING'),
    ('chuchay',"Chuchay Isabela Special Products",'shop','CHUCHAY'),
    ('happy-ending','Happy Ending Street Food','food','HAPPY ENDING'),
    ('jollibee','Jollibee','food','JOLLIBEE'),
    ('ka-inasal','Ka Inasal','food','KA INASAL'),
    ('kuys',"KUY’s Restaurant",'food','KUY'),
    ('shamsieh','Shamsieh Shoai Salami Meatshop','shop','SHAMSIEH'),
    ('taster',"Taster’s House",'food','TASTER'),
    ('tianlala','Tianlala','food','TIA'),
    ('zeyts',"Zeyt’s Parfum Bar",'shop','ZEYT'),
    ('black-pinoy','Black Pinoy','food','BLACK PINOY'),
    ('zarwa','Zarwa Perfume','shop','ZARWA'),
    ('aling-marias',"Aling Maria’s Specialties",'food','ALING MARIA'),
    ('sarap-inasal','Sarap Inasal','food','SARAP INASAL'),
    ('pinas-supermarket','Pinas Supermarket','shop','PINAS SUPERMARKET'),
    ('zumba-riyadh','Zumba Riyadh Apparel','shop','6F46CBCA'),
    ('cc-riyadh','CC Riyadh Shop','shop','RIYADH SHOP'),
    # User confirmed shop classification on 2026-12-04.
    ('alwafa','ALWAFA','shop','AL WAFA'),
]

# Branch names from the company's public Stores & Projects page. The source
# archive does not identify the pickup pin or inventory for any branch.
ALWAFA_BRANCHES = [
    ('riyadh-shola','Shola Market, Riyadh'),
    ('riyadh-malaz','Malaz, Riyadh'),
    ('riyadh-tuwaiq','Tuwaiq, Riyadh'),
    ('riyadh-exit-16','Exit 16, Riyadh'),
    ('riyadh-khurais-mall','Khurais Mall, Riyadh'),
    ('riyadh-al-shifa','Al-Shifa, Riyadh'),
    ('kharj','Kharj, Saudi Arabia'),
    ('riyadh-qasr-mall','Qasr Mall, Riyadh'),
    ('dammam-seiko','SEIKO, Dammam'),
    ('dammam-faisalya','Faisalya, Dammam'),
    ('al-hassa','Al Hassa, Saudi Arabia'),
    ('jeddah-industrial-city-1','Industrial City 1, Jeddah'),
    ('makkah','Makkah, Saudi Arabia'),
    ('taif','Taif, Saudi Arabia'),
    ('jeddah-al-baghdadiyah','Al Baghdadiyah, Jeddah'),
]

# Checked against the updated document's A/B sections and the source photos:
# pieces, rice, spaghetti, original/spicy/mixed chicken, and combo gravy agree.
JOLLIBEE_IMAGES = {
    'A1':'2pcs Chickenjoy Meal','A2':'2pcs Chickenjoy Spicy Meal','A3':'2pcs Chickenjoy Mix Meal',
    'A4':'1pc Chickenjoy with Jolly Spaghetti Meal','A5':'1pc Spicy Chickenjoy with Spaghetti Meal',
    'A6':'2pcs Chickenjoy with Spaghetti Meal','A7':'2pcs Spicy Chickenjoy Spaghetti Meal','A8':'2pcs Chickenjoy Mix Spaghetti Meal',
    'B1':'2pcs Chickenjoy Combo Meal','B2':'2pcs Chickenjoy Combo Spicy Meal','B3':'2pcs Chickenjjoy Combo Mix Meal',
    'B4':'3pcs Chickenjoy Combo Meal','B5':'3pcs Chickenjoy Combo Spicy Meal','B6':'3pcs Chickenjoy Combo Mix Meal',
}

def normalized(text):
    text = unicodedata.normalize('NFKD', text).lower()
    text = re.sub(r'\([^)]*kcal[^)]*\)', '', text)
    text = re.sub(r'\bpcs?\b', 'pc', text)
    return re.sub('[^a-z0-9]', '', text)

def source_merchant(source):
    upper = source.upper()
    for slug,_,_,token in MERCHANTS:
        if token in upper:
            return slug
    if '8ABBC923' in upper:
        return 'chowking'
    return None

def lines(document):
    raw = document.get('paragraphs') or '\n'.join(document.get('pages',[])).splitlines()
    result=[]
    for line in raw:
        line = re.sub(r'\s+', ' ', line).strip().lstrip('●•-⭐\\ ').strip()
        if not line:
            continue
        if re.match(r'^\(\s*\d',line) and result:
            result[-1] += ' '+line
        else:
            result.append(line)
    return result

def parse_document(doc):
    merchant=source_merchant(doc['source'])
    if not merchant or 'PRICE LIST' not in doc['source'].upper():
        return []
    category='Menu'; inherited=None; output=[]
    for index,line in enumerate(lines(doc)):
        if 'MENU PRICE LIST' in line.upper() or line in ['KA INASAL','KUY’S PRICE LIST:']:
            continue
        if 'original' in line.lower():
            category=line.split('=')[0].strip()
            inherited=float(re.search(r'(\d+(?:\.\d+)?)\s*SAR',line).group(1))
            continue
        if line.startswith('ADD') or line.startswith('(ADD'):
            if merchant=='tianlala':
                category='Extra toppings'; inherited=3
            continue
        if merchant=='tianlala' and category=='Extra toppings':
            line += ' = 3 SAR (6)'
        match = re.search(r'\s(?:=|-)\s*(\d+(?:\.\d+)?)',line)
        if not match and inherited and re.search(r'\(\s*\d+\s*\)',line):
            # These categories explicitly define the net price in their heading.
            found=re.search(r'\(\s*(\d+)\s*\)(?:\s*with rice)?$',line,re.I)
            if found:
                line=line[:found.start()].strip()+f' = {inherited} SAR ({found.group(1)})'
                match=re.search(r'\s=\s*(\d+(?:\.\d+)?)',line)
        if not match:
            if re.search(r'kcal|Serving:|Inclusions:|Estimated|Price:',line,re.I) or re.match(r'^\d+ ',line):
                continue
            if line.isupper() and 'SAR' not in line:
                category=line.rstrip(':'); inherited=None
            continue
        name=line[:match.start()].strip()
        tail=line[match.end():]
        base=float(match.group(1))
        parens=re.findall(r'\(\s*(\d+(?:\.\d+)?)\s*\)',tail)
        problems=[]
        if 'SAR' not in tail.upper(): problems.append('Currency/unit missing or inconsistent')
        if re.match(r'\s*[/–-]\s*\d',tail): problems.append('Unresolved price range or variant')
        if '(' in tail and not parens: problems.append('Incomplete selling price')
        selling=float(parens[0]) if parens else base
        net=base if parens else None
        if net and selling<net: problems.append('Selling price is lower than net price')
        variants=[]
        for amount,size in re.findall(r'\(\s*(\d+(?:\.\d+)?)\s*\)\s*([ML])\b',tail):
            variants.append({'label':size,'price':float(amount),'net_price':base})
        if len(parens)>1 and not variants: problems.append('Multiple selling prices without verified variants')
        item_code=re.match(r'^([BCDE]\d+)\s+',name) if merchant=='tianlala' else None
        if item_code: name=name[item_code.end():]
        name=re.sub(r'\s*\([^)]*kcal[^)]*\)','',name,flags=re.I)
        name=re.sub(r'^TOP \d+\s*-\s*','',name,flags=re.I)
        output.append(dict(merchant=merchant,name=name,category=category,price=selling,net_price=net,
            variants=variants,code=item_code.group(1) if item_code else None,currency='SAR',
            source=doc['source'],source_line=index+1,source_text=line,review=problems,
            image=None,provenance=[{'source':doc['source'],'text':line}],
            updated='UPDATE' in doc['source'].upper()))
    return output

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('inventory_directory')
    args=parser.parse_args()
    folder=pathlib.Path(args.inventory_directory)
    inventory=json.loads((folder/'inventory.json').read_text(encoding='utf-8-sig'))
    documents=json.loads((folder/'documents.json').read_text(encoding='utf-8-sig'))
    products={}; duplicate_rows=[]; comparisons=[]
    for doc in sorted(documents,key=lambda d:'UPDATE' in d['source'].upper()):
        for item in parse_document(doc):
            # Category matters for serving-specific products such as Taster noodles.
            key=item['merchant']+':'+normalized(item['name'])
            if item['merchant']=='jollibee' and re.search('bucket',item['name'],re.I):
                count=re.search(r'([68])\s*pcs?',item['name'],re.I)
                if count:
                    flavor='spicy' if 'spicy' in item['name'].lower() else 'mix' if 'mix' in item['name'].lower() else 'original'
                    key='jollibee:chickenjoybucket'+count.group(1)+flavor
            if item['merchant']=='taster': key+=':'+normalized(item['category'])
            if key in products:
                old=products[key]
                item['provenance']=old['provenance']+item['provenance']
                same=(old['price'],old['net_price'])==(item['price'],item['net_price'])
                if item['updated'] and not old['updated']:
                    comparisons.append({'key':key,'old':old['price'],'new':item['price'],'source':item['source']})
                elif not same:
                    item['review'].append('Conflicting prices for the same item; inspect provenance')
                else:
                    duplicate_rows.append({'key':key,'source':item['source']})
                    if old.get('code') and not item.get('code'): item['code']=old['code']
                if item['updated']==old['updated']:
                    item['review']=list(dict.fromkeys(old['review']+item['review']))
            item['key']=key
            products[key]=item
    happy=next(d for d in documents if 'HAPPY ENDING' in d['source'] and d['source'].endswith('.docx'))
    for name,price,review in [('Pinoy Tusok-Tusok Mix',None,['Source gives suggested range 40–45 SAR']),('Pinoy Ihaw-Ihaw Platter',55,[]),('Ultimate Pinoy Grill Platter',85,[])]:
        key='happy-ending:'+normalized(name)
        products[key]=dict(key=key,merchant='happy-ending',name=name,category='Special combos',price=price,net_price=None,currency='SAR',
            variants=[],code=None,image=None,review=review,provenance=[{'source':happy['source'],'text':name+'; see serving and inclusions in document'}])
    assets_by_merchant=collections.defaultdict(list)
    for asset in inventory:
        asset['merchant']=source_merchant(asset['source'])
        if asset['purpose']=='document':
            asset['destination']='private/documents/'+asset['sha256']+pathlib.PurePosixPath(asset['source']).suffix
            asset['review_reason']='Scanned document: visual review required' if not any(d.get('paragraphs') or any(len(p)>100 for p in d.get('pages',[])) for d in documents if d['source']==asset['source']) else None
        else:
            asset['destination']='private/unassigned/'+asset['sha256']+pathlib.PurePosixPath(asset['source']).suffix
            asset['review_reason']='No verified product match'
            assets_by_merchant[asset['merchant']].append(asset)
        if not asset['merchant'] and 'USER GUIDE' not in asset['source']:
            asset['review_reason']='Business type/identity needs review (ALWAFA logo)' if 'AL WAFA' in asset['source'] else 'Merchant mapping needs review'
    for item in products.values():
        if item['merchant']=='jollibee':
            item['code']=next((code for code,name in JOLLIBEE_IMAGES.items() if normalized(name)==normalized(item['name'])),None)
        candidates=[]
        for asset in assets_by_merchant[item['merchant']]:
            if 'PICTURES OF MERCHANTS' in asset['source']: continue
            stem=pathlib.PurePosixPath(asset['source']).stem
            if normalized(stem)==normalized(item['name']) or (item.get('code') and stem.upper()==item['code']):
                candidates.append(asset)
        hashes={a['sha256'] for a in candidates}
        if len(hashes)==1:
            image=sorted(candidates,key=lambda a:a['source'])[0]
            item['image']=image['source']
            for asset in candidates:
                asset['destination']='merchant-images/catalog-import/'+item['merchant']+'/'+asset['sha256']+pathlib.PurePosixPath(asset['source']).suffix.lower()
                asset['review_reason']=None
        elif len(hashes)>1:
            item['review'].append('Multiple distinct images match this name; image left unassigned')
        item['status']='draft' if any(not r.startswith('Multiple distinct images') for r in item['review']) else 'published'
    # Identifiable coded perfume images are drafts; the archive provides no prices.
    for asset in assets_by_merchant['zeyts']:
        if 'ZEYT_S PERFUME PICTURES/' not in asset['source']: continue
        stem=pathlib.PurePosixPath(asset['source']).stem
        if not re.fullmatch(r'(?:BL\d+|S\d+|M\d+|Atomizer)',stem,re.I): continue
        key='zeyts:'+normalized(stem)
        products[key]=dict(key=key,merchant='zeyts',name=stem,category='Perfume and accessories',price=None,net_price=None,
            currency='SAR',variants=[],image=asset['source'],status='draft',review=['No documented price'],
            provenance=[{'source':asset['source'],'text':'Product code on image/filename'}])
        asset['destination']='merchant-images/catalog-import/zeyts/'+asset['sha256']+pathlib.PurePosixPath(asset['source']).suffix.lower()
        asset['review_reason']=None
    # Descriptive meatshop filenames identify products but do not provide prices.
    for asset in assets_by_merchant['shamsieh']:
        stem=pathlib.PurePosixPath(asset['source']).stem
        if stem.lower() not in ['beef','lakay atsara','laka chili garlic','chicken chorizo','chrorizo','skinless']: continue
        key='shamsieh:'+normalized(stem)
        products[key]=dict(key=key,merchant='shamsieh',name=stem,category='Products awaiting details',price=None,net_price=None,currency='SAR',
            variants=[],image=asset['source'],status='draft',review=['Price and package size not documented'],provenance=[{'source':asset['source'],'text':'Descriptive source filename'}])
        asset['destination']='merchant-images/catalog-import/shamsieh/'+asset['sha256']+pathlib.PurePosixPath(asset['source']).suffix.lower()
        asset['review_reason']=None
    merchants=[dict(key=k,name=n,vertical=v,email=k+'@smartmappia.com',evidence=t) for k,n,v,t in MERCHANTS]
    alwafa_logo=next((a['source'] for a in inventory if a['source'].endswith('AL WAFA LOGO.jpg')),None)
    merchants.extend(dict(key='alwafa-'+key,name='ALWAFA - '+name,vertical='shop',
        email='alwafa-'+key+'@smartmappia.com',evidence='https://www.alwafahyper.com/stores',
        source_status='Public branch name only; pickup pin, catalog and partnership mapping unverified',
        logo=alwafa_logo) for key,name in ALWAFA_BRANCHES)
    scans=folder/'reviewed-scan-items.json'
    if scans.exists():
        reviewed=json.loads(scans.read_text(encoding='utf-8-sig'))
        for field,source in [('items',reviewed['source']),('second_items',reviewed['second_source'])]:
            for category,name,source_price in reviewed[field]:
                key='taster:'+normalized(name)+':'+normalized(category)
                products.setdefault(key,dict(key=key,merchant='taster',name=name,category=category,price=None,net_price=None,currency='SAR',
                    variants=[],image=None,status='draft',source_price=source_price,review=[reviewed['review']],
                    provenance=[{'source':source,'page':1,'text':name,'documented_price':source_price}]))
    # UUID-named photos were visually inspected; duplicate bottle angles remain
    # unassigned assets rather than becoming duplicate products.
    chuchay=[('7009b0f9','Bagoong Alamang'),('28ad1723','Atchara'),('0fef1307','Boneless Bagoong 300 ml'),('30838505','Suka Chili Sarap 400 ml')]
    for prefix,name in chuchay:
        asset=next(a for a in assets_by_merchant['chuchay'] if pathlib.PurePosixPath(a['source']).name.startswith(prefix))
        key='chuchay:'+normalized(name)
        products[key]=dict(key=key,merchant='chuchay',name=name,category='Bottled specialties',price=None,net_price=None,currency='SAR',
            variants=[],image=asset['source'],status='draft',review=['No documented selling price'],
            provenance=[{'source':asset['source'],'text':'Product identity read from bottle label; no health claims imported'}])
        asset['destination']='merchant-images/catalog-import/chuchay/'+asset['sha256']+pathlib.PurePosixPath(asset['source']).suffix.lower()
        asset['review_reason']=None
    for merchant in merchants:
        logos=[a for a in assets_by_merchant[merchant['key']] if a['source_group']=='SMARTMAPPIA-PICTURES OF MERCHANTS']
        if logos:
            logo=next((a for a in logos if 'LOGO' in a['source'].upper()),logos[0])
            merchant['logo']=logo['source']
            logo['destination']='merchant-images/catalog-import/'+merchant['key']+'/logo/'+logo['sha256']+pathlib.PurePosixPath(logo['source']).suffix.lower()
            logo['review_reason']=None
    plan=dict(version=1,price_policy='User confirmed 2026-12-04: parentheses = selling price; first paired amount = net price.',
        merchants=merchants,products=list(products.values()),assets=inventory,duplicates=duplicate_rows,updated_price_comparisons=comparisons)
    (folder/'plan.json').write_text(json.dumps(plan,indent=2,ensure_ascii=False),encoding='utf-8')
    print(json.dumps({'merchants':len(merchants),'products':len(products),'published':sum(p['status']=='published' for p in products.values()),
        'drafts':sum(p['status']=='draft' for p in products.values()),'matched_images':sum(bool(p['image']) for p in products.values()),
        'assets':len(inventory),'duplicates':len(duplicate_rows),'updated_comparisons':len(comparisons)},indent=2))

if __name__=='__main__': main()
