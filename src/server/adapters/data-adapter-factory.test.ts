import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";
import {
  createDataAdapter,
  DataAdapterConfigurationError,
  resolveDataAdapterName,
} from "./data-adapter-factory";
import { LocalJsonDatabaseAdapter } from "./local/local-json-database";

const testDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    testDirectories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe("data adapter selection", () => {
  it("keeps local as the default runnable adapter", async () => {
    const dataDir = await mkdtemp(path.join(tmpdir(), "grok-slides-adapter-"));
    testDirectories.push(dataDir);

    const adapter = createDataAdapter({
      environment: {},
      localDatabase: { dataDir, seed: false },
    });

    expect(adapter).toBeInstanceOf(LocalJsonDatabaseAdapter);
    await expect(adapter.listDecks()).resolves.toEqual([]);
  });

  it("recognizes the future Supabase adapter name without claiming it is runnable", () => {
    expect(resolveDataAdapterName(" SUPABASE ")).toBe("supabase");
    expect(() =>
      createDataAdapter({
        adapterName: "supabase",
        environment: {},
      }),
    ).toThrowError(
      expect.objectContaining({
        name: "DataAdapterConfigurationError",
        message: expect.stringMatching(
          /not runnable yet[\s\S]*SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY[\s\S]*DATA_ADAPTER=local/,
        ),
      }),
    );
  });

  it("reports the missing implementation even when future configuration is present", () => {
    expect(() =>
      createDataAdapter({
        adapterName: "supabase",
        environment: {
          SUPABASE_URL: "https://example.supabase.co",
          SUPABASE_SERVICE_ROLE_KEY: "server-only-test-value",
        },
      }),
    ).toThrowError(/implement the Supabase DataAdapter before activation/i);
  });

  it("rejects unknown adapter names", () => {
    expect(() => resolveDataAdapterName("memory")).toThrowError(DataAdapterConfigurationError);
    expect(() => resolveDataAdapterName("memory")).toThrowError(
      'Unsupported DATA_ADAPTER "memory". Expected "local" or "supabase".',
    );
  });
});
