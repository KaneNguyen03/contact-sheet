import { describe, expect, it } from "vitest";
import { experimental_readRawConfig } from "wrangler";

const { rawConfig } = experimental_readRawConfig({ config: "wrangler.jsonc" });

describe("wrangler.jsonc", () => {
  it("opens nothing by itself: no account, no address, no real database, nothing remote", () => {
    expect(rawConfig.account_id).toBeUndefined();
    expect(rawConfig.route).toBeUndefined();
    expect(rawConfig.routes).toBeUndefined();
    expect(rawConfig.workers_dev).toBe(false);
    expect(rawConfig.preview_urls).toBe(false);
    expect(rawConfig.vars).toBeUndefined();
    expect(
      rawConfig.d1_databases?.map((database) => database.database_id),
    ).toEqual(["00000000-0000-0000-0000-000000000000"]);
    expect(
      rawConfig.d1_databases?.every(
        (database) => database.preview_database_id === undefined,
      ),
    ).toBe(true);
    expect(JSON.stringify(rawConfig)).not.toMatch(
      /"remote"|"experimental_remote"|"jurisdiction"/,
    );
  });
});
