// Robots that drive a real browser send what a person's browser sends. What gives them away is where they are: on a
// rented server, not on anyone's phone or laptop. Only the network's number and name are looked at, and nothing is kept.

/** Networks that rent out servers and whose name alone doesn't say so. */
const SERVERS = new Set([
  15169, 19527, 43515, 396982, // Google (not Google Fiber, nor Google's own offices)
  8987, 14618, 16509, // Amazon
  8075, // Microsoft
  31898, 36351, // Oracle, IBM
  37963, 45102, 45090, 132203, 55990, 136907, 150436, // Alibaba, Tencent, Huawei, BytePlus
  14061, 16276, 20473, 24940, 212317, 213230, 215859, 63949, // DigitalOcean, OVH, Vultr, Hetzner, Linode
  12876, 29447, 40021, 51167, 141995, 8560, 197540, 202053, // Scaleway, Contabo, IONOS, netcup, UpCloud
  7203, 19148, 27411, 28753, 30633, 32613, 59253, 60781, 205544, 393886, 394380, 395954, 396190, 396362, // Leaseweb
  36007, 36352, 40676, 48090, 197170, 262287, 396356, // Kamatera, ColoCrossing, Psychz, DMZHOST, TechTies, Latitude.sh
]);
/** The smaller ones say it themselves. "Cloudflare" doesn't match: people reach us through its privacy apps. */
const SAYS_SO = /\b(host|hoster|servers?|vps|cloud|data ?cent(er|re)s?|dedicated|colo(cation)?)\b|hosting|datacent/i;

type Net = { asn?: unknown; asOrganization?: unknown };

/**
 * Whether a request comes from a rented server. False when we can't tell. The networks behind most VPN apps aren't on
 * the list, so somebody on a VPN still counts as a person.
 */
export function onServer(request: Request): boolean {
  const { asn, asOrganization } = (request as { cf?: Net }).cf ?? {};
  return SERVERS.has(Number(asn)) || (typeof asOrganization === "string" && SAYS_SO.test(asOrganization));
}
