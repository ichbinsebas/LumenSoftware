import { createInterface } from 'node:readline/promises';
import { issueRegistrationKey, openLumenDatabase } from './registration.mjs';

const input = createInterface({input:process.stdin, output:process.stdout});
try {
  const code = process.argv[2] ?? await input.question('Codigo de la empresa que se va a registrar: ');
  const db = openLumenDatabase();
  try {
    const registration = issueRegistrationKey(db, code);
    console.log(`\nCódigo de empresa: ${registration.code}\nContraseña de registro: ${registration.key}`);
    console.log('\nComparte el código y la contraseña solo con la persona que dará de alta la empresa. La contraseña se usa una vez.');
  } finally {
    db.close();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  input.close();
}
