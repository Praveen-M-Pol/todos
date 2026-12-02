/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "owner/repo" whose todos.json the hosted app uses. Set by the deploy workflow. */
  readonly VITE_GITHUB_REPO?: string;
  /** Branch holding todos.json (default "main"). */
  readonly VITE_GITHUB_BRANCH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
