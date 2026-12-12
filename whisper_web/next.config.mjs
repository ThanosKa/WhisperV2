const config = {
  output: "export",
  distDir: "out",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  reactCompiler: true,
  agentRules: false,
  transpilePackages: ["@whisper/ui"],
};

export default config;
