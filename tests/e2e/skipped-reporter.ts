import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

/**
 * Lists every test that didn't run, at the end of the run, with why: a skip is meant to be a choice (a phone-only
 * check on the desktop project, no game left today), never a surprise. Serial tests after a failure didn't run
 * and say so. CI's own reporter prints only how many were skipped.
 */
export default class SkippedReporter implements Reporter {
  private skipped: string[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status !== "skipped") return;
    // A skip inside the test is on both the test and its result: each reason once.
    const reasons = new Set(
      [...test.annotations, ...result.annotations]
        .filter((a) => a.type === "skip" || a.type === "fixme")
        .flatMap((a) => (a.description ? [a.description] : [])),
    );
    const why =
      [...reasons].join("; ") || "did not run (an earlier test in its serial file failed, or the run stopped)";
    const project = test.parent.project()?.name ?? "";
    // The title without the project and file: "today › in Shanghai › tip-off times ...".
    const title = test.titlePath().slice(3).join(" › ");
    const file = test.location.file.split("/tests/e2e/").pop();
    this.skipped.push(`[${project}] ${file}:${test.location.line} › ${title}: ${why}`);
  }

  onEnd(result: FullResult) {
    if (!this.skipped.length || result.status === "interrupted") return;
    console.log(
      `\nNot run (${this.skipped.length}):\n${this.skipped
        .sort()
        .map((s) => `  - ${s}`)
        .join("\n")}`,
    );
  }

  printsToStdio() {
    return true;
  }
}
