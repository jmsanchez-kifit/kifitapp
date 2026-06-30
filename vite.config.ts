import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // React core — cambia poco, ideal para caché largo
          react: ["react", "react-dom", "react-router-dom"],
          // Supabase
          supabase: ["@supabase/supabase-js"],
          // UI — radix + shadcn
          ui: [
            "@radix-ui/react-dialog",
            "@radix-ui/react-collapsible",
            "@radix-ui/react-popover",
            "@radix-ui/react-slider",
            "@radix-ui/react-tooltip",
            "lucide-react",
          ],
          // Gráficos (pesado, lazy loading natural)
          charts: ["recharts"],
          // Exports Excel/PDF (muy pesados, solo se usan en admin)
          exports: ["exceljs", "xlsx", "html2canvas", "jspdf"],
          // Query & forms
          data: ["@tanstack/react-query", "react-hook-form", "zod"],
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
}));
