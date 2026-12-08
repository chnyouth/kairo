import type { WorkbenchBridge } from './index';

declare global {
  interface Window {
    workbench?: WorkbenchBridge;
  }
}

export {};
