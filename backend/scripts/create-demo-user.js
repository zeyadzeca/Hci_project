/**
 * Creates the demo account through the bcrypt registration service.
 * Does not print or store a plaintext password in SQL.
 *
 *   cd backend
 *   node --env-file=.env scripts/create-demo-user.js
 *
 * Default password is DemoPass123! unless DEMO_PASSWORD is set.
 * Then run database/FINORA_Demo_Seed.sql in SSMS.
 */
const auth = require("../services/authService");
const { closeDB } = require("../config/db");

const email = "demo@finora.local";
const password = process.env.DEMO_PASSWORD || "DemoPass123!";

(async () => {
  try {
    const created = await auth.register({ fullName: "FINORA Demo", email, password });
    console.log(`Created ${created.user.email}. Password was not written to SQL.`);
  } catch (err) {
    if (err.status === 409) console.log(`${email} already exists. Existing password and data were left unchanged.`);
    else {
      console.error(err.message || err);
      process.exitCode = 1;
    }
  } finally {
    await closeDB();
  }
})();
