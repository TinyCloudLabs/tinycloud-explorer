// Sign-in through OpenKey's versioned `authorizeTinyCloud` path (web-sdk `config.openkey`).
//
// Two pieces live here:
//  - an address-only EIP-1193 provider: tells the SDK which account is connected and refuses
//    `personal_sign`, so sign-in can never fall back to the byte-exact `signMessage` path;
//  - the narrowing check: on the versioned path the owner can untick permissions and the SDK
//    accepts the narrowed session. Explorer cannot work on one, so a narrowed approval is refused
//    before any session is built, with a message that names what Explorer needs and why.

import { explorerError } from "./explorerErrors";

export interface Eip1193Provider {
  on(event: string, listener: (...args: unknown[]) => void): void;
  removeListener(event: string, listener: (...args: unknown[]) => void): void;
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

export class OpenKeyAddressProvider implements Eip1193Provider {
  constructor(
    private readonly address: string,
    private readonly chainId = "0x1",
  ) {}

  on(): void {}
  removeListener(): void {}

  async request({ method }: { method: string; params?: unknown[] }): Promise<unknown> {
    switch (method) {
      case "eth_accounts":
      case "eth_requestAccounts":
        return [this.address];
      case "eth_chainId":
        return this.chainId;
      case "eth_getBalance":
        return "0x0";
      default:
        throw new Error(`Unsupported method: ${method}`);
    }
  }
}

type Recap = Record<string, Record<string, unknown>>;

function recapOf(siwe: string): Recap {
  const merged: Recap = {};
  let inResources = false;
  for (const line of siwe.split(/\r?\n/)) {
    if (line === "Resources:") {
      inResources = true;
      continue;
    }
    if (!inResources) continue;
    const match = line.match(/^- urn:recap:([A-Za-z0-9_-]+=*)$/);
    if (!match?.[1]) continue;
    const base64 = match[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload: unknown = JSON.parse(
      atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4)),
    );
    if (
      !payload ||
      typeof payload !== "object" ||
      !("att" in payload) ||
      !payload.att ||
      typeof payload.att !== "object"
    ) {
      continue;
    }
    for (const [resource, actions] of Object.entries(payload.att)) {
      if (actions && typeof actions === "object") {
        merged[resource] = { ...merged[resource], ...actions };
      }
    }
  }
  return merged;
}

/** Resources the owner left out: requested in `requestedSiwe` but absent from `approvedSiwe`. */
export function removedResources(requestedSiwe: string, approvedSiwe: string): string[] {
  const requested = recapOf(requestedSiwe);
  const approved = recapOf(approvedSiwe);
  return Object.entries(requested)
    .filter(([resource, actions]) =>
      Object.keys(actions).some((action) => approved[resource]?.[action] === undefined),
    )
    .map(([resource]) => resource);
}

interface Need {
  matches: (space: string, service: string, path: string) => boolean;
  description: string;
}

// Draft copy, Monica words it.
const EXPLORER_NEEDS: readonly Need[] = [
  {
    matches: (space, service) => space === "public" && service === "kv",
    description: "read your public space, so it can show what is in it",
  },
  {
    matches: (space, service) => space === "secrets" && service === "sql",
    description: "read the list of your secrets (names only, never the values), so it can show them",
  },
  {
    matches: (space, service, path) =>
      space === "secrets" && service === "kv" && path.startsWith("vault/secrets"),
    description:
      "read your stored secrets in their encrypted form, so it can show that they exist (Explorer never decrypts them)",
  },
  {
    matches: (space, service, path) =>
      space === "secrets" && service === "kv" && path.startsWith("variables"),
    description: "read your variables, so it can show them",
  },
  {
    matches: (space, service) => space === "secrets" && service === "kv",
    description: "list the entries in your secrets space, so it can show what is there",
  },
  {
    matches: (space, service) => !["public", "secrets", "account"].includes(space) && service === "kv",
    description: "read and change entries in your applications space, so you can browse and edit them",
  },
  {
    matches: (space, service) => !["public", "secrets", "account"].includes(space) && service === "sql",
    description: "read the tables in your applications space, so you can browse and query them",
  },
];

// A recap resource is `<space uri>/<service>[/<path>]`; the path is absent for the whole service.
function parseResource(resource: string): { space: string; service: string; path: string } | null {
  const match = resource.match(/^(?:.*):([^:/]+)\/(kv|sql)(?:\/(.*))?$/);
  if (!match) return null;
  return { space: match[1] ?? "", service: match[2] ?? "", path: match[3] ?? "" };
}

// Draft copy, Monica words it. Tracked with the OpenKey required/optional follow-up, Linear TC-3092.
export function narrowedApprovalMessage(removed: readonly string[]): string {
  // Each removed resource is named by the first (most specific) need that covers it.
  const touched = new Set<Need>();
  for (const resource of removed) {
    const parsed = parseResource(resource);
    const need = parsed
      ? EXPLORER_NEEDS.find((candidate) => candidate.matches(parsed.space, parsed.service, parsed.path))
      : undefined;
    if (need) touched.add(need);
  }
  const shown = touched.size > 0 ? EXPLORER_NEEDS.filter((need) => touched.has(need)) : EXPLORER_NEEDS;
  return `Explorer needs these permissions to work: ${shown
    .map((need) => need.description)
    .join("; ")}. Sign in again and keep all permissions.`;
}

export function refuseNarrowedApproval(
  request: { siwe: string },
  result: { signedMessage: string },
): void {
  const removed = removedResources(request.siwe, result.signedMessage);
  if (removed.length > 0) throw explorerError("narrowed-approval", narrowedApprovalMessage(removed));
}
