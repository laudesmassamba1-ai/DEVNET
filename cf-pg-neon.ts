/**
 * Adaptateur `pg` pour Cloudflare Workers.
 *
 * Workerd interdit de réutiliser une socket entre deux requêtes. Ici chaque
 * `connect()` crée un client neuf, fermé à la fin de la transaction, et chaque
 * lecture simple ouvre puis ferme son client. Cloudflare Hyperdrive garde le
 * vrai regroupement de connexions vers PostgreSQL.
 *
 * Le pilote HTTP Neon ne sait parler qu'à Neon. La base DevNet est un
 * PostgreSQL ordinaire (Systalink) : on garde donc `pg`, dont les sockets
 * passent par Hyperdrive.
 */
import { Client, type ClientConfig } from "pg";
import { env } from "cloudflare:workers";

type PoolOptions = {
  connectionString: string;
  connectionTimeoutMillis?: number;
  application_name?: string;
};

/** La surface que les appelants attendent d'un client de pool. */
export type WorkerClient = Client & { release: () => void };

export { Client };

type HyperdriveEnv = {
  HYPERDRIVE?: { connectionString?: string };
};

function clientConfig(options: PoolOptions): ClientConfig {
  const hyperdrive = (env as unknown as HyperdriveEnv).HYPERDRIVE;
  const useHyperdrive =
    Boolean(hyperdrive?.connectionString) && options.application_name !== "devnet-web-standby";
  const connectionString = useHyperdrive
    ? hyperdrive!.connectionString!
    : options.connectionString;
  return {
    connectionString,
    connectionTimeoutMillis: options.connectionTimeoutMillis,
    application_name: options.application_name,
    query_timeout: 15_000,
    ...(useHyperdrive ? {} : { ssl: { rejectUnauthorized: false } }),
  };
}

export class WorkerPool {
  constructor(private readonly options: PoolOptions) {}

  /** Lecture sans transaction : un client neuf, refermé aussitôt. */
  async query(text: string, values?: unknown[]) {
    const client = new Client(clientConfig(this.options));
    await client.connect();
    try {
      return await client.query(text, values);
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  /** Transaction interactive : un client neuf, fermé au release. */
  async connect(): Promise<WorkerClient> {
    const client = new Client(clientConfig(this.options)) as WorkerClient;
    await client.connect();
    const end = client.end.bind(client);
    client.release = () => {
      void end().catch(() => undefined);
    };
    return client;
  }

  /** Le pool applicatif s'abonne aux erreurs ; sans socket partagé, rien à écouter. */
  on(): this {
    return this;
  }

  async end(): Promise<void> {}
}

export { WorkerPool as Pool };
