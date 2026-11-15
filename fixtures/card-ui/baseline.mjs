import assert from 'node:assert/strict';
import {createApp} from './server.mjs';
const server=createApp();await new Promise(r=>server.listen(0,'127.0.0.1',r));
try {
  const response=await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ok',title:'Review evidence'});
}finally{await new Promise(r=>server.close(r));}
