import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * Blocks server-side fetches to private, loopback, link-local and cloud
 * metadata addresses. Checks the resolved IPs (not just the hostname string),
 * so DNS names, decimal/hex IPs and IPv6 forms that point inside the network
 * are refused too.
 */
const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(addr, prefix, 'ipv4');
for (const [addr, prefix] of [
  ['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96],
] as const) blocked.addSubnet(addr, prefix, 'ipv6');

export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (!family) return true;
  if (family === 6) {
    const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return blocked.check(mapped[1], 'ipv4');
    return blocked.check(ip, 'ipv6');
  }
  return blocked.check(ip, 'ipv4');
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('protocol');
  if (u.username || u.password) throw new Error('credentials');
  if (u.port && !['80', '443', '8080', '8443'].includes(u.port)) throw new Error('port');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    throw new Error('internal-host');
  }
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true, verbatim: true })).map((a) => a.address);
  if (!ips.length || ips.some(isBlockedIp)) throw new Error('private-ip');
  return u;
}

/** fetch() that re-checks every redirect hop against assertPublicUrl. */
export async function safePublicFetch(url: string, init: RequestInit = {}, maxRedirects = 4): Promise<Response> {
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicUrl(current);
    const res = await fetch(current, { ...init, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      current = new URL(res.headers.get('location') as string, current).toString();
      continue;
    }
    return res;
  }
  throw new Error('too-many-redirects');
}
