/**
 * `ROCKET_REACT_COMPILER=1` builds the same app with the React Compiler switched on.
 * `turbopack.root` keeps Next.js from treating the repository above as its workspace.
 */
const nextConfig = {
  reactCompiler: process.env.ROCKET_REACT_COMPILER === '1',
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
