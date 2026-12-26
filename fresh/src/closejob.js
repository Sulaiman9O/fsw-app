/* ---------- 12 Dec 2026: no car leaves without its job closed ----------
   Sales, profit, debts and stock count a job only once it is closed (invoiced). Staff thought the blue button was only for
   customers who want an invoice, so paid cars were left «Ready»/«Working» (#1206, #1207, #1212).
   Home banner for everyone: from 7 pm (Settings → Reminders, default 19) every Working/Ready job with items and not closed;
   at any hour, a car still Ready from an earlier day. Empty open jobs older than a day are named apart. Estimates never. */
const closeRemH=()=>{const h=DB.ws.closeRemH;return h==null||h===''||isNaN(+h)?19:+h;};
function notClosed(){const late=new Date().getHours()>=closeRemH(),day0=new Date(new Date().setHours(0,0,0,0)).getTime();
  const lastIn=j=>Math.max(+j.t||0,...(j.log||[]).filter(l=>l&&/ready|جاهز/i.test(String(l[1]))).map(l=>+l[0]||0));
  const open=DB.jobs.filter(j=>(j.stage==='work'||j.stage==='ready')&&!isInvoiced(j)&&!j.invEdit&&(j.items||[]).length);
  const cars=open.filter(j=>late||(j.stage==='ready'&&lastIn(j)<day0)).sort((a,b)=>(+a.no||0)-(+b.no||0));
  const empty=DB.jobs.filter(j=>['new','work','ready'].includes(j.stage)&&!isInvoiced(j)&&!(j.items||[]).length&&Date.now()-(+j.t||0)>864e5).sort((a,b)=>(+a.no||0)-(+b.no||0));
  return {cars,empty};}
function closeBanner(){const {cars,empty}=notClosed();if(!cars.length&&!empty.length)return '';
  const chip=j=>`<button class="cj-n" data-cj="${j.id}"><bdi dir="ltr">#${j.no}</bdi></button>`;
  const ar=(DB.ws.lang||'en')==='ar',n=cars.length;
  const t1=ar?(n===1?'سيارة واحدة لم يُقفل أمر عملها':n===2?'سيارتان لم يُقفل أمر عملهما':n+' سيارات لم تُقفل أوامر عملها'):(n===1?'1 car not closed':n+' cars not closed');
  return `<div class="closebar" role="alert">${n?`<div class="cj-l"><b>⚠️ ${t1}:</b> ${cars.map(chip).join(' ')}</div><small>${T_('Close each one with «Close & take payment», even if the customer does not want an invoice.')}</small>`:''}
    ${empty.length?`<div class="cj-l cj-e"><b>${T_('Empty open jobs')}:</b> ${empty.map(chip).join(' ')}</div>`:''}</div>`;}
(function(){const H=SCREENS.home;SCREENS.home=m=>{H(m);const b=closeBanner();if(!b)return;const at=m.querySelector('.srch');
  if(at)at.insertAdjacentHTML('afterend',b);else m.insertAdjacentHTML('afterbegin',b);
  m.querySelectorAll('[data-cj]').forEach(x=>x.onclick=e=>{e.stopPropagation();go('job',{id:x.dataset.cj});});};})();
/* Settings → Reminders: from what hour */
(function(){const ST=SCREENS.settings;if(!ST)return;SCREENS.settings=m=>{ST(m);const k=m.querySelector('#srk');if(!k||!can.money||!can.money())return;const row=k.closest('.in2');if(!row)return;
  row.insertAdjacentHTML('afterend',`<label class="field-l">${T_('Cars not closed · remind from (hour, 0–23)')}<input class="field" id="scrh" inputmode="numeric" value="${closeRemH()}"></label>`);
  const sv=m.querySelector('#ssave');if(sv){const o=sv.onclick;sv.onclick=e=>{const v=parseInt($('#scrh').value);DB.ws.closeRemH=isNaN(v)?19:Math.min(23,Math.max(0,v));if(o)o.call(sv,e);};}};})();
/* 26 Dec 2026 (#1295): the same job closed and paid on two devices before they synced keeps both payments (sync never drops money).
   Say so on Home and on the job until the wrong one is cancelled. 0.100 or less is rounding or a late discount, not a second payment. */
const PAID2_MIN=0.1;
function paidTwice(j){if(!isInvoiced(j)||j.returned)return 0;const ps=(j.pays||[]).filter(p=>!isCreditM(p.m)&&+p.amt>0);if(ps.length<2)return 0;
  const T=jobTotals(j),over=Math.round((T.paid-T.total)*1000)/1000;return over>PAID2_MIN+0.0005?over:0;}
