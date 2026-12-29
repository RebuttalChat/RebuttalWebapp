import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cssDir = path.join(__dirname, "dist", "css");
const out = {};

for (const file of fs.readdirSync(cssDir)) {
  if (!file.endsWith(".css")) continue;
  const id = file.slice(0, -4);
  const css = fs.readFileSync(path.join(cssDir, file), "utf8");
  const getVar = (name) => {
    const m = css.match(new RegExp(name + "\\s*:\\s*([^;}\\n]+)"));
    return m ? m[1].trim() : "";
  };
  const bodyFont = css.match(/body\s*\{[^}]*font-family\s*:\s*([^;}\n]+)/);
  out[id] = {
    bg: getVar("--theme-bg"),
    text: getVar("--theme-text"),
    talking: getVar("--theme-talking"),
    rounded: getVar("--theme-rounded") !== "0",
    font: bodyFont ? bodyFont[1].trim() : "",
  };
}

fs.writeFileSync(
  path.join(__dirname, "src", "js", "generated_theme_presets.json"),
  JSON.stringify(out, null, 2) + "\n"
);

