import {
  Room,
  RoomEvent,
  Track,
  type Track as LiveKitTrack,
} from "livekit-client";
import type {
  ConnectSessionAudio,
  LiveKitTokenRequest,
  LiveKitTokenResponse,
} from "@/lib/contracts/livekit";

export const connectSessionAudio: ConnectSessionAudio = async (args) => {
  if (args.role === "host" && (!args.localTrack || args.localTrack.kind !== "audio")) {
    throw new Error("El DJ necesita el track de audio master para emitir.");
  }
  if (args.role === "listener" && !args.audioElement) {
    throw new Error("El oyente necesita un elemento de audio para escuchar.");
  }

  const tokenRequest: LiveKitTokenRequest = {
    sessionId: args.sessionId,
    role: args.role,
    ...(args.guestId ? { guestId: args.guestId } : {}),
  };
  const response = await fetch("/api/livekit/token", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tokenRequest),
  });

  let tokenData: LiveKitTokenResponse;
  try {
    tokenData = (await response.json()) as LiveKitTokenResponse;
  } catch {
    throw new Error("El servidor devolvió una respuesta inválida para LiveKit.");
  }
  if (!response.ok) {
    const message = "error" in (tokenData as object)
      ? String((tokenData as unknown as { error: unknown }).error)
      : `No se pudo obtener el token de LiveKit (${response.status}).`;
    throw new Error(message);
  }
  if (!tokenData.token || !tokenData.serverUrl) {
    throw new Error("La respuesta de LiveKit no incluye el token y la URL del servidor.");
  }

  const room = new Room();
  const audioElement = args.audioElement;
  const onTrackSubscribed = (track: LiveKitTrack) => {
    if (args.role !== "listener" || track.kind !== Track.Kind.Audio || !audioElement) return;
    track.attach(audioElement);
    void audioElement.play().catch(() => {
      // The listener can press play on the already-attached element if autoplay is blocked.
    });
  };
  if (args.role === "listener") {
    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed);
  }

  try {
    await room.connect(tokenData.serverUrl, tokenData.token);
    if (args.role === "host") {
      await room.localParticipant.publishTrack(args.localTrack!, {
        name: "master",
        audioBitrate: 96_000,
      });
    }
  } catch (error) {
    room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
    await room.disconnect();
    throw error;
  }

  return {
    disconnect: () => {
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed);
      void room.disconnect();
    },
  };
};
