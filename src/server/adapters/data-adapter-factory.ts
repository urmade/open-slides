import "server-only";

import type { DataAdapter, DataAdapterName } from "@/server/adapters/data-adapter";
import {
  LocalJsonDatabaseAdapter,
  type LocalJsonDatabaseOptions,
} from "@/server/adapters/local/local-json-database";

const SUPABASE_RUNTIME_VARIABLES = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"] as const;

type SupabaseRuntimeVariable = (typeof SUPABASE_RUNTIME_VARIABLES)[number];
type AdapterEnvironment = Partial<Record<SupabaseRuntimeVariable | "DATA_ADAPTER", string>>;

export class DataAdapterConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DataAdapterConfigurationError";
  }
}

export type CreateDataAdapterOptions = {
  adapterName?: string;
  environment?: AdapterEnvironment;
  localDatabase?: LocalJsonDatabaseOptions;
};

function normalizedAdapterName(value: string | undefined): string {
  return value?.trim().toLowerCase() || "local";
}

export function resolveDataAdapterName(value?: string): DataAdapterName {
  const adapterName = normalizedAdapterName(value);
  if (adapterName === "local" || adapterName === "supabase") {
    return adapterName;
  }
  throw new DataAdapterConfigurationError(
    `Unsupported DATA_ADAPTER "${adapterName}". Expected "local" or "supabase".`,
  );
}

export function createDataAdapter(options: CreateDataAdapterOptions = {}): DataAdapter {
  const environment = options.environment ?? process.env;
  const adapterName = resolveDataAdapterName(options.adapterName ?? environment.DATA_ADAPTER);

  if (adapterName === "local") {
    return new LocalJsonDatabaseAdapter(options.localDatabase);
  }

  const missingVariables = SUPABASE_RUNTIME_VARIABLES.filter(
    (variable) => !environment[variable]?.trim(),
  );
  const configurationGuidance =
    missingVariables.length === 0
      ? ""
      : ` Missing server-only configuration: ${missingVariables.join(", ")}.`;

  throw new DataAdapterConfigurationError(
    "DATA_ADAPTER=supabase is not runnable yet. The schema and compile-checked query mapping " +
      "are groundwork only; implement the Supabase DataAdapter before activation." +
      configurationGuidance +
      " Keep DATA_ADAPTER=local until that implementation exists.",
  );
}
