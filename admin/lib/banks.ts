// South African banks and the branch code each one uses for every account.
// Checked 30 November 2026 against published lists; the code stays editable.
export const BANKS: { name: string; branch_code: string; note?: string }[] = [
  { name: "Absa", branch_code: "632005" },
  { name: "African Bank", branch_code: "430000" },
  { name: "Bank Zero", branch_code: "888000" },
  { name: "Bidvest Bank", branch_code: "462005" },
  { name: "Capitec", branch_code: "470010" },
  { name: "Discovery Bank", branch_code: "679000" },
  { name: "FNB", branch_code: "250655" },
  { name: "Investec", branch_code: "580105" },
  { name: "Nedbank", branch_code: "198765", note: "Nedbank uses more than one code, so check yours." },
  { name: "Standard Bank", branch_code: "051001" },
  { name: "TymeBank", branch_code: "678910" },
];
export const ACCOUNT_TYPES = ["Current or cheque", "Savings", "Business", "Transmission"];

export interface BankDetails {
  bank: string;
  account_holder: string;
  account_number: string;
  branch_code: string;
  account_type: string;
}
export const NO_BANK: BankDetails = { bank: "", account_holder: "", account_number: "", branch_code: "", account_type: "" };

// Everything empty is allowed: it takes the bank details off new invoices.
export function parseBank(raw: unknown): { error: string; field: string } | { value: BankDetails } {
  const body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string).replace(/\s+/g, " ").trim() : "");
  const value: BankDetails = {
    bank: text("bank"), account_holder: text("account_holder"), account_number: text("account_number").replace(/[\s-]/g, ""),
    branch_code: text("branch_code").replace(/[\s-]/g, ""), account_type: text("account_type"),
  };
  if (!value.bank && !value.account_holder && !value.account_number) return { value: NO_BANK };
  if (!value.bank || value.bank.length > 60) return { error: "Choose the bank.", field: "bank" };
  if (!value.account_holder || value.account_holder.length > 80) return { error: "Enter the account holder's name, as the bank has it.", field: "account_holder" };
  if (!/^\d{6,13}$/.test(value.account_number)) return { error: "Enter the account number, using 6 to 13 digits.", field: "account_number" };
  if (!/^\d{6}$/.test(value.branch_code)) return { error: "Enter the 6-digit branch code.", field: "branch_code" };
  if (value.account_type && !ACCOUNT_TYPES.includes(value.account_type)) return { error: "Choose the account type.", field: "account_type" };
  return { value };
}

export function bankLines(bank: BankDetails): string {
  if (!bank.bank) return "";
  return [
    bank.bank, `Account holder: ${bank.account_holder}`, `Account number: ${bank.account_number}`, `Branch code: ${bank.branch_code}`,
    bank.account_type && `Account type: ${bank.account_type}`,
  ].filter(Boolean).join("\n");
}
