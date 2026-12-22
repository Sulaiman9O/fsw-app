/* ---------- 2.45.1 (22 Dec 2026): a part replaced by a new part number (e.g. Mitsubishi filter renumbered by the dealer) ----------
   Set on the alternative's row: «It is the new number of this part» / «This part is its new number». The old part keeps selling
   what is left, but leaves «To order»; its reorder level moves to the new part (when the new one has none). Searching the old
   number, when it is out, shows the new one. «Another brand» alternatives change nothing in ordering. */
function partReplSet(oldP,newP){if(!oldP||!newP||oldP.id===newP.id)return;if(oldP.replacedBy===newP.id)return;
  oldP.replacedBy=newP.id;if(newP.replacedBy===oldP.id)delete newP.replacedBy;
  if((+oldP.reorder||0)>0&&!((+newP.reorder||0)>0))newP.reorder=+oldP.reorder;
  audit('stock',oldP.name+' replaced by the new number '+newP.name+' (no longer ordered)');}
function partReplClear(a,b){if(a&&b&&a.replacedBy===b.id){delete a.replacedBy;audit('stock',a.name+': no longer marked as replaced by '+b.name);}}
function partReplSave(t,w,oldAlts){const K=w.altK||{};
  (oldAlts||[]).filter(i=>!w.alts.includes(i)).forEach(i=>{const x=byId('parts',i);partReplClear(t,x);partReplClear(x,t);});
  w.alts.forEach(i=>{const x=byId('parts',i);if(!x)return;const k=K[i]||'brand';
    if(k==='xnew'){partReplClear(x,t);partReplSet(t,x);}else if(k==='pnew'){partReplClear(t,x);partReplSet(x,t);}else{partReplClear(t,x);partReplClear(x,t);}});}
/* the stock list: a line on a replaced part */
(function(){const P=partRow;partRow=function(p){const h=P(p);const n=p.replacedBy&&byId('parts',p.replacedBy);if(!n)return h;return h.replace(/(<div class="pm"><b>[^]*?<\/b><span>)/,`$1🔁 ${T_('Replaced by')}: ${esc(n.name)}<br>`);};})();
