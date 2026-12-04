"""Preserve every archive entry privately by content hash, with no ZIP path traversal."""
import argparse, hashlib, json, pathlib, zipfile

parser=argparse.ArgumentParser()
parser.add_argument('archive')
parser.add_argument('inventory_directory')
args=parser.parse_args()
folder=pathlib.Path(args.inventory_directory).resolve()
inventory=json.loads((folder/'inventory.json').read_text(encoding='utf-8-sig'))
out=folder/'source-files'
out.mkdir(exist_ok=True)
with zipfile.ZipFile(args.archive) as archive:
    for item in inventory:
        data=archive.read(item['source'])
        if hashlib.sha256(data).hexdigest()!=item['sha256']:
            raise ValueError('Source changed: '+item['source'])
        destination=out/item['sha256']
        if not destination.exists(): destination.write_bytes(data)
print('Preserved '+str(len(inventory))+' source entries privately by SHA-256.')
