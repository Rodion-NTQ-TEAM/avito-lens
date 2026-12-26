import { build } from "vite";
await build();
for (const name of ["content", "worker"]) {
  await build({
    publicDir: false,
    define: { "process.env.NODE_ENV": '"production"' },
    build: {
      emptyOutDir: false,
      lib: {
        entry: "src/" + name + ".ts",
        formats: ["iife"],
        name,
        fileName: () => name + ".js",
      },
    },
  });
}
