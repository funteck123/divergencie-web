import { defineConfig } from "vitest/config";
import path from "path";

// Tests for the new UI (ui2/ and app/v2/). Pure-node tests for older code stay on `node --test` (npm test).
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: {
    include: ["ui2/**/*.test.{ts,tsx}", "app/v2/**/*.test.{ts,tsx}", "lib/billing.test.ts", "lib/studentPayment.test.ts", "app/api/payment-methods/paymentMethods.test.ts", "app/api/mcq/mcqRoute.test.ts", "app/api/dcnotes/dcnotes.test.ts", "lib/dcNotesChapters.test.js", "app/api/mcq/yearlyAccess.test.ts", "app/api/recordings/progress/progress.test.ts", "lib/recordings.test.ts", "app/api/invoices/carry-over/carryover.test.ts", "app/api/paychecks/carry-over/carryover.test.ts", "app/api/mcq/[...path]/search.test.ts", "lib/books.test.ts", "app/api/paychecks/paychecks.test.ts", "lib/scheduleGen.test.ts", "app/api/announcements/announcements.test.ts", "lib/solverScores.test.ts", "lib/solverSearch.test.ts", "lib/solverSavedProxy.test.ts", "lib/solverGrading.test.ts", "lib/solverGradingMeta.test.ts", "lib/solverHandwriting.test.ts", "lib/solverViewers.test.ts", "lib/solverFiles.test.ts", "lib/solverImages.test.ts", "lib/solverTopicalPdf.test.ts", "app/api/login/login.test.ts", "lib/preferenceRules.test.ts"],
    environment: "node",
    restoreMocks: true,
  },
});
