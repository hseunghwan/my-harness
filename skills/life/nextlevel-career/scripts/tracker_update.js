function installNLTUpdate({owner, id, company, changes}) {
  if (location.hostname !== 'nextleveltransform.com' || location.pathname !== '/mypage/'+owner) throw Error('Wrong owner page');
  if(!/^\d+x\d+$/.test(owner)||!/^\d+x\d+$/.test(id)||typeof company!=='string'||!company.trim())throw Error('Owner, record ID and company required');
  const allowed=['__2_text','__7_boolean','____1_date','____________text','document_test_text','_______date','__11_text'];
  if(!changes||Object.keys(changes).some(k=>!allowed.includes(k)))throw Error('Unknown changes');
  if(typeof changes.__2_text!=='string'||!changes.__2_text.trim())throw Error('Normalized job required');
  for(const [k,v] of Object.entries(changes)) {
    if(k==='__7_boolean'&&typeof v!=='boolean')throw Error('Boolean required');
    if(['____1_date','_______date'].includes(k)&&v!==null)throw Error('Only unknown historical dates tested');
    if(k==='____________text'&&v!=='')throw Error('Only blank formatted date tested');
    if(k==='document_test_text'&&![null,'미진행','발표대기','합격','불합격'].includes(v))throw Error('Invalid document result');
    if(k==='__11_text'&&typeof v!=='string')throw Error('Memo must be text');
  }
  if(changes.__7_boolean===true&&(!Object.hasOwn(changes,'____1_date')||changes.____________text!==''))throw Error('Explicit unknown submission dates required');
  changes=JSON.parse(JSON.stringify(changes));
  if(window.__nltUpdate)throw Error('An update observer is already installed');
  const stringify=JSON.stringify;
  const state={matched:0,verifiedOwner:false};
  const restore=()=>{if(JSON.stringify===wrapped)JSON.stringify=stringify;clearTimeout(timer)};
  function wrapped(value,...rest) {
    if(value && value._id===id && value._type==='custom._nlt_030_changeup_portfolio') {
      state.verifiedOwner=value['Created By']?.split('__LOOKUP__').pop()===owner && value.____text===company;
    }
    if(value?.appname==='basic-function-test' && value?.data?.type==='custom._nlt_030_changeup_portfolio' && value.data.items?.length===1 && value.data.items[0].id===id) {
      const original=Object.values(value.data.items[0].changes||{});
      if(original.length===1&&original[0].key==='__2_text'&&original[0].value===changes.__2_text+' ') {
        if(!state.verifiedOwner){restore();throw Error('Owner not verified in record state')}
        state.matched++;
        if(state.matched!==1){restore();throw Error('Repeated mutation')}
        const copy=JSON.parse(stringify(value));
        copy.data.items[0].changes=Object.fromEntries(Object.entries(changes).map(([key,value],i)=>[i,{key,value}]));
        restore();return stringify(copy,...rest);
      }
    }
    return stringify(value,...rest);
  }
  const timer=setTimeout(restore,30000);
  state.restore=restore;window.__nltUpdate=state;JSON.stringify=wrapped;
  return {installed:true};
}
