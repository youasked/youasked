// Tells Bing, Yandex and the other IndexNow engines which pages changed, after a deploy:
//   node scripts/indexnow.mjs            every URL in the live sitemap
//   node scripts/indexnow.mjs /docs /mcp  just these paths
// The key is public by design: the engines check it against https://youasked.dev/<key>.txt.
const SITE = "https://youasked.dev";
const KEY = "f1f37b73c028839ed6610f7594664b7f";

const paths = process.argv.slice(2);
let urls = paths.map((p) => SITE + p);
if (!urls.length) {
  const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u.startsWith(SITE));
}
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls }),
});
console.log(`IndexNow: ${res.status} ${res.statusText} for ${urls.length} URLs`);
if (res.status >= 300) console.log(await res.text());
