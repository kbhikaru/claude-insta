// GBP_ACCOUNT_ID / GBP_LOCATION_ID を調べる
// 使い方: GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... GOOGLE_REFRESH_TOKEN=... npm run google-locations
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;
const tok = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, refresh_token: GOOGLE_REFRESH_TOKEN, grant_type: "refresh_token" }),
}).then((r) => r.json());
if (!tok.access_token) throw new Error(JSON.stringify(tok));
const h = { authorization: `Bearer ${tok.access_token}` };

const accounts = await fetch("https://mybusinessaccountmanagement.googleapis.com/v1/accounts", { headers: h }).then((r) => r.json());
for (const a of accounts.accounts ?? []) {
  console.log(`\n${a.accountName}  →  GBP_ACCOUNT_ID = ${a.name.split("/")[1]}`);
  const locs = await fetch(`https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title&pageSize=100`, { headers: h }).then((r) => r.json());
  for (const l of locs.locations ?? []) console.log(`  ${l.title}  →  GBP_LOCATION_ID = ${l.name.split("/")[1]}`);
}
if (!accounts.accounts) console.log(accounts);
