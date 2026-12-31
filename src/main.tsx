import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Strip browser/web UX giveaways so the game behaves like a native application
const isNativeAndroid = Boolean(
  (window as unknown as { NativeApp?: { isNativeAndroid?: () => boolean } }).NativeApp?.isNativeAndroid?.()
);

window.addEventListener('contextmenu', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
    e.preventDefault();
  }
});

window.addEventListener('dragstart', (e) => {
  e.preventDefault();
});

window.addEventListener('selectstart', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
    e.preventDefault();
  }
});

window.addEventListener('gesturestart', (e) => {
  e.preventDefault();
});

if (isNativeAndroid) {
  (window as unknown as { NativeApp?: { setImmersiveFullscreen?: () => void } }).NativeApp?.setImmersiveFullscreen?.();
} else if (window.matchMedia?.('(pointer: coarse)').matches) {
  const requestMobileImmersive = () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement
          .requestFullscreen()
          .then(() => {
            const orient = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
            orient?.lock?.('landscape').catch(() => {});
          })
          .catch(() => {});
      }
    } catch {
      // Optional on iOS Safari
    }
    window.removeEventListener('pointerdown', requestMobileImmersive);
  };
  window.addEventListener('pointerdown', requestMobileImmersive, { passive: true, once: true });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

if (!isNativeAndroid && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}
