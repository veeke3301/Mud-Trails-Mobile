import {build} from 'esbuild';import {readFile,writeFile,mkdir} from 'node:fs/promises';import{createHash}from'node:crypto';import path from'node:path';import{fileURLToPath}from'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));const at=p=>path.join(root,p);
const out=await build({entryPoints:[at('src/main.js')],absWorkingDir:root,bundle:true,write:false,format:'iife',platform:'browser',target:['chrome104','safari16'],minify:true,legalComments:'inline',logLevel:'warning'});
const [template,style,license]=await Promise.all(['src/index.html','src/ui.css','node_modules/three/LICENSE'].map(f=>readFile(at(f),'utf8')));
const js=out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
let html=template.replace('/* INLINE_CSS */',()=>style).replace('/* INLINE_JS */',()=>js).replace('</head>',()=>'<script type="text/plain" id="third-party-licenses">Three.js\n'+license+'</script>\n</head>');
await mkdir(at('dist'),{recursive:true});await writeFile(at('dist/index.html'),html);console.log('dist/index.html',Buffer.byteLength(html),createHash('sha256').update(html).digest('hex'));
