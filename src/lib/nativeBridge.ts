import { isNativePlatform } from './youtubeClient';

export type NativeMediaAction = 'play' | 'pause' | 'next' | 'previous' | 'stop';

export interface NativeGoogleSignInResult {
  ok: boolean;
  idToken?: string;
  email?: string;
  displayName?: string;
  statusCode?: number | string;
  sha1?: string;
  packageName?: string;
  message?: string;
}

interface MediaControlsPluginInterface {
  updateState(opts: { title: string; artist: string; isPlaying: boolean }): Promise<void>;
  stop(): Promise<void>;
  addListener(
    eventName: 'mediaAction',
    listener: (data: { action?: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

interface NativeGoogleAuthPluginInterface {
  signIn(opts: { serverClientId: string }): Promise<NativeGoogleSignInResult>;
  signOut(opts: { serverClientId: string }): Promise<void>;
  getAppIdentity(): Promise<{ packageName: string; sha1: string }>;
}

interface CapacitorPluginsWindow extends Window {
  Capacitor?: {
    Plugins?: {
      MediaControls?: MediaControlsPluginInterface;
      NativeGoogleAuth?: NativeGoogleAuthPluginInterface;
    };
  };
}

function getMediaControls(): MediaControlsPluginInterface | null {
  if (!isNativePlatform() || typeof window === 'undefined') return null;
  return (window as CapacitorPluginsWindow).Capacitor?.Plugins?.MediaControls ?? null;
}

function getNativeGoogleAuth(): NativeGoogleAuthPluginInterface | null {
  if (!isNativePlatform() || typeof window === 'undefined') return null;
  return (window as CapacitorPluginsWindow).Capacitor?.Plugins?.NativeGoogleAuth ?? null;
}

export async function updateMediaNotification(opts: {
  title: string;
  artist: string;
  isPlaying: boolean;
}): Promise<void> {
  const plugin = getMediaControls();
  if (!plugin) return;
  try {
    await plugin.updateState(opts);
  } catch {
    // Non-fatal if OS restricts background notification start
  }
}

export async function stopMediaNotification(): Promise<void> {
  const plugin = getMediaControls();
  if (!plugin) return;
  try {
    await plugin.stop();
  } catch {
    // Ignore cleanup errors
  }
}

export function subscribeNativeMediaActions(
  handler: (action: NativeMediaAction) => void
): () => void {
  const plugin = getMediaControls();
  if (!plugin || typeof plugin.addListener !== 'function') {
    return () => undefined;
  }

  let removed = false;
  let removeHandle: (() => Promise<void>) | null = null;

  plugin
    .addListener('mediaAction', (data) => {
      const act = data?.action;
      if (act === 'play' || act === 'pause' || act === 'next' || act === 'previous' || act === 'stop') {
        handler(act);
      }
    })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        removeHandle = handle.remove;
      }
    })
    .catch(() => undefined);

  return () => {
    removed = true;
    if (removeHandle) {
      void removeHandle();
    }
  };
}

export async function nativeGoogleSignIn(
  serverClientId: string
): Promise<NativeGoogleSignInResult> {
  const plugin = getNativeGoogleAuth();
  if (!plugin) {
    return {
      ok: false,
      statusCode: 'PLUGIN_UNAVAILABLE',
    };
  }
  return plugin.signIn({ serverClientId });
}

export async function nativeGoogleSignOut(serverClientId: string): Promise<void> {
  const plugin = getNativeGoogleAuth();
  if (!plugin) return;
  try {
    await plugin.signOut({ serverClientId });
  } catch {
    // Ignore sign-out errors
  }
}
