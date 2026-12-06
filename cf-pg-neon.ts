/**
 * Adaptateur `pg` pour Cloudflare Workers.
 *
 * Workerd interdit de réutiliser une socket (ou un WebSocket) entre deux
 * requêtes. Un pool classique garde donc des clients dont le contexte est
 * déjà annulé, et la requête suivante attend jusqu'au timeout. Ici chaque
 * `connect()` crée un client neuf, détruit à la fin de la transaction ;
 * les lectures simples passent par HTTP, sans session à garder.
 */
import { Client, neon, type NeonQueryFunction } from "@neondatabase/serverless";

type PoolOptions = {
  connectionString: string;
  connectionTimeoutMillis?: number;
  application_name?: string;
};

/** La surface que les appelants attendent d'un client de pool. */
export type WorkerClient = Client & { release: () => void };

export { Client };

export class WorkerPool {
  private readonly connectionString: string;
  private readonly sql: NeonQueryFunction<false, false>;

  constructor(options: PoolOptions) {
    this.connectionString = options.connectionString;
    this.sql = neon(options.connectionString);
  }

  /** Lecture sans transaction : une requête HTTP, rien à rendre au pool. */
  async query(text: string, values?: unknown[]) {
    const rows = await this.sql.query(text, values);
    return { rows, rowCount: rows.length, command: "", fields: [] };
  }

  /** Transaction interactive : un client neuf, fermé au release. */
  async connect(): Promise<WorkerClient> {
    // `release` n'existe pas sur `pg.Client` : c'est la surface du pool, que
    // les appelants utilisent. On la pose ici pour qu'un `client.release()`
    // ferme bien la connexion au lieu de laisser la socket ouverte.
    const client = new Client({ connectionString: this.connectionString }) as WorkerClient;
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