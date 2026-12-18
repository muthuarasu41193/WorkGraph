import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const PRINT_TIMEOUT_MS = 30_000;

const standardBrowserPaths = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/microsoft-edge",
];

/** The browser used to print, or null when none is installed. `RESUME_PDF_BROWSER` wins when it points at a file. */
export function findPrintBrowser(): string | null {
  const chosen = process.env.RESUME_PDF_BROWSER;
  if (chosen && existsSync(chosen)) return chosen;
  return standardBrowserPaths.find((candidate) => existsSync(candidate)) ?? null;
}

/** Prints HTML with the same engine as the browser's "Save as PDF". No shell is involved. */
export async function printHtmlToPdf(html: string): Promise<Buffer> {
  const browser = findPrintBrowser();
  if (!browser) throw new Error("No Chrome or Edge found to print with.");
  const dir = await mkdtemp(path.join(tmpdir(), "wg-resume-pdf-"));
  try {
    const input = path.join(dir, "resume.html");
    const output = path.join(dir, "resume.pdf");
    await writeFile(input, html, "utf8");
    await run(
      browser,
      [
        "--headless",
        "--disable-gpu",
        "--no-pdf-header-footer",
        `--user-data-dir=${path.join(dir, "profile")}`,
        `--print-to-pdf=${output}`,
        pathToFileURL(input).href,
      ],
      { timeout: PRINT_TIMEOUT_MS },
    );
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
