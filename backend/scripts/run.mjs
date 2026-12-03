
import { config as loadEnvironment } from 'dotenv';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const backendRoot=fileURLToPath(new URL('..',import.meta.url));
const frontendRoot=fileURLToPath(new URL('../../frontend/',import.meta.url));
loadEnvironment({path:join(backendRoot,'.env'),quiet:true});
const built=process.argv.includes('--built');
const children=[];
let stopping=false;
function stop(code=0){
 if(stopping)return;
 stopping=true;process.exitCode=code;
 for(const child of children)child.kill('SIGTERM');
}
const commands=[
 {cwd:backendRoot,args:['--import','tsx','index.ts']},
 {cwd:frontendRoot,args:[join(frontendRoot,'node_modules/vite/bin/vite.js'),...(built?['preview']:[])]},
];
for(const command of commands){
 const child=spawn(process.execPath,command.args,{cwd:command.cwd,stdio:'inherit',env:process.env});
 children.push(child);
 child.on('error',error=>{console.error(error.message);stop(1)});
 child.on('exit',code=>{if(!stopping)stop(code??1)});
}
process.once('SIGINT',()=>stop());
process.once('SIGTERM',()=>stop());
