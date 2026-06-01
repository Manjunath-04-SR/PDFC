const fs = require('fs');
const path = require('path');

// Resolve project-level uploads/outputs dirs (one level above /server)
const ROOT = path.join(__dirname, '..', '..');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const OUTPUT_DIR = path.join(ROOT, 'outputs');

// Ensure the working directories exist on boot.
for (const dir of [UPLOAD_DIR, OUTPUT_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Files are auto-removed this long after creation.
const TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Schedule a file for deletion after the TTL window. Safe to call repeatedly;
 * missing files are ignored when the timer fires.
 */
function scheduleDelete(filePath, ttl = TTL_MS) {
  if (!filePath) return;
  setTimeout(() => {
    fs.promises.unlink(filePath).catch(() => {
      /* already gone — nothing to do */
    });
  }, ttl).unref();
}

/**
 * Sweep both working dirs on startup and on an interval, removing anything
 * older than the TTL. This catches files orphaned by a crash/restart.
 */
function sweepOldFiles() {
  const cutoff = Date.now() - TTL_MS;
  for (const dir of [UPLOAD_DIR, OUTPUT_DIR]) {
    fs.promises
      .readdir(dir)
      .then((names) => {
        for (const name of names) {
          if (name === '.gitkeep') continue;
          const full = path.join(dir, name);
          fs.promises
            .stat(full)
            .then((s) => {
              if (s.mtimeMs < cutoff) fs.promises.unlink(full).catch(() => {});
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }
}

function startCleanupSweep() {
  sweepOldFiles();
  const timer = setInterval(sweepOldFiles, 5 * 60 * 1000); // every 5 min
  timer.unref();
}

module.exports = {
  UPLOAD_DIR,
  OUTPUT_DIR,
  TTL_MS,
  scheduleDelete,
  startCleanupSweep,
};
