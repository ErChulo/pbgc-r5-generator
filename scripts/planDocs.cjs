// Optional real-plan documents for the gate harnesses (R3, v0.11.4).
// The two sample plans (St. Rose 1985, Blond 2006) are real-plan
// documents: they are never copied into the repo (synthetic data only)
// and never required for a clean clone.
//
// R5_PLAN_DOCS names the directory holding them. When it is unset, the
// historical default directory is tried. When a file is absent, the
// affected section SKIPS with a printed SKIP line naming the variable
// and the path — never an ENOENT crash. When the variable is SET but
// the file is missing, that is a hard fail: a set variable claims the
// file is there.
const fs = require('fs');
const path = require('path');

const DEFAULT_DIR = '/home/hatch/workspace/user/files';

function planDocPath(name) {
  const dir = process.env.R5_PLAN_DOCS;
  return dir ? path.join(dir, name) : path.join(DEFAULT_DIR, name);
}

function planDocBytes(name, label) {
  const p = planDocPath(name);
  if (!fs.existsSync(p)) {
    if (process.env.R5_PLAN_DOCS) {
      throw new Error(`R5_PLAN_DOCS is set but ${p} is missing.`);
    }
    console.log(`SKIP  ${label} (R5_PLAN_DOCS unset; looked for ${p})`);
    return null;
  }
  return fs.readFileSync(p);
}

module.exports = { planDocPath, planDocBytes };
