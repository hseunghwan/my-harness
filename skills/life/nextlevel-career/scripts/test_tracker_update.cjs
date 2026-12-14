const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const code=readFileSync(__dirname+'/tracker_update.js','utf8');
function run(body){const ctx=vm.createContext({assert,setTimeout:()=>1,clearTimeout:()=>{}});vm.runInContext(`const window={};const location={hostname:'nextleveltransform.com',pathname:'/mypage/1x2'};${code}
const original=JSON.stringify;
const args={owner:'1x2',id:'3x4',company:'Company',changes:{__2_text:'Engineer',__7_boolean:true,____1_date:null,____________text:'',document_test_text:null,_______date:null,__11_text:'Date unknown'}};
const record={_id:'3x4',_type:'custom._nlt_030_changeup_portfolio','Created By':'user__LOOKUP__1x2',____text:'Company'};
const request={appname:'basic-function-test',data:{type:record._type,items:[{id:'3x4',changes:{0:{key:'__2_text',value:'Engineer '}}}]}};
${body}`,ctx);}
run(`installNLTUpdate(args);JSON.stringify(record);const saved=JSON.parse(JSON.stringify(request));assert.equal(saved.data.items[0].changes[1].value,true);assert.equal(saved.data.items[0].changes[2].value,null);assert.equal(JSON.stringify,original);assert.equal(Object.keys(request.data.items[0].changes).length,1);assert.equal(window.__nltUpdate.matched,1);`);
run(`installNLTUpdate(args);assert.throws(()=>JSON.stringify(request),/Owner/);assert.equal(JSON.stringify,original);`);
run(`installNLTUpdate(args);record['Created By']='user__LOOKUP__9x9';JSON.stringify(record);assert.throws(()=>JSON.stringify(request),/Owner/);`);
run(`installNLTUpdate(args);record.____text='Other';JSON.stringify(record);assert.throws(()=>JSON.stringify(request),/Owner/);`);
run(`installNLTUpdate(args);JSON.stringify(record);request.data.items[0].id='5x6';assert.equal(JSON.stringify(request),original(request));assert.equal(window.__nltUpdate.matched,0);window.__nltUpdate.restore();assert.equal(JSON.stringify,original);`);
run(`installNLTUpdate(args);JSON.stringify(record);request.data.items[0].changes[0].value='Another role';assert.equal(JSON.stringify(request),original(request));assert.equal(window.__nltUpdate.matched,0);`);
run(`args.changes.unknown='x';assert.throws(()=>installNLTUpdate(args),/Unknown/);assert.equal(JSON.stringify,original);`);
run(`args.changes.____1_date=123;assert.throws(()=>installNLTUpdate(args),/dates/);`);
run(`delete args.changes.____1_date;assert.throws(()=>installNLTUpdate(args),/dates/);`);
run(`args.changes.__7_boolean='true';assert.throws(()=>installNLTUpdate(args),/Boolean/);`);
run(`args.changes.document_test_text='maybe';assert.throws(()=>installNLTUpdate(args),/result/);`);
run(`location.pathname='/mypage/9x9';assert.throws(()=>installNLTUpdate(args),/owner page/);`);
console.log('12 tracker update checks passed');
