// Features One Digital can switch on or off per company from the admin panel, to roll out new
// things gradually or include them only in some plans. Absent means the default.
export const FEATURES = [
  { id: "mobile-payouts", label: "Mobile money payouts", about: "Pay workers straight to Airtel, MTN and Zamtel wallets", default: true },
  { id: "auto-send", label: "Automatic payslip sending", about: "WhatsApp, SMS and email when a pay run is approved", default: true },
  { id: "management-report", label: "Management report", about: "The monthly pack on the Reports page", default: true },
  { id: "import", label: "Import from Excel", about: "Bring a staff list across in one go", default: true },
] as const;

export type FeatureId = (typeof FEATURES)[number]["id"];

export function hasFeature(b: { features: Record<string, boolean> }, id: FeatureId) {
  return b.features[id] ?? FEATURES.find((f) => f.id === id)!.default;
}
