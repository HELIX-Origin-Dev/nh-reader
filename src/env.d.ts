/// <reference types="vite/client" />
import type { NhDesktopBridge } from '@shared/ipc';

declare global {
  interface Window {
    nh: NhDesktopBridge;
  }
}
