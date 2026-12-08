import { BlockList, isIP } from 'node:net';
import { parseHttpUrl } from '../../utils/http-url.js';

const excludedIpv4 = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['224.0.0.0', 3]
]) excludedIpv4.addSubnet(network, prefix);

const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');
const localSuffixes = /(?:^|\.)(localhost|local|localdomain|lan|internal|home|home\.arpa|onion)$/;
const dnsLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function acceptableHost(hostname) {
  if (hostname.startsWith('[')) {
    return globalIpv6.check(hostname.slice(1, -1), 'ipv6');
  }
  if (isIP(hostname) === 4) return !excludedIpv4.check(hostname);
  const name = hostname.replace(/\.$/, '');
  return name.length <= 253 && name.includes('.') && !localSuffixes.test(name)
    && name.split('.').every(label => dnsLabel.test(label));
}

export function readExternalResourceUrl(value) {
  if (typeof value !== 'string' || /\p{Cc}/u.test(value)) return undefined;
  const url = value.trim();
  if ([...url].length > 2048) return undefined;
  const parsed = parseHttpUrl(url);
  return parsed && acceptableHost(parsed.hostname) ? url : undefined;
}

function text(max, optional = true) {
  return value => {
    if (value === null && optional) return null;
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    return trimmed && [...trimmed].length <= max ? trimmed : undefined;
  };
}

const fields = {
  title: text(240, false),
  description: text(8000),
  externalUrl: readExternalResourceUrl,
  attribution: text(8000),
  rightsDeclaration: text(8000),
  resourceRole: value => ['main_alternative', 'supplementary'].includes(value) ? value : undefined,
  languageNote: text(120),
  editionNote: text(160)
};

export function readResourceInput(body, creating = false, { pdf = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const names = Object.keys(body);
  if (!names.length) return null;
  const input = {};
  for (const name of names) {
    if (!Object.hasOwn(fields, name) || (pdf && name === 'externalUrl')) return null;
    const value = fields[name](body[name]);
    if (value === undefined) return null;
    input[name] = value;
  }
  if (creating) {
    if (!input.title || (pdf ? !input.attribution || !input.rightsDeclaration : !input.externalUrl)) return null;
    input.resourceRole ??= 'main_alternative';
  }
  return input;
}
