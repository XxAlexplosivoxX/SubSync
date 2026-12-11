/** FROZEN. Workstreams do not edit src/lib/contracts. */

export type LiveKitRole = "host" | "listener";

export interface LiveKitTokenRequest {
  sessionId: string;
  role: LiveKitRole;
  /** Required for a listener who is not signed in. UUID stored in sessionStorage. */
  guestId?: string;
}

export interface LiveKitTokenResponse {
  token: string;
  serverUrl: string;
  identity: string;
}

export interface ConnectSessionAudioArgs {
  sessionId: string;
  role: LiveKitRole;
  guestId?: string;
  /** Host only. The Web Audio master track. */
  localTrack?: MediaStreamTrack;
  /** Listener only. Element that should play the remote mix. */
  audioElement?: HTMLAudioElement;
}

export interface SessionAudioConnection {
  disconnect: () => void;
}

/**
 * Implemented by workstream 04 in src/lib/livekit/connect.ts.
 * Host publishes localTrack and does not subscribe.
 * Listener subscribes and attaches the remote audio track to audioElement.
 */
export type ConnectSessionAudio = (args: ConnectSessionAudioArgs) => Promise<SessionAudioConnection>;
