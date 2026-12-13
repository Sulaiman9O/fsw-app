/* Check the profit of each invoice on the REAL data, read-only, before «ارفع». Run in Google Cloud Shell:
     cd ~ && rm -rf fsw-app && git clone -q -b claude/project-thread-uvxlrg --depth 1 https://github.com/Sulaiman9O/fsw-app && cd fsw-app/mcp && npm ci --silent && node check-profit.js 2026-12-13 60.014
   It reads with your own Cloud Shell sign-in (gcloud), writes nothing, and prints no customer names or phones. */
process.env.DEV_ID_TOKEN_CMD = process.env.DEV_ID_TOKEN_CMD || 'gcloud auth print-access-token';
const D = require('./data');
const [day = D.today(), expect] = process.argv.slice(2);
(async () => {
  const d = await D.db(); const [a, b] = D.range(day, day);
  const inv = d.jobs.filter(j => D.isInvoiced(j) && j.inv.t >= a && j.inv.t < b).sort((x, y) => x.inv.no - y.inv.no);
  const f = x => typeof x === 'number' ? x.toFixed(3) : x;
  console.log('invoice  total     parts_cost  labour   discount  net_profit');
  let sum = 0;
  for (const j of inv) {
    const T = D.jobTotals(j), P = D.jobProfit(j).sum; sum += P.net_profit;
    console.log(String(j.inv.no).padEnd(9) + f(T.total).padEnd(10) + f(P.parts_cost).padEnd(12) + f(P.labour).padEnd(9) + f(P.discount).padEnd(10) + f(P.net_profit) + (P.cost_missing ? '   ' + P.cost_missing : '') + (P.outside_work_cost ? '   outside work ' + f(P.outside_work_cost) : '') + (P.passed_to_others ? '   for partner ' + f(P.passed_to_others) : ''));
  }
  sum = D.R3(sum); const summary = D.R3(inv.map(D.jobTotals).reduce((s, t) => s + t.profit, 0));
  console.log('\n' + inv.length + ' invoices · sum of net_profit = ' + f(sum) + ' · sales_summary profit = ' + f(summary) + (expect ? ' · expected ' + expect : ''));
  const good = Math.abs(sum - summary) < 0.0005 && (!expect || Math.abs(sum - +expect) < 0.0005);
  console.log(good ? 'OK ✅' : 'MISMATCH ❌'); process.exit(good ? 0 : 1);
})().catch(e => { console.error(e.message); process.exit(1); });
