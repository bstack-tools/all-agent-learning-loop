import {mkdtempSync,cpSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const base=mkdtempSync(join(tmpdir(),'all-vsix-')),version=JSON.parse(readFileSync('extension/package.json')).version;
const target=resolve(`bstack-all-companion-${version}.vsix`);
try{
 const ext=join(base,'extension');mkdirSync(ext);
 for(const file of ['package.json','extension.cjs','README.md'])cpSync(join('extension',file),join(ext,file));
 cpSync('LICENSE',join(ext,'LICENSE'));cpSync('docs/learning-030',join(ext,'docs','learning-030'),{recursive:true});const core=join(ext,'core');mkdirSync(core);
 for(const file of ['package.json','dist','skills'])cpSync(file,join(core,file),{recursive:true});
 mkdirSync(join(core,'node_modules'));cpSync('node_modules/zod',join(core,'node_modules/zod'),{recursive:true});
 writeFileSync(join(base,'[Content_Types].xml'),'<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="json" ContentType="application/json"/><Default Extension="js" ContentType="application/javascript"/><Default Extension="cjs" ContentType="application/javascript"/><Default Extension="md" ContentType="text/markdown"/><Default Extension="xml" ContentType="text/xml"/><Default Extension="vsixmanifest" ContentType="text/xml"/><Default Extension="ts" ContentType="text/plain"/><Default Extension="map" ContentType="application/json"/></Types>');
 writeFileSync(join(base,'extension.vsixmanifest'),`<?xml version="1.0" encoding="utf-8"?><PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011"><Metadata><Identity Language="en-US" Id="bstack-all-companion" Version="${version}" Publisher="bstack-local"/><DisplayName>bstack ALL Learning Companion</DisplayName><Description xml:space="preserve">Local learning review without automatic application</Description><Tags>learning</Tags><Categories>Other</Categories><GalleryFlags>Public</GalleryFlags><Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.99.0"/><Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value=""/><Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value=""/><Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/></Properties><License>extension/LICENSE</License></Metadata><Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation><Dependencies/><Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/><Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/><Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true"/></Assets></PackageManifest>`);
 execFileSync('python3',['-c',`import pathlib,sys,zipfile\nroot=pathlib.Path(sys.argv[1])\nwith zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as z:\n for f in sorted(root.rglob('*')):\n  if f.is_file(): z.write(f,f.relative_to(root))`,base,target]);
 execFileSync('unzip',['-t',target],{stdio:'ignore'});
 const data=readFileSync(target),receipt={artifact:target.split('/').at(-1),version,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),packager:'Local standard VSIX ZIP with manifest; not published',bundledCore:true,bundledDependency:'zod 4.1.12',nativeUiInteraction:'Requires separate extension-host/manual validation'};
 writeFileSync('reports/learning-030/vsix-package.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt,null,2));
}finally{rmSync(base,{recursive:true,force:true});}
