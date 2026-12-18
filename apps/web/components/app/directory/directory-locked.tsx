import { CompanyGate } from "../company-gate";

export function DirectoryLocked() {
  return <CompanyGate feature="Provider directory" next="/app/directory" />;
}
