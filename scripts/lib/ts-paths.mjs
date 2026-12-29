/**
 * Lets Node run the app's TypeScript modules as they are, for scripts that share code with the app
 * (scripts/digest-takes.mts): Node strips the types itself, and this resolves what the bundler would, "@/..." to
 * src/ (tsconfig.json's paths) and imports without an extension to their .ts or .tsx file.
 *
 *   node --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./scripts/lib/ts-paths.mjs scripts/<name>.mts
 *
 * (react-server makes "server-only" importable, as it is on the server.) Only type-only TypeScript works: no
 * enums, namespaces or parameter properties, which the app doesn't use.
 */
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = fileURLToPath(new URL("../../src/", import.meta.url));
const EXTENSIONS = [".ts", ".tsx", ".mts", "/index.ts", "/index.tsx"];

/** The file a path without its extension names, if there is one. */
function withExtension(path) {
  if (existsSync(path) && statSync(path).isFile()) return path;
  return EXTENSIONS.map((ext) => path + ext).find((p) => existsSync(p));
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const fromTs = context.parentURL && /\.m?tsx?$/.test(context.parentURL);
    let path;
    if (specifier.startsWith("@/")) path = withExtension(SRC + specifier.slice(2));
    else if (fromTs && /^\.\.?\//.test(specifier))
      path = withExtension(fileURLToPath(new URL(specifier, context.parentURL)));
    return path ? nextResolve(pathToFileURL(path).href, context) : nextResolve(specifier, context);
  },
});
