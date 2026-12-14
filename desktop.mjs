import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
const run=promisify(execFile);
const root=fileURLToPath(new URL('./',import.meta.url));

export async function launchPet(port,{test=false}={}){
 if(process.platform!=='win32'||!Number.isInteger(port)||port<1||port>65535)throw new Error('Se necesita Windows y un puerto local válido.');
 const base=['Framework64','Framework'].map(f=>join(process.env.SystemRoot||'C:\\Windows','Microsoft.NET',f,'v4.0.30319')).find(p=>existsSync(join(p,'csc.exe'))&&existsSync(join(p,'WPF','PresentationFramework.dll')));
 if(!base)throw Error('No se encontró .NET Framework con WPF. La mascota del navegador sigue disponible.');
 const dir=mkdtempSync(join(tmpdir(),'LumenPrisma-')),file=join(dir,'Lumi.exe');
 // Lumi espera al proceso padre. Al detener el servidor, libera también su proceso hijo.
 const pet=new AbortController(),stopPet=()=>pet.abort();
 process.once('SIGINT',stopPet);
 process.once('SIGTERM',stopPet);
 try {
  const references=['WindowsBase','PresentationCore','PresentationFramework'].map(n=>'/reference:'+join(base,'WPF',n+'.dll'));
  await run(join(base,'csc.exe'),['/nologo','/target:winexe','/codepage:65001','/out:'+file,...references,'/reference:'+join(base,'System.Xaml.dll'),join(root,'mascota.cs')],{windowsHide:true,timeout:30000});
  const args=[String(port),String(process.pid),join(root,'public','lumi.png')];
  if(test)args.push('--test');
  if(!pet.signal.aborted)await run(file,args,{windowsHide:true,signal:pet.signal,...(test?{timeout:16000}:{})});
 } catch(error) {
  if(!pet.signal.aborted||error.name!=='AbortError')throw error;
 } finally {
  process.off('SIGINT',stopPet);process.off('SIGTERM',stopPet);
  try{if(existsSync(file))unlinkSync(file);rmdirSync(dir)}catch{}
 }
}
