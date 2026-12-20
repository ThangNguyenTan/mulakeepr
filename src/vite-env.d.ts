/// <reference types="vite/client" />
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_CLOUD_MODE?: string;
  readonly VITE_GMAIL_CLIENT_ID?: string;
  readonly VITE_GMAIL_HINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
