// Transfers between the user's own accounts («Между своими счетами»): pairing and what totals count.
// Invented operations only. node tests/own_transfers.cjs
const fs=require('fs'),vm=require('vm'),path=require('path');
const F=require('./statements/load.cjs');
let pass=0,fail=0;
const ok=(c,n,x)=>{if(c)pass++;else{fail++;console.log('FAIL',n,x!==undefined?JSON.stringify(x):'')}};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

let seq=0;
const tx=(type,category,bank,amount,date,id)=>({id:id||'t'+(++seq),type,category,bank,amount,date});
const out=(bank,amount,date,id,cat)=>tx('expense',cat||'transfers',bank,amount,date,id);
const inc=(bank,amount,date,id,cat)=>tx('income',cat||'transfers_in',bank,amount,date,id);
const ids=pairs=>pairs.map(([e,i])=>e.id+'>'+i.id);
const P=(txs,only)=>ids(F.ownTransferPairs(txs,only));

ok(eq(P([out('kaspi',50000,'2026-09-10','a'),inc('freedom-1111',50000,'2026-09-10','b')]),['a>b']),'Kaspi → Freedom card, same day');
ok(eq(P([out('freedom-1111',20000,'2026-09-10','a'),inc('freedom-2222',20000,'2026-09-11','b')]),['a>b']),'two different cards of one bank');
ok(eq(P([out('freedom',20000,'2026-09-10','a'),inc('freedom-1234',20000,'2026-09-10','b')]),[]),'bare bank next to its card may be the same account');
ok(eq(P([out('forte',20000,'2026-09-10','a'),inc('forte',20000,'2026-09-10','b')]),[]),'one account: a refund or a reversal, not a transfer');
ok(eq(P([out('kaspi',20000,'2026-09-10','a'),inc('halyk',20000.01,'2026-09-10','b')]),[]),'amounts must match to the tiyn');
ok(eq(P([out('kaspi',20000,'2026-09-10','a'),inc('halyk',20000,'2026-09-12','b')]),['a>b']),'2 days apart still pairs');
ok(eq(P([out('kaspi',20000,'2026-09-10','a'),inc('halyk',20000,'2026-09-13','b')]),[]),'3 days apart does not');
ok(eq(P([out('kaspi',20000,'2026-09-30','a'),inc('halyk',20000,'2026-10-01','b')]),['a>b']),'across a month end');
ok(eq(P([out('kaspi',20000,'2026-09-10','a'),inc('halyk',20000,'2026-09-10','b','salary')]),[]),'salary is never an own transfer');
ok(eq(P([out('kaspi',20000,'2026-09-10','a','food'),inc('halyk',20000,'2026-09-10','b')]),[]),'a purchase is never an own transfer');
ok(eq(P([out('kaspi',20000,'2026-09-10','a','other_exp'),inc('halyk',20000,'2026-09-10','b','other_inc')]),['a>b']),'«Другое» on both sides pairs');
ok(eq(P([out('kaspi',20000,'2026-09-10','a','cash'),inc('halyk',20000,'2026-09-11','b')]),['a>b']),'cash taken out and put on another account');
ok(eq(P([out('kaspi',999,'2026-09-10','a'),inc('halyk',999,'2026-09-10','b')]),[]),'under 1 000 ₸ equal sums meet by chance');
ok(eq(P([out(undefined,20000,'2026-09-10','a'),inc('halyk',20000,'2026-09-10','b')]),[]),'an operation without an account is skipped');
ok(eq(P([out('kaspi',20000,'2026-09-10','a'),inc('halyk',20000,'2026-09-12','far'),inc('forte',20000,'2026-09-10','near')]),['a>near']),'the nearest date wins');
ok(eq(P([out('kaspi',20000,'2026-09-10','a1'),out('kaspi',20000,'2026-09-10','a2'),inc('halyk',20000,'2026-09-10','b')]),['a1>b']),'every operation is used once');
ok(eq(P([out('kaspi',20000,'2026-09-10','a1'),out('forte',20000,'2026-09-11','a2'),inc('halyk',20000,'2026-09-10','b1'),inc('freedom-1111',20000,'2026-09-11','b2')]),['a1>b1','a2>b2']),'two transfers of one sum in two days');
ok(eq(P([inc('halyk',20000,'2026-09-10','b'),out('kaspi',20000,'2026-09-10','a'),out('forte',5000,'2026-09-10','c'),inc('halyk',5000,'2026-09-10','d')],['d']),['c>d']),'onlyIds keeps the pairs of the new rows');
ok(eq(P([out('kaspi',20000,'2026-09-10','a'),inc('halyk',20000,'2026-09-10','b','own_in')]),[]),'an operation already marked is not paired again');
const named=(t,description)=>({...t,description});
ok(eq(P([out('forte',20000,'2026-09-10','a'),inc('kaspi-1234',20000,'2026-09-10','b')]),[]),'an income on Kaspi never pairs (top-ups from other banks never reach it)');
ok(eq(P([named(out('kaspi',20000,'2026-09-10','a'),'Анвар А.'),inc('freedom-1111',20000,'2026-09-10','b')]),[]),'money to a named person is not own');
ok(eq(P([out('freedom-1111',20000,'2026-09-10','a'),named(inc('halyk',20000,'2026-09-10','b'),'Айнур А.')]),[]),'money from a named person is not own');
ok(eq(P([named(out('kaspi',20000,'2026-09-10','a'),'На карту Halyk Bank*4924'),named(inc('halyk',20000,'2026-09-10','b'),'Поступление перевода')]),['a>b']),'bank wording on both sides pairs');
ok(eq(P(null),[])&&eq(P([null,{}]),[]),'empty and broken input');

