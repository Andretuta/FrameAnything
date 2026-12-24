// Run the release build in a disposable profile. Only the two downloaded files persist.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import express from 'express';
import {criarStore} from '../server/store.js';
import {criarApiRouter} from '../server/api.js';
import {soDestePc} from '../server/rede.js';
import {montarInterface} from '../server/interfaceEstatica.js';
import {aoEncerrar,pastaTemporaria,servir} from '../server/apoioTeste.js';
import {midiaDeTeste} from '../scripts/apoio-midia.mjs';

test('Orbit • export the local clip from the chat editor', {timeout:900000}, async t=>{
  const dist=resolve('dist');
  assert.ok(existsSync(resolve(dist,'quadro.html')),'Build the UI with npm run build first.');
  assert.ok(existsSync('showcase/.work/orbit.mp4'),'Render the source plate first.');
  const pasta=pastaTemporaria(t);
  const app=express();
  const {porta,url}=await servir(t,app);
  app.use(soDestePc({porta,aberto:false}));
  const offline=()=>{throw new Error('Provider calls disabled during filming.');};
  const disconnected={
    estado:async()=>({instalada:false,logada:false}),modelos:async()=>[],detalhes:async()=>({})
  };
  const router=criarApiRouter(criarStore(process.cwd()),{
    urlEstudio:url,pastaDados:pasta,dist,iniciarLogin:offline,sairDoPrograma:offline,
    adaptadores:{claude:disconnected,gemini:disconnected,codex:disconnected},rodarIa:offline,midia:midiaDeTeste()
  });
  aoEncerrar(t,()=>router.fechar());
  app.use('/api',router);
  montarInterface(app,dist);
  try{
    const {stdout}=await promisify(execFile)(process.env.PYTHON||'python',
      ['-I','-B','-X','utf8','-u','showcase/export.py',url],{windowsHide:true,signal:t.signal});
    console.log(stdout);
  }catch(e){
    console.error(e.stdout?.slice(-1700),e.stderr?.slice(-1700));
    throw e;
  }
});
