const fs = require('fs');
const path = require('path');
const db = require('../db/db');

const CAPTURES_DIR = path.join(__dirname, '../uploads/captures');
const DEFAULT_RETENTION_DAYS = 3;
let cleanupTimer = null;

async function getRetentionDays() {
  try {
    const rows = await db.query(
      "SELECT value FROM system_settings WHERE key_name = 'CAPTURE_RETENTION_DAYS' LIMIT 1"
    );
    if (rows.length > 0) {
      const parsed = parseInt(rows[0].value, 10);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else {
      await db.query(
        "INSERT INTO system_settings (key_name, value) VALUES ('CAPTURE_RETENTION_DAYS', ?) ON DUPLICATE KEY UPDATE value = value",
        [String(DEFAULT_RETENTION_DAYS)]
      );
    }
  } catch (err) {}
  return DEFAULT_RETENTION_DAYS;
}

function unlinkCaptureFile(imageUrl) {
  if (!imageUrl) return false;
  const filePath = path.join(CAPTURES_DIR, path.basename(imageUrl));
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
      return true;
    } catch (err) {
      return false;
    }
  }
  return false;
}

async function runCaptureCleanup() {
  try {
    await db.ensureViolationImageColumn();
    const retentionDays = await getRetentionDays();

    const expiredCaptures = await db.query(
      'SELECT id, image_url FROM captures WHERE captured_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
      [retentionDays]
    );

    const expiredViolations = await db.query(
      'SELECT id, image_url FROM violations WHERE image_url IS NOT NULL AND occurred_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
      [retentionDays]
    );

    let removedFiles = 0;
    const processedFiles = new Set();

    for (const row of [...expiredCaptures, ...expiredViolations]) {
      if (!row.image_url) continue;
      const base = path.basename(row.image_url);
      if (processedFiles.has(base)) continue;
      processedFiles.add(base);
      if (unlinkCaptureFile(row.image_url)) removedFiles++;
    }

    if (expiredCaptures.length > 0) {
      await db.query(
        'DELETE FROM captures WHERE captured_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
        [retentionDays]
      );
    }

    if (expiredViolations.length > 0) {
      await db.query(
        'UPDATE violations SET image_url = NULL WHERE image_url IS NOT NULL AND occurred_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
        [retentionDays]
      );
    }

    if (fs.existsSync(CAPTURES_DIR)) {
      const activeCaptureRows = await db.query('SELECT image_url FROM captures WHERE image_url IS NOT NULL');
      const activeViolationRows = await db.query('SELECT image_url FROM violations WHERE image_url IS NOT NULL');
      const activeFiles = new Set(
        [...activeCaptureRows, ...activeViolationRows].map((r) => path.basename(r.image_url))
      );

      const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
      const diskFiles = fs.readdirSync(CAPTURES_DIR);
      for (const fname of diskFiles) {
        if (activeFiles.has(fname)) continue;
        const fp = path.join(CAPTURES_DIR, fname);
        try {
          const stat = fs.statSync(fp);
          if (stat.isFile() && stat.mtimeMs < cutoffMs) {
            fs.unlinkSync(fp);
            removedFiles++;
          }
        } catch (err) {}
      }
    }

    const totalCleaned = expiredCaptures.length + expiredViolations.length;
    if (totalCleaned > 0 || removedFiles > 0) {
      console.log(
        `🧹 Auto-cleanup foto (>${retentionDays} hari): ${expiredCaptures.length} tangkapan berkala, ${expiredViolations.length} foto bukti pelanggaran, ${removedFiles} file disk dihapus.`
      );
    }

    return {
      retentionDays,
      expiredCaptures: expiredCaptures.length,
      expiredViolations: expiredViolations.length,
      removedFiles
    };
  } catch (err) {
    console.warn('Peringatan auto-cleanup foto:', err.message);
    return null;
  }
}

function startCaptureCleanupScheduler(intervalMs = 60 * 60 * 1000) {
  if (cleanupTimer) clearInterval(cleanupTimer);
  runCaptureCleanup();
  cleanupTimer = setInterval(() => {
    runCaptureCleanup();
  }, intervalMs);
}

module.exports = {
  runCaptureCleanup,
  startCaptureCleanupScheduler
};
