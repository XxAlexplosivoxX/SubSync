import { AccessToken } from "livekit-server-sdk";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  LiveKitTokenRequest,
  LiveKitTokenResponse,
} from "@/lib/contracts/livekit";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export async function POST(request: Request): Promise<Response> {
  let body: LiveKitTokenRequest;
  try {
    body = (await request.json()) as LiveKitTokenRequest;
  } catch {
    return jsonError(400, "El cuerpo debe ser JSON válido.");
  }

  if (
    !body ||
    typeof body.sessionId !== "string" ||
    !UUID_RE.test(body.sessionId) ||
    (body.role !== "host" && body.role !== "listener")
  ) {
    return jsonError(400, "La sesión o el rol no son válidos.");
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (body.role === "host" && !user) {
    return jsonError(401, "Inicia sesión para emitir audio.");
  }

  if (body.role === "listener" && !user && (typeof body.guestId !== "string" || !UUID_RE.test(body.guestId))) {
    return jsonError(400, "El oyente anónimo necesita un guestId UUID.");
  }

  const { data: session, error: sessionError } = await supabase
    .from("sessions")
    .select("id, host_id, status")
    .eq("id", body.sessionId)
    .maybeSingle();

  if (sessionError) {
    console.error("No se pudo consultar la sesión para emitir audio.", sessionError);
    return jsonError(500, "No se pudo consultar la sesión.");
  }
  if (!session) return jsonError(404, "La sesión no existe.");
  if (body.role === "host" && session.host_id !== user?.id) {
    return jsonError(403, "Solo el DJ puede emitir esta sesión.");
  }
  if (session.status !== "live") return jsonError(409, "La sesión ya terminó.");

  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const serverUrl = process.env.LIVEKIT_URL;
  if (!apiKey || !apiSecret || !serverUrl) {
    console.error("Faltan las variables del servidor LiveKit.");
    return jsonError(500, "La emisión no está configurada.");
  }

  const identity = body.role === "host"
    ? `host:${user!.id}`
    : user
      ? `user:${user.id}`
      : `guest:${body.guestId}`;

  try {
    const token = new AccessToken(apiKey, apiSecret, { identity, ttl: "4h" });
    token.addGrant({
      room: session.id,
      roomJoin: true,
      canPublish: body.role === "host",
      canSubscribe: body.role === "listener",
      canPublishData: false,
    });
    const response: LiveKitTokenResponse = {
      token: await token.toJwt(),
      serverUrl,
      identity,
    };
    return Response.json(response);
  } catch (error) {
    console.error("No se pudo firmar el token de LiveKit.", error);
    return jsonError(500, "No se pudo preparar la emisión.");
  }
}
