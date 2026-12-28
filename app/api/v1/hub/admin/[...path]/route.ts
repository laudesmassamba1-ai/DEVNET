import { openDoor } from "@/lib/hub/door";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Context = { params: Promise<{ path: string[] }> };

const handle = async (request: Request, context: Context): Promise<Response> => openDoor(request, (await context.params).path);

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
