// oxlint-disable-next-line typescript/consistent-type-definitions -- merges into Vite's global ImportMetaEnv, which a type alias cannot
interface ImportMetaEnv {
  readonly MAIN_VITE_ERROR_REPORTS_DSN?: string;
}

// oxlint-disable-next-line typescript/consistent-type-definitions -- merges into the global ImportMeta
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
