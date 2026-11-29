export function releaseMac(options: {
  distDir: string;
  publish: (args: { files: string[] }) => Promise<unknown>;
}): Promise<void>;
