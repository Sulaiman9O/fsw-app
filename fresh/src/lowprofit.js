/* ---------- 2.45.1 (22 Dec 2026): a red line under a job line sold at no profit or below cost ----------
   Workers do not see profit, so they could not know. No money is shown, only the warning. Package lines are priced by the package. */
function lineProfitFlag(it){if(!it||it.pend||it.custPart||it.inPkg||it.k==='pkg')return '';if(it.k!=='part'&&!it.outside)return '';
  const pt=it.k==='part'?partOfItem(it):null;const c=+it.cost||+(pt&&pt.cost)||0;if(!(c>0))return '';const p=+it.p||0;
  return p<c-0.0005?'neg':Math.abs(p-c)<=0.0005?'zero':'';}
(function(){const J=SCREENS.job;SCREENS.job=m=>{J(m);const j=byId('jobs',S.p&&S.p.id);if(!j)return;
  m.querySelectorAll('[data-it]').forEach(b=>{const f=lineProfitFlag((j.items||[])[+b.dataset.it]);if(!f)return;
    b.insertAdjacentHTML('afterend',`<div class="lpw" role="note">⚠️ ${f==='neg'?T_('Sold below cost — check the price'):T_('No profit on this line — check the price')}</div>`);});};})();