const paidTwiceList=()=>DB.jobs.filter(j=>paidTwice(j)&&Date.now()-Math.max(...j.pays.map(p=>+p.t||0))<30*864e5).sort((a,b)=>(+a.no||0)-(+b.no||0));
const paidTwiceHint=()=>T_('Maybe closed on two devices. Check the bank or the cash first. The owner opens the invoice and holds the wrong payment to cancel it, then checks the stock of its parts.');
function paidTwiceBanner(){const L=paidTwiceList();if(!L.length)return '';
  return `<div class="closebar" id="paid2" role="alert"><div class="cj-l"><b>⚠️ ${T_('Payment recorded twice?')}</b> ${L.map(j=>`<button class="cj-n" data-p2="${j.id}"><bdi dir="ltr">#${j.no}</bdi></button>`).join(' ')}</div><small>${paidTwiceHint()}</small></div>`;}
(function(){const H=SCREENS.home;SCREENS.home=m=>{H(m);const b=paidTwiceBanner();if(!b)return;const at=m.querySelector('.srch');
  if(at)at.insertAdjacentHTML('afterend',b);else m.insertAdjacentHTML('afterbegin',b);
  m.querySelectorAll('[data-p2]').forEach(x=>x.onclick=e=>{e.stopPropagation();go('inv',{id:x.dataset.p2});});};
  ['job','inv'].forEach(r=>{const J=SCREENS[r];SCREENS[r]=m=>{J(m);const j=byId('jobs',S.p&&S.p.id),o=j&&paidTwice(j);if(!o)return;const h=m.firstElementChild;
    const b=`<div class="closebar" id="paid2" role="alert"><div class="cj-l"><b>⚠️ ${T_('Payment recorded twice?')}</b> <span>${T_('Paid more than the total by')} <bdi dir="ltr">${f3(o)}</bdi></span></div><small>${paidTwiceHint()}</small></div>`;
    if(h)h.insertAdjacentHTML('afterend',b);else m.innerHTML=b;};});})();
Object.assign(AR_DICT,{'Payment recorded twice?':'هل سُجلت الدفعة مرتين؟','Paid more than the total by':'المدفوع أكثر من الإجمالي بمقدار','Maybe closed on two devices. Check the bank or the cash first. The owner opens the invoice and holds the wrong payment to cancel it, then checks the stock of its parts.':'ربما أُقفل من جهازين. راجع البنك أو الصندوق أولاً. يفتح المالك الفاتورة ويضغط مطولاً على الدفعة الخاطئة لإلغائها، ثم يراجع مخزون قطعها.'});
/* 26 Dec 2026: two devices can each open a card for the same car before they sync, so neither could ask first (openJobAsk sees only this device).
   Once both cards are here, an open card is marked when the same car has another card from the same 24 hours that is open too, or closed for the same amount
   (#1279 was closed the next day although #1280 was already paid). A second visit for other work has another total: no mark. */
function twinJob(j){if(!j||!j.veh||j.kind==='sale'||isInvoiced(j)||j.invEdit||!['new','work','ready'].includes(j.stage))return null;const T=jobTotals(j).total;
  return DB.jobs.filter(o=>o!==j&&o.veh===j.veh&&!o.returned&&o.stage!=='estimate'&&Math.abs((+o.t||0)-(+j.t||0))<864e5&&(isInvoiced(o)?T>0&&Math.abs(jobTotals(o).total-T)<0.0005:o.stage!=='done')).sort((a,b)=>isInvoiced(b)-isInvoiced(a)||(+a.no||0)-(+b.no||0))[0]||null;}
(function(){const chip=j=>`<button class="cj-n" data-tw="${j.id}"><bdi dir="ltr">#${j.no}</bdi></button>`;const bind=m=>m.querySelectorAll('[data-tw]').forEach(x=>x.onclick=e=>{e.stopPropagation();go('job',{id:x.dataset.tw});});
  const box=(h,s)=>`<div class="closebar" id="twin" role="alert"><div class="cj-l">${h}</div><small>${T_(s)}</small></div>`;
  const H=SCREENS.home;SCREENS.home=m=>{H(m);const seen=new Set(),L=[];DB.jobs.forEach(j=>{const o=twinJob(j);if(!o||seen.has(j.id))return;seen.add(j.id).add(o.id);L.push([o,j]);});if(!L.length)return;
    const b=box(`<b>⚠️ ${T_('Same car, two job cards')}:</b> ${L.map(([a,c])=>chip(a)+' '+chip(c)).join(' · ')}`,'Keep one card and delete the other before taking payment.');const at=m.querySelector('.srch');
    if(at)at.insertAdjacentHTML('afterend',b);else m.insertAdjacentHTML('afterbegin',b);bind(m);};
  const J=SCREENS.job;SCREENS.job=m=>{J(m);const j=byId('jobs',S.p&&S.p.id),o=twinJob(j);if(!o||!m.firstElementChild)return;
    m.firstElementChild.insertAdjacentHTML('afterend',box(`<b>⚠️ ${T_(isInvoiced(o)?'This car was already closed today or yesterday for the same amount':'This car has another open job card')}:</b> ${chip(o)}`,'If it is the same visit, do not close this one.'));bind(m);};})();
Object.assign(AR_DICT,{'Same car, two job cards':'سيارة واحدة عليها أمرا عمل','Keep one card and delete the other before taking payment.':'أبقِ أمراً واحداً واحذف الآخر قبل استلام الدفع.','This car was already closed today or yesterday for the same amount':'أُقفل أمر عمل لهذه السيارة اليوم أو أمس بالمبلغ نفسه','This car has another open job card':'لهذه السيارة أمر عمل آخر مفتوح','If it is the same visit, do not close this one.':'إذا كانت الزيارة نفسها فلا تقفل هذا الأمر.'});
