import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar } from '@capacitor/status-bar';

export interface NativeLifecycleHandlers {
  onPause: () => void;
  onResume: () => void;
  onBackButton: () => boolean; // return true if handled in-app, false to minimize/exit
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function initNativeShell(handlers: NativeLifecycleHandlers): Promise<() => void> {
  const cleanups: (() => void)[] = [];

  if (Capacitor.isNativePlatform()) {
    try {
      await ScreenOrientation.lock({ orientation: 'landscape' });
    } catch {
      // Orientation is also locked in AndroidManifest.xml
    }

    try {
      await StatusBar.hide();
    } catch {
      // Fallback handled by fullscreen theme in AndroidManifest.xml
    }

    try {
      await SplashScreen.hide({ fadeOutDuration: 300 });
    } catch {
      // Splash screen already hidden
    }

    try {
      const stateListener = await CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          handlers.onResume();
        } else {
          handlers.onPause();
        }
      });
      cleanups.push(() => {
        void stateListener.remove();
      });
    } catch {
      // Plugin unavailable
    }

    try {
      const backListener = await CapApp.addListener('backButton', () => {
        const handled = handlers.onBackButton();
        if (!handled) {
          void CapApp.minimizeApp();
        }
      });
      cleanups.push(() => {
        void backListener.remove();
      });
    } catch {
      // Plugin unavailable
    }
  }

  // Always prevent accidental browser refresh/overscroll during mobile gameplay
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    // Only warn if active match is underway via visibility check kept lightweight
    if (document.body.dataset.playing === '1') {
      e.preventDefault();
      e.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', onBeforeUnload);
  cleanups.push(() => window.removeEventListener('beforeunload', onBeforeUnload));

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