// transfers that name one of the user's own cards (the other side may never reach the base)
const acc={'kaspi-1111':{bank:'kaspi',last4:'1111'},'freedom-2222':{bank:'freedom',last4:'2222'}};
const d=(bank,description,type,category)=>({id:'x',type:type||'expense',category:category||'transfers',bank,amount:5000,date:'2026-09-10',description});
ok(F.ownCardIn(d('forte','Получатель: 4400 43** **** 1111'),acc)==='kaspi-1111','Forte «Получатель» with the Kaspi card');
ok(F.ownCardIn(d('kaspi-1111','На карту Freedom Bank*2222'),acc)==='freedom-2222','Kaspi «На карту …*2222»');
ok(F.ownCardIn(d('forte','440043******1111'),acc)==='kaspi-1111','a mask glued to the digits');
ok(F.ownCardIn(d('forte','Получатель: 4400 43** **** 9999'),acc)===null,'somebody else\'s card');
ok(F.ownCardIn(d('kaspi-1111','Пополнение карты *1111'),acc)===null,'the card\'s own operation');
ok(F.ownCardIn(d('kaspi','Перевод *1111'),acc)===null,'bare «kaspi» may be that very card');
ok(F.ownCardIn(d('forte','Зачисление по п/п 1111 от 30.09'),acc)===null,'4 digits without a mask are not a card');
ok(F.ownCardIn(d('forte','Получатель: 4400 43** **** 11112'),acc)===null,'a longer number is not that card');
ok(F.ownCardIn(d('forte','Получатель: 4400 43** **** 1111'),{})===null,'no cards known → nothing');
ok(F.ownCardIn(d(undefined,'На карту *2222'),acc)==='freedom-2222','an operation without an account still names the card');
const L=[{...d('forte','Получатель: 4400 43** **** 1111'),id:'a'},{...d('forte','Получатель: 4400 43** **** 1111','expense','food'),id:'b'},
  {...d('halyk','С карты *2222','income','transfers_in'),id:'c'},{...d('halyk','С карты *2222','income','salary'),id:'e'}];
ok(eq(F.ownByCard(L,acc).map(t=>t.id),['a','c']),'transfer-like categories only, both directions',F.ownByCard(L,acc).map(t=>t.id));
ok(eq(F.ownByCard(L,acc,['c']).map(t=>t.id),['c']),'onlyIds');

// counted(): what totals, budgets and charts take
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const line=src.slice(src.indexOf('const counted='),src.indexOf('\n',src.indexOf('const counted=')));
const ctx={};vm.createContext(ctx);vm.runInContext(line+';this.counted=counted',ctx);
ok(ctx.counted({category:'food'})&&ctx.counted({category:'transfers'})&&ctx.counted({category:'salary'}),'ordinary categories count');
ok(!ctx.counted({category:'own_out'})&&!ctx.counted({category:'own_in'}),'own transfers do not count');
ok(ctx.counted({})&&!ctx.counted(null),'no category counts, nothing does not');

// both categories exist, one per side, under the same name
const cats=src.slice(src.indexOf('const CATS={'),src.indexOf('const CAT_MAP='));
ok(/expense:\[[\s\S]*\{id:'own_out',name:'Между своими счетами'/.test(cats)&&/income:\[[\s\S]*\{id:'own_in',name:'Между своими счетами'/.test(cats),'own_out is an expense category, own_in an income one');

console.log(`own_transfers: ${pass} passed, ${fail} failed`);
process.exitCode=fail?1:0;
