"""Create Worker multipart modules from the public docs directory."""
import json
from pathlib import Path
def bundle(root):
    files={}
    imports=[]
    fields=[]
    for i,path in enumerate(sorted((root/'docs').rglob('*'))):
        if not path.is_file() or path.suffix not in {'.html','.css','.js','.json','.svg','.apk','.jpg','.png','.woff2','.txt'}: continue
        name=f'asset{i}.bin'
        files[name]=(name,path.read_bytes(),'application/octet-stream')
        imports.append(f'import a{i} from "./{name}";')
        fields.append(json.dumps(path.relative_to(root/'docs').as_posix())+f':a{i}')
    source=(root/'worker.mjs').read_text('utf8').replace('const assets = {};','\n'.join(imports)+'\nconst assets={'+','.join(fields)+'};')
    files['worker.mjs']=('worker.mjs',source.encode(),'application/javascript+module')
    return files
