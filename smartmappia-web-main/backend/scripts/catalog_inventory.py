"""Read source archive without extracting into any public application directory."""
import argparse, hashlib, io, json, pathlib, zipfile
from docx import Document
from pypdf import PdfReader

parser = argparse.ArgumentParser()
parser.add_argument('archive')
parser.add_argument('output')
args = parser.parse_args()
output = pathlib.Path(args.output).resolve()
output.mkdir(parents=True, exist_ok=True)
manifest, documents = [], []
with zipfile.ZipFile(args.archive) as archive:
    for entry in archive.infolist():
        if entry.is_dir():
            continue
        data = archive.read(entry)
        path = pathlib.PurePosixPath(entry.filename)
        suffix = path.suffix.lower()
        row = {'source': entry.filename, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
               'source_group': path.parts[0], 'merchant': None, 'destination': None,
               'purpose': 'document' if suffix in ('.docx', '.pdf') else 'asset',
               'review_reason': 'Merchant mapping and content review pending'}
        manifest.append(row)
        if suffix == '.docx':
            doc = Document(io.BytesIO(data))
            documents.append({'source': entry.filename, 'paragraphs': [p.text for p in doc.paragraphs if p.text.strip()],
                              'tables': [[[c.text for c in r.cells] for r in t.rows] for t in doc.tables]})
        elif suffix == '.pdf':
            pdf = PdfReader(io.BytesIO(data))
            documents.append({'source': entry.filename, 'pages': [page.extract_text() or '' for page in pdf.pages]})
(output / 'inventory.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding='utf-8')
(output / 'documents.json').write_text(json.dumps(documents, indent=2, ensure_ascii=False), encoding='utf-8')
print(json.dumps({'source_files': len(manifest), 'documents': len(documents), 'output': str(output)}))
