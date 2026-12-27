import { api } from "@/lib/api/client";
import { isDemoMode } from "@/lib/backend";

/** Un refus écrit par la base se lit tel quel ; une panne, non. */
export function plainError(message: string | null | undefined, fallback: string): string {
  if (!message || message.length > 90 || /[_"]|constraint|permission|relation|requête|function|violates/i.test(message)) return fallback;
  return message.charAt(0).toUpperCase() + message.slice(1);
}

/** Appelle une fonction de la base et rend sa valeur. */
export async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<{ data: T | null; error: string | null }> {
  if (isDemoMode()) {
    const { demoCall } = await import("@/lib/demo/functions");
    return demoCall<T>(name, args);
  }
  const { data, error } = await api.rpc(name, args);
  if (error) return { data: null, error: error.message };
  const rows = data as unknown as { value: T }[] | null;
  return { data: rows?.[0]?.value ?? null, error: null };
}
