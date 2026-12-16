const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let jdk = process.env.JAVA_HOME;
if (fs.existsSync(path.join(root, '.tools/jdk'))) jdk = path.join(root, '.tools/jdk', fs.readdirSync(path.join(root, '.tools/jdk'))[0]);
const bin = name => jdk ? path.join(jdk, 'bin', name + (process.platform === 'win32' ? '.exe' : '')) : name;
const out = path.join(root, '.qa/native-tests');
fs.mkdirSync(out, {recursive:true});
for (const [name, args] of [
  ['javac', ['-d', out, path.join(root, 'app/src/main/java/com/gamefun/shadow/TrackCatalog.java'), path.join(root, 'tests/native/TrackCatalogTest.java')]],
  ['java', ['-cp', out, 'TrackCatalogTest']]
]) {
  const result = spawnSync(bin(name), args, {stdio:'inherit', cwd:root});
  if (result.error) throw result.error;
  if (result.status) process.exit(result.status);
}

for (const [name,args] of [
  ['javac',['--add-modules','jdk.httpserver','-d',out,path.join(root,'app/src/main/java/com/gamefun/shadow/OllamaTransport.java'),path.join(root,'tests/native/OllamaTransportTest.java')]],
  ['java',['--add-modules','jdk.httpserver','-cp',out,'com.gamefun.shadow.OllamaTransportTest']]
]) { const result=spawnSync(bin(name),args,{stdio:'inherit',cwd:root}); if(result.error)throw result.error; if(result.status)process.exit(result.status); }
