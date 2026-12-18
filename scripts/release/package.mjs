import fs from "node:fs";
import path from "node:path";
import { ZipArchive } from "archiver";

const ROOT_DIR = process.cwd();
const MODULE_PREFIX = "supa-token-transformation";
const OUTPUT_ZIP = path.join(ROOT_DIR, `${MODULE_PREFIX}.zip`);

/**
 * Bundle a clean free/open release zip archive (excludes tests, src, .scratch, and release tooling).
 * @param {{ outputZip?: string }} [options]
 */
export async function createReleasePackage({ outputZip = OUTPUT_ZIP } = {}) {
  console.log(`${MODULE_PREFIX} | Packaging release archive: ${path.basename(outputZip)}...`);

  if (fs.existsSync(outputZip)) {
    fs.unlinkSync(outputZip);
  }

  const output = fs.createWriteStream(outputZip);
  const archive = new ZipArchive({
    zlib: { level: 9 }
  });

  return new Promise((resolve, reject) => {
    output.on("close", () => {
      const sizeKB = (archive.pointer() / 1024).toFixed(2);
      console.log(`${MODULE_PREFIX} | Package built successfully: ${sizeKB} KB (${archive.pointer()} bytes)`);
      resolve({ outputZip, bytes: archive.pointer() });
    });

    archive.on("error", reject);
    archive.pipe(output);

    archive.file(path.join(ROOT_DIR, "module.json"), { name: `${MODULE_PREFIX}/module.json` });
    archive.file(path.join(ROOT_DIR, "README.md"), { name: `${MODULE_PREFIX}/README.md` });
    archive.file(path.join(ROOT_DIR, "LICENSE.txt"), { name: `${MODULE_PREFIX}/LICENSE.txt` });
    if (fs.existsSync(path.join(ROOT_DIR, "CHANGELOG.md"))) {
      archive.file(path.join(ROOT_DIR, "CHANGELOG.md"), { name: `${MODULE_PREFIX}/CHANGELOG.md` });
    }

    if (fs.existsSync(path.join(ROOT_DIR, "styles"))) {
      archive.directory(path.join(ROOT_DIR, "styles"), `${MODULE_PREFIX}/styles`);
    }
    if (fs.existsSync(path.join(ROOT_DIR, "templates"))) {
      archive.directory(path.join(ROOT_DIR, "templates"), `${MODULE_PREFIX}/templates`);
    }
    if (fs.existsSync(path.join(ROOT_DIR, "packs"))) {
      archive.directory(path.join(ROOT_DIR, "packs"), `${MODULE_PREFIX}/packs`, (entry) => {
        const normalized = entry.name.replace(/\\/g, "/").replace(/\/$/, "");
        if (
          normalized === "LOCK"
          || normalized.endsWith("/LOCK")
          || normalized === "lost"
          || normalized.startsWith("lost/")
          || normalized.endsWith("/lost")
          || normalized.includes("/lost/")
          || normalized.endsWith("/LOG.old")
          || normalized === "LOG.old"
        ) {
          return false;
        }
        return entry;
      });
    }

    archive.file(path.join(ROOT_DIR, "lang", "en.json"), { name: `${MODULE_PREFIX}/lang/en.json` });
    archive.file(path.join(ROOT_DIR, "lang", "pt-BR.json"), { name: `${MODULE_PREFIX}/lang/pt-BR.json` });

    // Scripts (excluding scripts/release/, tests/, src/, .scratch/)
    archive.directory(path.join(ROOT_DIR, "scripts"), `${MODULE_PREFIX}/scripts`, (entry) => {
      const normalized = entry.name.replace(/\\/g, "/").replace(/\/$/, "");
      if (normalized === "release" || normalized.startsWith("release/")) {
        return false;
      }
      return entry;
    });

    archive.finalize();
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([a-zA-Z]:)/, "$1"))) {
  createReleasePackage().catch((err) => {
    console.error(`${MODULE_PREFIX} | Packaging failed:`, err);
    process.exit(1);
  });
}
