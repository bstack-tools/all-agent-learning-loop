import {readFileSync,writeFileSync} from 'node:fs';
import {correctionSignal} from '../dist/adapters.js';
const data=JSON.parse(readFileSync('fixtures/corrections.json','utf8'));
function previous(prompt){
 if(/\b(regression|regressed|broke (?:the |an? )?(?:existing|working)|used to work)\b/i.test(prompt))return true;
 return /\b(i (?:asked|explicitly required|said)|you (?:forgot|missed|broke|ignored)|still (?:doesn't|does not|fails|broken)|doesn't (?:work|respond|click)|does not (?:work|respond|click)|not what i (?:asked|requested)|missing (?:the |required )?(?:click|interaction|behavio[u]?r))\b/i.test(prompt);
}
function measure(rows,predict){let tp=0,fp=0,tn=0,fn=0;const misses=[],falsePositives=[];for(const r of rows){const p=predict(r.text);if(p&&r.candidate)tp++;if(p&&!r.candidate){fp++;falsePositives.push(r.id);}if(!p&&!r.candidate)tn++;if(!p&&r.candidate){fn++;misses.push(r.id);}}return {samples:rows.length,tp,fp,tn,fn,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null,falsePositiveRate:fp+tn?fp/(fp+tn):null,misses,falsePositives};}
const report={date:new Date().toISOString(),method:data.method,semanticRequestsDuringEvaluation:0,heldOut:{baseline:measure(data.rows.filter(r=>r.split==='held-out'),previous),current:measure(data.rows.filter(r=>r.split==='held-out'),s=>correctionSignal(s)!=='none')},categories:Object.fromEntries([...new Set(data.rows.map(r=>r.category))].map(c=>[c,measure(data.rows.filter(r=>r.split==='held-out'&&r.category===c),s=>correctionSignal(s)!=='none')])),development:measure(data.rows.filter(r=>r.split==='development'),s=>correctionSignal(s)!=='none'),limits:'Small synthetic English dataset; held-out labels were not used to tune subsequent rules. Semantic confirmation and real-world accuracy are unmeasured. Known missed phrases remain in the report.'};
writeFileSync('reports/detection-020.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report.heldOut,null,2));
