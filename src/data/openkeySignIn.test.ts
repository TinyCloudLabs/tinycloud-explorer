import { beforeEach, describe, expect, it, vi } from "vitest";
import { classifyExplorerFailure } from "./explorerErrors";
import { RealExplorerDataSource } from "./realExplorerDataSource";

const address = "0x1111111111111111111111111111111111111111";
const space = (name: string) => `tinycloud:pkh:eip155:1:${address}:${name}`;

const recap = vi.hoisted(() => {
  const siwe = (resources: Array<[string, string]>) => {
    const att = Object.fromEntries(
      resources.map(([resource, action]) => [resource, { [action]: [] }]),
    );
    const payload = btoa(JSON.stringify({ att }))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    return `example.test wants you to sign in with your Ethereum account:\n0x1\n\nResources:\n- urn:recap:${payload}`;
  };
  return { siwe };
});

const openkeyCalls = vi.hoisted(() => ({
  authorize: [] as unknown[],
  signMessage: [] as unknown[],
  failWith: null as unknown,
  dropResources: [] as string[],
}));
const sdkConfigs = vi.hoisted(() => [] as Array<Record<string, any>>);

// Stands in for the SDK's sign-in: with an `openkey` client configured it asks that client's
// `authorizeTinyCloud` and stops there (no session), so the tests exercise only the sign-in step.
vi.mock("@tinycloud/web-sdk", () => ({
  TinyCloudWeb: class {
    constructor(readonly config: Record<string, any>) {
      sdkConfigs.push(config);
    }
    async signIn() {
      await this.config.openkey.client.authorizeTinyCloud({
        protocolVersion: 1,
        siwe: requestedSiwe(),
      });
    }
    session() {
      return undefined;
    }
  },
}));

function requestedSiwe() {
  return recap.siwe([
    [`${space("applications")}/kv/`, "tinycloud.kv/get"],
    [`${space("applications")}/sql/default`, "tinycloud.sql/read"],
    [`${space("secrets")}/kv/vault/secrets`, "tinycloud.kv/get"],
    [`${space("secrets")}/kv/variables`, "tinycloud.kv/get"],
  ]);
}

function fakeOpenKey() {
  return {
    async authorizeTinyCloud(request: { siwe: string }) {
      openkeyCalls.authorize.push(request);
      if (openkeyCalls.failWith) throw openkeyCalls.failWith;
      const approved = recap.siwe(
        [
          [`${space("applications")}/kv/`, "tinycloud.kv/get"],
          [`${space("applications")}/sql/default`, "tinycloud.sql/read"],
          [`${space("secrets")}/kv/vault/secrets`, "tinycloud.kv/get"],
          [`${space("secrets")}/kv/variables`, "tinycloud.kv/get"],
        ].filter(
          ([resource]) => !openkeyCalls.dropResources.some((dropped) => resource!.endsWith(dropped)),
        ) as Array<[string, string]>,
      );
      return {
        protocolVersion: 1,
        address,
        signature: "0xsigned",
        signedMessage: approved,
      };
    },
    async signMessage(request: unknown) {
      openkeyCalls.signMessage.push(request);
      return { signature: "0xlegacy" };
    },
  };
}

async function connect() {
  const openkey = fakeOpenKey();
  const source = new RealExplorerDataSource({
    openKeyHost: "https://openkey.invalid",
    tinycloudHost: "https://node.invalid",
    createOpenKey: () => openkey as never,
    connectOpenKey: async () => ({ address, keyId: "key-1", keyType: "MANAGED" as const }),
  });
  return { openkey, run: () => source.connect() };
}

beforeEach(() => {
  openkeyCalls.authorize.length = 0;
  openkeyCalls.signMessage.length = 0;
  openkeyCalls.failWith = null;
  openkeyCalls.dropResources = [];
  sdkConfigs.length = 0;
});

describe("Explorer sign-in through OpenKey's versioned authorizeTinyCloud path", () => {
  it("asks authorizeTinyCloud and never the byte-exact signMessage", async () => {
    const { openkey, run } = await connect();
    // The stand-in SDK reports no session after sign-in, so connect ends there.
    await expect(run()).rejects.toMatchObject({ kind: "expired-session" });
    expect(openkeyCalls.authorize).toHaveLength(1);
    expect(openkeyCalls.signMessage).toHaveLength(0);
    expect(sdkConfigs[0]?.openkey.client).toBe(openkey);
  });

  it("gives the SDK an account-only wallet provider that refuses personal_sign", async () => {
    const { run } = await connect();
    await expect(run()).rejects.toBeDefined();
    const provider = sdkConfigs[0]?.provider;
    await expect(provider.request({ method: "eth_accounts" })).resolves.toEqual([address]);
    await expect(
      provider.request({ method: "personal_sign", params: ["0x68656c6c6f", address] }),
    ).rejects.toThrow(/Unsupported method/);
    expect(openkeyCalls.signMessage).toHaveLength(0);
  });

  it("surfaces a declined approval through the existing cancelled-sign-in path", async () => {
    openkeyCalls.failWith = { code: "USER_CANCELLED", message: "User declined the request" };
    const { run } = await connect();
    const error = await run().catch((caught: unknown) => caught);
    expect(classifyExplorerFailure(error)).toBe("cancelled-auth");
  });

  // Draft copy, Monica words it. OpenKey's follow-up (rows marked required/optional) is Linear TC-3092.
  it("refuses an approval the owner narrowed and names what Explorer needs and why", async () => {
    openkeyCalls.dropResources = ["/kv/vault/secrets"];
    const { run } = await connect();
    const error = await run().catch((caught: unknown) => caught);
    expect(classifyExplorerFailure(error)).toBe("narrowed-approval");
    expect((error as Error).message).toBe(
      "Explorer needs these permissions to work: read your stored secrets in their encrypted form, so it can show that they exist (Explorer never decrypts them). Sign in again and keep all permissions.",
    );
  });

  it("names only the permissions the owner removed", async () => {
    openkeyCalls.dropResources = ["/sql/default", "/kv/variables"];
    const { run } = await connect();
    const error = await run().catch((caught: unknown) => caught);
    const message = (error as Error).message;
    expect(message).toContain("read the tables in your applications space");
    expect(message).toContain("read your variables");
    expect(message).not.toContain("encrypted form");
  });
});
