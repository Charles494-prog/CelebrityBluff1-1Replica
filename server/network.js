import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

const isWireless = (name) => existsSync(`/sys/class/net/${name}/wireless`) || /^(wl|wi-?fi|wireless|airport)/i.test(name);
const isVirtual = (name) => /^(docker|br-|virbr|veth|vmnet|vbox|virtual|tun|tap|tailscale|zt|wg|vethernet|podman|lxc)/i.test(name);

function rank({ name, address }) {
  if (address.startsWith('169.254.')) return 4;
  if (isVirtual(name)) return 3;
  return isWireless(name) ? 0 : 1;
}

export function listNetworks(interfaces = networkInterfaces()) {
  return Object.entries(interfaces)
    .flatMap(([name, list]) => list.filter(({ family, internal }) => family === 'IPv4' && !internal).map(({ address, cidr }) => ({ name, address, cidr })))
    .map((network) => {
      const place = rank(network);
      return { ...network, place, kind: ['Wi-Fi', 'Cable', '', 'Virtual', 'No network'][place] };
    })
    .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name));
}

export function subnetOf(cidr) {
  const [address, bits] = cidr.split('/');
  const mask = Number(bits) === 0 ? 0 : (0xffffffff << (32 - Number(bits))) >>> 0;
  const number = address.split('.').reduce((sum, part) => sum * 256 + Number(part), 0);
  const base = (number & mask) >>> 0;
  return `${[24, 16, 8, 0].map((shift) => (base >>> shift) & 255).join('.')}/${bits}`;
}

export const allowCommand = ({ cidr }, port) => `sudo ufw allow from ${subnetOf(cidr)} to any port ${port} proto tcp`;

export function firewallState(file = '/etc/ufw/ufw.conf') {
  try {
    return /^ENABLED=yes/m.test(readFileSync(file, 'utf8')) ? 'on' : 'off';
  } catch {
    return 'unknown';
  }
}
