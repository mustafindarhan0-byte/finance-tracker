// Several cards of one bank (the user's two Freedom cards): card accounts «bank-last4», labels, matching, re-tagging.
// Synthetic headers only (invented card numbers). node tests/bank_accounts.cjs
const F=require('./statements/load.cjs');
let pass=0,fail=0;
const ok=(c,n,x)=>{if(c)pass++;else{fail++;console.log('FAIL',n,x!==undefined?JSON.stringify(x):'')}};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// header of a Freedom card statement (shape as pdf.js gives it; all values invented)
const head=(card,product)=>['АО "Фридом Банк Казахстан"','БИК KSNVKZKA',`Выписка по карте ${product}`,'за период с 01.09.2026 по 30.09.2026',
  'ТЕСТ ТЕСТОВ','ИИН:   000000000000',`Номер карты:   ${card}`,'Валюта счета:   USD, KZT','Номер счёта   Валюта   Остаток',
  'KZ00551D000000000KZT   KZT   1,000.00 ₸','Дата   Сумма   Валюта   Операция   Детали','10.09.2026   -500.00 ₸   KZT   Покупка   IP ALFA ASTANA KZ'].join('\n');

// detectCard
ok(eq(F.detectCard(head('**1111','Deposit Card')),{last4:'1111',name:'Deposit Card'}),'masked card number and product',F.detectCard(head('**1111','Deposit Card')));
ok(F.detectCard(head('4400 4300 0000 2222','Super Card')).last4==='2222','a full number gives its last 4 digits, not the first');
ok(F.detectCard(head('•••• 3333','Card')).last4==='3333','dots mask');
ok(F.detectCard(['АО "Фридом Банк Казахстан"','БИК KSNVKZKA','Дата   Сумма   Валюта   Операция   Детали','10.09.2026   -500.00 ₸   KZT   Перевод   Номер карты: **9999'].join('\n'))===null,
  'a card number inside the operation details (below the header) is not the statement card');
ok(F.detectCard('Выписка по счёту\nБИК KSNVKZKA')===null,'no card line → null (the bank stays one account)');
ok(F.detectBank(head('**1111','Deposit Card'))==='freedom','detectBank still reads the same header');

// accounts list and labels
const acc={'freedom-2222':{bank:'freedom',last4:'2222',name:'Super Card'},'freedom-1111':{bank:'freedom',last4:'1111',name:'Deposit Card'}};
ok(eq(F.bankAccountKeys({}),['kaspi','freedom','halyk','forte']),'no cards: the four banks');
ok(eq(F.bankAccountKeys(acc),['kaspi','freedom-1111','freedom-2222','halyk','forte']),'a bank with cards is listed by its cards, in order',F.bankAccountKeys(acc));
ok(F.bankOf('freedom-1111')==='freedom'&&F.bankOf('kaspi')==='kaspi'&&F.bankOf('cash')==='cash','bankOf');
ok(F.bankLabel('freedom-1111',false,acc)==='Freedom •1111','short label');
ok(F.bankLabel('freedom-1111',true,acc)==='Freedom Deposit Card •1111','long label with the product');
ok(F.bankLabel('freedom',true,acc)==='Freedom Bank (без карты)','bare bank with cards: older operations');
ok(F.bankLabel('kaspi',true,acc)==='Kaspi Bank'&&F.bankLabel('cash',false,acc)==='Наличные','other banks and cash unchanged');
ok(F.accountFor('freedom',acc)==='freedom-1111'&&F.accountFor('kaspi',acc)==='kaspi','a bare bank stands for its first card');

// matching: a bare-bank operation may be any card's; two different cards never
ok(F.bankCompatible('freedom','freedom-1111')&&F.bankCompatible('freedom-1111','freedom'),'bare ↔ card');
ok(!F.bankCompatible('freedom-1111','freedom-2222'),'card ↔ other card of the same bank');
ok(!F.bankCompatible('kaspi','freedom-1111')&&!F.bankCompatible('kaspi','freedom'),'another bank');
ok(F.bankCompatible(null,'freedom-1111')&&F.bankCompatible('freedom-1111',''),'no bank on either side matches (cash-less old entries, CSV without bank)');
const txs=[{id:'a',type:'expense',amount:500,date:'2026-09-10',bank:'freedom'},{id:'b',type:'expense',amount:500,date:'2026-09-10',bank:'freedom-2222'},
  {id:'c',type:'expense',amount:500,date:'2026-09-10',bank:'freedom-1111'}];
const idx=F.buildTxIndex(txs,'freedom-1111'),k=F.stmtKey('expense','2026-09-10',500);
ok(idx.get(k)===2,'index for card 1111: its own and the bare-bank operation, not card 2222',[...idx]);

// re-tag: matched bare-bank operations move to the card of the statement
ok(eq(F.retagLegacy(txs,'freedom-1111').map(t=>t.id),['a']),'only the bare-bank operation is re-tagged');
ok(F.retagLegacy(txs,'freedom').length===0,'a statement without a card re-tags nothing');

console.log(`bank_accounts: ${pass} passed, ${fail} failed`);
process.exitCode=fail?1:0;
