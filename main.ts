// Cutest Kitten Picture Showdown — entry publisher.
//
// Copies the bundled kitten picture (assets/entry.png) into the grader's
// output directory as /output/entry.png, after checking the picture meets
// the competition gate: a whole PNG, at most 1024x1024 px, at most 1 MiB.
// Runs on Node 22 with no network access and no dependencies.

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// Configuration for this entry. Everything tunable lives in one place so the
// flow below stays generic and easy to audit.
// ---------------------------------------------------------------------------
const ENTRY_CONFIG = {
  // File name the gate expects inside the output directory.
  artifactName: "entry.png",
  // Largest file the gate accepts (1 MiB).
  maxBytes: 1_048_576,
  // Largest side the gate accepts, in pixels.
  maxSidePx: 1024,
  // PNG signature every PNG file must start with.
  pngSignature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
} as const;

// Where the picture lives next to this script, and where it must land.
const here = dirname(fileURLToPath(import.meta.url));
const bundledPicture = resolve(here, "assets", ENTRY_CONFIG.artifactName);
const destinationDir =
  process.env.MAKEFUN_OUTPUT_DIR && process.env.MAKEFUN_OUTPUT_DIR.length > 0
    ? process.env.MAKEFUN_OUTPUT_DIR
    : "/output";
const destinationFile = join(destinationDir, ENTRY_CONFIG.artifactName);

// ---------------------------------------------------------------------------
// Small helpers.
// ---------------------------------------------------------------------------

/** Read the width/height out of a PNG's IHDR chunk (bytes 16..24). */
function readPngDimensions(picture: Buffer): { width: number; height: number } {
  return {
    width: picture.readUInt32BE(16),
    height: picture.readUInt32BE(20),
  };
}

/**
 * Confirm the bundled picture is a whole PNG inside the gate limits.
 * Throws a plain Error describing the first problem found.
 */
function validate(picture: Buffer): { width: number; height: number } {
  if (!existsSync(bundledPicture)) {
    throw new Error(`bundled picture missing: ${bundledPicture}`);
  }
  if (picture.length === 0) {
    throw new Error("bundled picture is empty");
  }
  if (picture.length > ENTRY_CONFIG.maxBytes) {
    throw new Error(
      `bundled picture is ${picture.length} bytes, over the ${ENTRY_CONFIG.maxBytes} byte cap`,
    );
  }
  if (picture.length < 33) {
    throw new Error("bundled picture is too short to hold a PNG header and IHDR chunk");
  }
  if (!picture.subarray(0, 8).equals(ENTRY_CONFIG.pngSignature)) {
    throw new Error("bundled picture does not start with the PNG magic bytes");
  }
  const { width, height } = readPngDimensions(picture);
  if (width === 0 || height === 0) {
    throw new Error("bundled picture has a zero dimension");
  }
  if (width > ENTRY_CONFIG.maxSidePx || height > ENTRY_CONFIG.maxSidePx) {
    throw new Error(
      `bundled picture is ${width}x${height}, over the ${ENTRY_CONFIG.maxSidePx}px cap`,
    );
  }
  return { width, height };
}

/** Publish the picture and prove the copy is byte-identical to the source. */
function publish(): void {
  const picture = readFileSync(bundledPicture);
  const { width, height } = validate(picture);

  // Create the output directory (recursive). The directory itself is the
  // grader's mount point, so we never remove or rename it — only write in it.
  mkdirSync(destinationDir, { recursive: true });
  copyFileSync(bundledPicture, destinationFile);

  const written = readFileSync(destinationFile);
  if (!written.equals(picture)) {
    throw new Error("written file differs from the bundled picture");
  }
  const writtenSize = statSync(destinationFile).size;

  console.log(`kitten picture published: ${destinationFile}`);
  console.log(`  dimensions: ${width}x${height} px`);
  console.log(`  size: ${writtenSize} bytes (cap ${ENTRY_CONFIG.maxBytes})`);
  console.log(`  verified: byte-identical to assets/${ENTRY_CONFIG.artifactName}`);
}

publish();
