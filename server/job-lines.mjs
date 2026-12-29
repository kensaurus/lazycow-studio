// FILE: server/job-lines.mjs
// PURPOSE: What a job's program prints, turned into the job's steps: "STAGE 2/5 cutting clips", "PROGRESS 3/12 clip 3"
//          and "RESULT {...}" (py/studio prints them). One reader for every kind of job.
// NOTES: A program's output arrives in pieces that end anywhere, also inside a line or a letter: a line is read only when whole.

/** @param {any} child @param {any} job @param {{changed: () => void, result?: boolean, heard?: () => void}} use */
export function followJob(child, job, { changed, result = true, heard = () => {} }) {
  let rest = "";
  const take = (/** @type {string} */ line) => {
    const m = /^(STAGE|PROGRESS) (\d+)\/(\d+) (.*)$/.exec(line);
    if (m?.[1] === "STAGE") Object.assign(job, { stage: +m[2], stages: +m[3], done: 0, of: 0, label: m[4] });
    else if (m) Object.assign(job, { done: +m[2], of: +m[3], label: m[4] });
    else if (result && line.startsWith("RESULT ")) { try { job.result = JSON.parse(line.slice(7)); } catch { return; } }
    else return;
    changed();
  };
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (/** @type {string} */ chunk) => {
    heard();
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop() ?? "";
    lines.forEach(take);
  });
  child.stdout.on("end", () => { if (rest) take(rest); rest = ""; });
}
