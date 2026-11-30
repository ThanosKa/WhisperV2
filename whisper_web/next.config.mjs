const nextConfig = {
  reactStrictMode: true,
  reactCompiler: true,
  output: "export",
  distDir: "out",
  trailingSlash: true,

  images: { unoptimized: true },

  agentRules: false,
};

export default nextConfig;
