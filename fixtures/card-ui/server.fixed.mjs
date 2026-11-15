import {createServer} from 'node:http';
export function createApp(){
  return createServer((req,res)=>{
    if(req.url==='/health'){res.writeHead(200,{'content-type':'application/json'});res.end('{"status":"ok","title":"Review evidence"}');return;}
    res.writeHead(200,{'content-type':'text/html'});
    res.end(`<!doctype html><html><head><title>Review evidence</title></head><body style="background:#fff;color:#111;font-family:system-ui;padding:24px">
      <button id="review-card" aria-controls="evidence">Review card</button>
      <section id="evidence" hidden>Supporting evidence for the review</section>
      <script>document.querySelector('#review-card').addEventListener('click',()=>{document.querySelector('#evidence').hidden=false;});</script>
    </body></html>`);
  });
}
