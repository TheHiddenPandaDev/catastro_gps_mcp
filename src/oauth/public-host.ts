import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const RESERVED_IPV4: ReadonlyArray<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
];
const GLOBAL_IPV6: [string, number] = ["2000::", 3];
const RESERVED_IPV6: ReadonlyArray<[string, number]> = [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
];

const reserved = new BlockList();
const globalIpv6 = new BlockList();
for (const [network, prefix] of RESERVED_IPV4) reserved.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of RESERVED_IPV6) reserved.addSubnet(network, prefix, "ipv6");
globalIpv6.addSubnet(...GLOBAL_IPV6, "ipv6");

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !reserved.check(address, "ipv4");
  return version === 6 && globalIpv6.check(address, "ipv6") && !reserved.check(address, "ipv6");
}

export async function resolvesToPublicHost(hostname: string): Promise<boolean> {
  if (!hostname.includes(".") || isIP(hostname)) return false;
  try {
    const addresses = await lookup(hostname, { all: true });
    return addresses.length > 0 && addresses.every(({ address }) => isPublicAddress(address));
  } catch {
    return false;
  }
}
