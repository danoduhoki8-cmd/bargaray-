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

interface ListenerHandle {
  remove?: () => void | Promise<void>;
}

interface MediaControlsPluginInterface {
  updateState?: (opts: {
    title: string;
    artist: string;
    isPlaying: boolean;
    artworkUrl?: string;
    positionMs?: number;
    durationMs?: number;
  }) => unknown;
  stop?: () => unknown;
  addListener?: (
    eventName: 'mediaAction',
    listener: (data: { action?: string }) => void
  ) => ListenerHandle | Promise<ListenerHandle> | unknown;
}

interface NativeGoogleAuthPluginInterface {
  signIn?: (opts: { serverClientId: string }) => Promise<NativeGoogleSignInResult>;
  signOut?: (opts: { serverClientId: string }) => Promise<void>;
  getAppIdentity?: () => Promise<{ packageName: string; sha1: string }>;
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
  try {
    if (!isNativePlatform() || typeof window === 'undefined') return null;
    return (window as CapacitorPluginsWindow).Capacitor?.Plugins?.MediaControls ?? null;
  } catch {
    return null;
  }
}

function getNativeGoogleAuth(): NativeGoogleAuthPluginInterface | null {
  try {
    if (!isNativePlatform() || typeof window === 'undefined') return null;
    return (window as CapacitorPluginsWindow).Capacitor?.Plugins?.NativeGoogleAuth ?? null;
  } catch {
    return null;
  }
}

export async function updateMediaNotification(opts: {
  title: string;
  artist: string;
  isPlaying: boolean;
  artworkUrl?: string;
  positionMs?: number;
  durationMs?: number;
}): Promise<void> {
  const plugin = getMediaControls();
  if (!plugin || typeof plugin.updateState !== 'function') return;
  try {
    await Promise.resolve(plugin.updateState(opts));
  } catch {
    // Non-fatal if OS restricts background notification start
  }
}

export async function stopMediaNotification(): Promise<void> {
  const plugin = getMediaControls();
  if (!plugin || typeof plugin.stop !== 'function') return;
  try {
    await Promise.resolve(plugin.stop());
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
  let removeFn: (() => void | Promise<void>) | null = null;

  try {
    const maybeHandle = plugin.addListener('mediaAction', (data) => {
      try {
        const act = data?.action;
        if (act === 'play' || act === 'pause' || act === 'next' || act === 'previous' || act === 'stop') {
          handler(act);
        }
      } catch {
        // Never crash app from a native event callback
      }
    });

    if (maybeHandle && typeof (maybeHandle as Promise<ListenerHandle>).then === 'function') {
      (maybeHandle as Promise<ListenerHandle>)
        .then((resolved) => {
          if (resolved && typeof resolved.remove === 'function') {
            if (removed) {
              void Promise.resolve(resolved.remove()).catch(() => undefined);
            } else {
              removeFn = resolved.remove.bind(resolved);
            }
          }
        })
        .catch(() => undefined);
    } else if (maybeHandle && typeof (maybeHandle as ListenerHandle).remove === 'function') {
      removeFn = (maybeHandle as ListenerHandle).remove!.bind(maybeHandle);
    }
  } catch {
    return () => undefined;
  }

  return () => {
    removed = true;
    if (removeFn) {
      try {
        void Promise.resolve(removeFn()).catch(() => undefined);
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

export async function nativeGoogleSignIn(
  serverClientId: string
): Promise<NativeGoogleSignInResult> {
  const plugin = getNativeGoogleAuth();
  if (!plugin || typeof plugin.signIn !== 'function') {
    return {
      ok: false,
      statusCode: 'PLUGIN_UNAVAILABLE',
    };
  }
  return plugin.signIn({ serverClientId });
}

export async function nativeGoogleSignOut(serverClientId: string): Promise<void> {
  const plugin = getNativeGoogleAuth();
  if (!plugin || typeof plugin.signOut !== 'function') return;
  try {
    await Promise.resolve(plugin.signOut({ serverClientId }));
  } catch {
    // Ignore sign-out errors
  }
}
