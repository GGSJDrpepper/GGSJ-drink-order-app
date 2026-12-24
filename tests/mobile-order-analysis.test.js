const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const source = readFileSync(join(__dirname, '..', 'customer.js'), 'utf8');

function fixture(js) {
  const start = js.indexOf('  function orderBrowserId(');
  const fn = js.slice(start === -1 ? js.indexOf('  async function submitOrder(') : start,
    js.indexOf('  function normalizeMenu('));
  const state = { tableNo: 'A', seatNos: ['4'], paymentMethods: ['cash'] };
  const storage = new Map();
  const localStorage = {
    getItem: key => storage.get(key),
    setItem: (key, val) => storage.set(key, val),
  };
  let body;
  state.supabase = { from(table) {
    assert.equal(table, 'drink_orders');
    return { insert(rows) { body = JSON.stringify(rows); return {}; } };
  }};
  const submit = new Function('state','localStorage', `
    const CAST_DAY_CUTOFF_HOUR=6, CAST_CATEGORY_ID="cast-drink", CAST_STORAGE_TARGET="tournament", CAST_STORAGE_SEAT="__cast__";
    const checkoutReady=()=>true, isOfficeSelected=()=>state.tableNo==="事務所", isBarCounterSelected=()=>false;
    const renderCartDialog=()=>{}, renderMenu=()=>{}, renderCartDock=()=>{}, t=()=>"", $=()=>({close(){},showModal(){}});
    ${fn}
    return { submitOrder, daily: typeof orderBrowserId==="function" && orderBrowserId };
  `)(state,localStorage);
  async function send(quantity) {
    state.cart = [{ name:'緑茶', categoryId:'soft', quantity, options:[] }];
    await submit.submitOrder();
    return body;
  }
  return { send, state, localStorage, daily: submit.daily };
}

test('one request per cart; group drinks across tables until 06:00 JST', async () => {
  const a = fixture(source);
  const orders = JSON.parse(await a.send(2));
  const first = orders[0].events[0];
  assert.match(first.browserId,/^[0-9a-f]{12}$/);
  assert.equal(orders[1].events[0].cartId, first.cartId);
  assert.equal(orders[1].events[0].sentAt, first.sentAt);
  assert.notEqual(orders[0].id,orders[1].id);
  a.state.tableNo='H';
  const next = JSON.parse(await a.send(1))[0].events[0];
  assert.equal(next.browserId,first.browserId);
  assert.notEqual(next.cartId,first.cartId);
  const day = Date.parse('2026-12-24T06:00:00+09:00');
  assert.equal(a.daily(day-1), a.daily(day-7*3600000));
  assert.notEqual(a.daily(day-1), a.daily(day));
  a.localStorage.getItem = () => { throw Error('disabled'); };
  assert.equal(JSON.parse(await a.send(1))[0].events[0].browserId,null);
  a.state.tableNo='事務所';
  assert.deepEqual(Object.keys(JSON.parse(await a.send(1))[0].events[0]),['type','at']);
});

if (process.env.BENCHMARK_BASE) test('local payload and serialization benchmark', async () => {
  const before = fixture(readFileSync(process.env.BENCHMARK_BASE,'utf8'));
  const after = fixture(source);
  for (const count of [1,3,5,10]) {
    const samples=[[],[]];
    const bytes=[];
    for (let i=-4; i<31; i++) {
      for(const index of i%2 ? [1,0] : [0,1]) {
        const f=[before,after][index];
        const start=performance.now();
        let s;
        for(let j=0;j<100;j++) s=await f.send(count);
        const ms=(performance.now()-start)/100;
        bytes[index]=Buffer.byteLength(s);
        if (i>=0) samples[index].push(ms);
      }
    }
    const times=samples.map(a=>a.sort((x,y)=>x-y)[15]);
    console.log({count,bytes,ms:times,extraBytes:bytes[1]-bytes[0],extraMs:times[1]-times[0]});
  }
});
