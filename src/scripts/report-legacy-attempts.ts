/**
 * Read-only legacy attempt report.
 *
 * Usage:
 *   npm run report:legacy-attempts
 *   npm run report:legacy-attempts -- --sample-size=50
 */
import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";
import mongodbConnection from "../config/mongoDbConnection";
import { reportLegacyAttempts } from "../modules/exam-attempt/legacy-attempt-report.service";

dotenv.config({ path: path.join(process.cwd(), ".env") });

async function main() {
  const connected = await mongodbConnection();
  if (!connected) {
    console.error("MongoDB connection failed");
    process.exitCode = 1;
    return;
  }

  const rawSize = process.argv.find((arg) => arg.startsWith("--sample-size="));
  const sampleSize = rawSize ? Number(rawSize.split("=")[1]) : undefined;
  const report = await reportLegacyAttempts({ sampleSize });
  console.log(JSON.stringify(report, null, 2));
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
