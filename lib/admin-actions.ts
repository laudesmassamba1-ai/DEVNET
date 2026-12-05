/**
 * Actions d'administration réutilisées par la console, l'API et le MCP.
 *
 * Une seule implémentation pour les gestes irréversibles : si la règle
 * « dernier administrateur » ou « pseudo exact » change, elle change ici et
 * partout à la fois. Les routes ajoutent seulement leur authentification et
 * leur limitation de débit.
 */
import { writeAudit } from "@/lib/admin-audit";
import { recordSecurityEvent } from "@/lib/security/events";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";
import { withUser } from "@/platform/infrastructure/postgres/with-user";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ActionResult<T> =
  | { ok: true; value: T }
  | { ok: false; status: 400 | 404 | 409 | 503; error: string };

export async function setAdminRole(
  actorId: string,
  targetId: string,
  grant: boolean,
  via: "console" | "api" | "mcp" = "console",
): Promise<ActionResult<{ id: string; pseudo: string; is_admin: boolean }>> {
  if (!UUID.test(targetId)) {
    return { ok: false, status: 400, error: "compte invalide" };
  }
  if (!grant && targetId === actorId) {
    return {
      ok: false,
      status: 409,
      error: "retire le rôle à quelqu'un d'autre — pas à toi-même",
    };
  }

  try {
    const result = await withUser(actorId, async (query) => {
      if (!grant) {
        const [count] = await query<{ admins: number }>(
          "select count(*)::int as admins from public.users where is_admin",
        );
        if ((count?.admins ?? 0) <= 1) {
          return { ok: false as const, error: "il doit rester au moins un administrateur" };
        }
      }

      const rows = await query<{ id: string; pseudo: string; is_admin: boolean }>(
        `update public.users
            set is_admin = $2
          where id = $1
          returning id::text as id, pseudo, is_admin`,
        [targetId, grant],
      );
      if (rows.length === 0) {
        return { ok: false as const, error: "compte introuvable ou écriture refusée" };
      }
      return { ok: true as const, account: rows[0] };
    });

    if (!result.ok) return { ok: false, status: 409, error: result.error };

    await writeAudit({
      actorId,
      action: grant ? "connect.admin.grant" : "connect.admin.revoke",
      targetType: "user",
      targetId,
      details: { pseudo: result.account.pseudo, via },
    });

    return { ok: true, value: result.account };
  } catch {
    return { ok: false, status: 503, error: "changement de rôle impossible" };
  }
}

export async function deleteAccount(
  actorId: string,
  targetId: string,
  confirmPseudo: string,
  via: "console" | "api" | "mcp" = "console",
): Promise<ActionResult<{ deleted: string; audit: "written" | "failed" }>> {
  if (!UUID.test(targetId)) {
    return { ok: false, status: 400, error: "compte invalide" };
  }
  if (targetId === actorId) {
    return {
      ok: false,
      status: 409,
      error: "tu ne peux pas supprimer ton propre compte depuis la tour",
    };
  }

  const pool = getPostgresPool();
  try {
    const target = await pool.query<{ pseudo: string; prenom: string; is_admin: boolean }>(
      "select pseudo, prenom, is_admin from public.users where id = $1 limit 1",
      [targetId],
    );
    const account = target.rows[0];
    if (!account) return { ok: false, status: 404, error: "compte introuvable" };

    if (confirmPseudo.trim() !== account.pseudo) {
      return {
        ok: false,
        status: 400,
        error: `saisis le pseudo exact (${account.pseudo}) pour confirmer`,
      };
    }

    if (account.is_admin) {
      const admins = await pool.query<{ n: number }>(
        "select count(*)::int as n from public.users where is_admin",
      );
      if ((admins.rows[0]?.n ?? 0) <= 1) {
        return { ok: false, status: 409, error: "il doit rester au moins un administrateur" };
      }
    }

    const deleted = await pool.query("delete from auth.users where id = $1 returning id", [
      targetId,
    ]);
    if (deleted.rowCount === 0) {
      await pool.query("delete from public.users where id = $1", [targetId]);
    }

    const audit = await writeAudit({
      actorId,
      action: "connect.account.delete",
      targetType: "user",
      targetId,
      details: { pseudo: account.pseudo, prenom: account.prenom, via },
    });
    await recordSecurityEvent({
      kind: "admin.account.deleted",
      severity: "warning",
      actorId,
      subject: `suppression du compte @${account.pseudo}`,
      details: { targetId },
    }).catch(() => undefined);

    return {
      ok: true,
      value: { deleted: account.pseudo, audit: audit.ok ? "written" : "failed" },
    };
  } catch (error) {
    const code = (error as { code?: string }).code;
    console.error("[admin] suppression impossible", code ?? error);
    return {
      ok: false,
      status: 503,
      error:
        code === "23503"
          ? "des données liées empêchent la suppression de ce compte"
          : "suppression impossible",
    };
  }
}
