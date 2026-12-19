// Sortie réseau de P6 : toute requête vers l'extérieur passe par le proxy de sortie (A-2 règle 10).
// Le nom est résolu et contrôlé avant toute connexion ; une plage privée rend `forbidden.policy`.
import { lookup as dnsLookup } from 'node:dns/promises';
import { request, type IncomingMessage, type RequestOptions } from 'node:http';
import { BlockList, isIP, type Socket } from 'node:net';
import { Readable } from 'node:stream';
import { connect as tlsConnect } from 'node:tls';
import { AzizError } from '@aziz/shared';

// piggy: liste de plages figée ; voie de montée : liste fournie par P5
const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
// `::/127` couvre `::` et `::1` ; une IPv4 projetée (`::ffff:a.b.c.d`) est jugée par les règles IPv4 (BlockList).
for (const [net, prefix] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
  blocked.addSubnet(net, prefix, 'ipv6');
}

/** Vrai pour une adresse privée, locale, réservée, ou qui n'est pas une adresse IP. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  return v === 0 || blocked.check(ip, v === 4 ? 'ipv4' : 'ipv6');
}

export type Lookup = (host: string) => Promise<{ address: string; family: number }[]>;
export interface EgressOptions {
  proxyUrl: string; // AZIZ_EGRESS_PROXY_URL, lu par l'appelant
  timeoutMs: number; // couvre l'échange entier, corps compris
  lookup?: Lookup; // résolveur ; doublure dans les tests
}

const defaultLookup: Lookup = (host) => dnsLookup(host, { all: true, verbatim: true });

/**
 * `fetch` de sortie : résolution et contrôle d'adresse, puis requête par le proxy (CONNECT pour https,
 * forme absolue pour http). Aucune redirection suivie. Délai, refus ou panne : `upstream.unavailable`.
 */
export async function egressFetch(url: string | URL, init: RequestInit = {}, o: EgressOptions): Promise<Response> {
  const u = new URL(url);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new AzizError('forbidden.policy');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const signal = AbortSignal.any([AbortSignal.timeout(o.timeoutMs), ...(init.signal ? [init.signal] : [])]);
  try {
    const addrs = isIP(host) ? [host] : (await withSignal(o.lookup ?? defaultLookup, host, signal)).map((a) => a.address);
    // piggy: le proxy résout le nom à nouveau (rebinding DNS possible) ; voie de montée : filtrage des plages par le proxy de P5
    if (addrs.length === 0 || addrs.some(isPrivateAddress)) throw new AzizError('forbidden.policy');

    const req = new Request(u, { ...init, redirect: 'manual' });
    const body = req.body ? Buffer.from(await req.arrayBuffer()) : undefined;
    const headers: Record<string, string> = { ...Object.fromEntries(req.headers), host: u.host };
    const proxy = new URL(o.proxyUrl);
    const viaProxy: RequestOptions = { host: proxy.hostname.replace(/^\[|\]$/g, ''), port: Number(proxy.port || 80), signal };
    if (proxy.username) {
      const auth = `Basic ${Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')}`;
      viaProxy.headers = { 'proxy-authorization': auth };
      if (u.protocol === 'http:') headers['proxy-authorization'] = auth;
    }

    let opts: RequestOptions;
    if (u.protocol === 'https:') {
      const socket = await tunnel(viaProxy, `${u.hostname}:${u.port || 443}`);
      const tls = tlsConnect({ socket, ...(isIP(host) ? {} : { servername: host }) });
      tls.on('close', () => socket.destroy());
      opts = { method: req.method, path: u.pathname + u.search, headers, signal, createConnection: () => tls };
    } else {
      opts = { ...viaProxy, method: req.method, path: u.href, headers };
    }
    const res = await send(opts, body);
    return toResponse(res, req.method);
  } catch (e) {
    if (e instanceof AzizError) throw e;
    throw new AzizError('upstream.unavailable');
  }
}

function withSignal<T>(f: (h: string) => Promise<T>, h: string, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  return Promise.race([f(h), new Promise<never>((_, rej) => signal.addEventListener('abort', () => rej(signal.reason), { once: true }))]);
}

function tunnel(viaProxy: RequestOptions, target: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const c = request({ ...viaProxy, method: 'CONNECT', path: target, headers: { ...viaProxy.headers, host: target } });
    c.on('connect', (res, sock) => {
      if (res.statusCode === 200) resolve(sock);
      else { sock.destroy(); reject(new Error(`proxy ${res.statusCode}`)); }
    });
    c.on('error', reject);
    c.end();
  });
}

function send(opts: RequestOptions, body: Buffer | undefined): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const r = request(opts, resolve);
    r.on('error', reject);
    r.end(body);
  });
}

function toResponse(res: IncomingMessage, method: string): Response {
  const status = res.statusCode ?? 502;
  const headers = new Headers();
  for (let i = 0; i + 1 < res.rawHeaders.length; i += 2) headers.append(res.rawHeaders[i]!, res.rawHeaders[i + 1]!);
  const empty = method === 'HEAD' || [204, 205, 304].includes(status);
  if (empty) res.resume();
  const body = empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>);
  return new Response(body, { status, statusText: res.statusMessage ?? '', headers });
}
