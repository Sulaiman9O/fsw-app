/* ---------- 2.44.0 CHANGE AN INVOICE'S DATE (owner only).
   Work done on paper before ShopFlo, or on a day the app was down, is typed in later and its invoice gets today's date,
   so its money shows in the wrong month. The owner can move the invoice to the real day, with its payments.
   Only the dates change: number, lines, amounts, km, stock and reminders stay as they are.
   The time of day is kept; every change is written in the job's history, the audit list and j.dateLog (old → new, who, when). ---------- */
/* 'YYYY-MM-DD' (Oman day) + the Oman time of day of t → a new time */
function invDateMove(t,ymd){const [y,m,d]=String(ymd).split('-').map(Number);if(!y||!m||!d)return null;
  const tod=(((+t||0)+4*3600e3)%864e5+864e5)%864e5;return Date.UTC(y,m-1,d)-4*3600e3+tod;}
/* the change itself; pi = indexes of the payments to move with it */
function invDateApply(j,ymd,pi){if(!isInvoiced(j)||!(S.user&&S.user.role==='owner'))return false;
  const nt=invDateMove(j.inv.t,ymd);if(nt==null||dayKey(nt)!==ymd||nt>now())return false;
  const from=j.inv.t,moved=[];
  (pi||[]).forEach(i=>{const p=(j.pays||[])[i];if(!p)return;const pt=invDateMove(p.t,ymd);if(pt==null)return;moved.push({m:p.m,amt:p.amt,from:p.t,to:pt});p.t=pt;});
  j.inv.t=nt;const who=(S.user&&S.user.name)||'';
  (j.dateLog=j.dateLog||[]).push({at:now(),by:who,from,to:nt,pays:moved});
  const txt='Invoice #'+j.inv.no+' date changed '+fmtD(from)+' → '+fmtD(nt)+(moved.length?' · payments moved: '+moved.map(x=>f3(x.amt)+' '+x.m).join(', '):'');
  audit('invoice',txt+' · '+carName(vehOf(j)));logJ(j,txt);save();return true;}
function invDateAsk(j){if(!isInvoiced(j)||!(S.user&&S.user.role==='owner'))return;
  const P=j.pays||[];const today0=today();const cur=dayKey(j.inv.t);
  openSheet(`<h3>${T_('Change the invoice date')} · #${esc(String(j.inv.no))}</h3>
   <p class="hint">${T_('Now')}: <b><bdi>${fmtD(j.inv.t)}</bdi></b>. ${T_('Only the date changes. Number, lines, amounts and reminders stay the same.')}</p>
   <input class="field" id="idnew" type="date" max="${today0}" value="${cur}" aria-label="${T_('New date')}">
   ${P.length?`<p class="hint">${T_('Move these payments to the same day')}</p><div class="list">${P.map((p,i)=>`<label class="lrow tgl2"><span class="lname"><div><b>${esc(T_(p.m))} · <bdi>${f3(p.amt)}</bdi></b><span><bdi>${fmtD(p.t)} ${hm(p.t)}</bdi> · ${esc(p.by||'')}</span></div></span><input type="checkbox" data-idp="${i}" checked></label>`).join('')}</div>`:''}
   <div id="idpv" class="hint"></div>
   <button class="btn" id="idok">${icon('calendar')} ${T_('Change the date')}</button>`,el=>{
    const pick=()=>[...el.querySelectorAll('[data-idp]')].filter(x=>x.checked).map(x=>+x.dataset.idp);
    const closedDay=d=>(DB.closes||[]).some(c=>c.date===d);
    const show=()=>{const v=el.querySelector('#idnew').value;const pv=el.querySelector('#idpv');if(!v){pv.innerHTML='';return;}
      const nt=invDateMove(j.inv.t,v);const cash=pick().map(i=>P[i]).filter(p=>p&&p.m==='Cash');
      const warn=cash.some(p=>closedDay(dayKey(p.t)))||(cash.length&&closedDay(v));
      pv.innerHTML=`<bdi>${fmtD(j.inv.t)}</bdi> → <b><bdi>${nt!=null?fmtD(nt):'—'}</bdi></b>${warn?`<br><span class="bad">⚠️ ${T_('That day was already closed — the counted cash will not match.')}</span>`:''}`;};
    el.querySelector('#idnew').oninput=show;el.querySelectorAll('[data-idp]').forEach(x=>x.onchange=show);show();
    let done=false;el.querySelector('#idok').onclick=()=>{if(done)return;const v=el.querySelector('#idnew').value;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(v)){toast(T_('Pick a date'));return;}if(v>today0){toast(T_('The date cannot be in the future'));return;}
      if(v===cur&&!pick().some(i=>dayKey(P[i].t)!==v)){closeSheet();return;}
      done=true;if(invDateApply(j,v,pick())){closeSheet();render();toast(T_('Date changed')+' ✓');}else{done=false;toast(T_('The date could not be changed'));}};});}
/* the way in: the invoice page, owner only, under the payments */
(function(){const I=SCREENS.inv;if(!I)return;SCREENS.inv=m=>{I(m);const j=byId('jobs',S.p&&S.p.id);if(!j||!isInvoiced(j)||j.returned||!(S.user&&S.user.role==='owner'))return;
  const b=document.createElement('button');b.className='btn ghost';b.id='idate';b.innerHTML=icon('calendar')+' '+T_('Change the invoice date');b.onclick=()=>invDateAsk(j);
  const ret=m.querySelector('#iret');(ret||m.lastChild).before(b);};})();
Object.assign(AR_DICT,{'Change the invoice date':'تغيير تاريخ الفاتورة','Change the date':'غيّر التاريخ','Now':'الآن','New date':'التاريخ الجديد',
  'Only the date changes. Number, lines, amounts and reminders stay the same.':'يتغير التاريخ فقط، وتبقى الرقم والبنود والمبالغ والتذكيرات كما هي.',
  'Move these payments to the same day':'نقل هذه الدفعات إلى اليوم نفسه','Pick a date':'اختر التاريخ','The date cannot be in the future':'لا يمكن أن يكون التاريخ في المستقبل',
  'Date changed':'تغيّر التاريخ','The date could not be changed':'تعذّر تغيير التاريخ'});
