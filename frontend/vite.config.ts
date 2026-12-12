import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { resolveApiBaseUrl } from "./src/services/api-config";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const apiBaseUrl = resolveApiBaseUrl(
    env.VITE_API_BASE_URL,
    command === "serve" && mode === "development",
  );

  return {
    plugins: [react(), tailwindcss()],
    server: { host: "localhost", port: 5173, strictPort: true },
    define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify(apiBaseUrl) },
  };
});
