// Initial, fully editable catalogue configuration derived from J K Steel Strips LLP's public
// websites (steel-strips.com, jksteelcorp.com, doshienterprises.com). These are CONFIGURATION
// suggestions (categories, attribute definitions, grade library), not stock or transactions.

export type SeedCategory = { code: string; name: string; hsn?: string; description?: string; subs: { code: string; name: string; hsn?: string }[]; attributes?: { code: string; scope?: "PRODUCT" | "COIL"; required?: boolean }[] };

export const CATEGORIES: SeedCategory[] = [
  {
    code: "CR", name: "Cold Rolled Steel", hsn: "7209", description: "Cold rolled / CRCA coils, slit coils, strips and sheets",
    subs: [
      { code: "CR-COIL", name: "CR Coils" }, { code: "CR-CRCA", name: "CRCA" }, { code: "CR-SLIT", name: "CR Slit Coils", hsn: "7211" },
      { code: "CR-STRIP", name: "CR Strips", hsn: "7211" }, { code: "CR-SHEET", name: "CR Sheets" }, { code: "CR-ULTRA", name: "Ultra Thin Steel Strips", hsn: "7211" },
      { code: "CR-AUTO", name: "CR for Automobile Industries (GM / Chrysler specs)" }, { code: "CR-FH", name: "Full Hard / Half Hard" },
    ],
    attributes: [{ code: "surface_finish_cr" }, { code: "temper" }, { code: "oiling" }, { code: "standard" }, { code: "heat_no", scope: "COIL" }, { code: "hardness_hrb", scope: "COIL" }],
  },
  {
    code: "HR", name: "Hot Rolled Steel", hsn: "7208",
    subs: [{ code: "HR-COIL", name: "HR Coils" }, { code: "HR-SLIT", name: "HR Slit Coils", hsn: "7211" }, { code: "HR-PO", name: "HR Pickled & Oiled" }, { code: "HR-SHEET", name: "HR Sheets / Plates" }],
    attributes: [{ code: "oiling" }, { code: "standard" }, { code: "heat_no", scope: "COIL" }],
  },
  {
    code: "GI", name: "Galvanized Steel", hsn: "7210", description: "Hot dip galvanized (GI / GP) coils, sheets and strips",
    subs: [
      { code: "GI-HDG", name: "HDG Coils" }, { code: "GI-ZERO", name: "Zero Spangle" }, { code: "GI-COIL", name: "GI Coils" }, { code: "GI-SHEET", name: "GI Sheets" },
      { code: "GI-STRIP", name: "GI Strips", hsn: "7212" }, { code: "GI-TAPE", name: "GI Tapes", hsn: "7212" }, { code: "GI-GP", name: "GP Coils" }, { code: "GI-ROOF", name: "Galvanized Roofing Sheets" },
    ],
    attributes: [{ code: "coating_mass", required: true }, { code: "spangle" }, { code: "surface_treatment" }, { code: "standard" }, { code: "yield_strength" }],
  },
  {
    code: "EG", name: "Electro Galvanized Steel", hsn: "7210",
    subs: [{ code: "EG-COIL", name: "EG Coils" }, { code: "EG-SHEET", name: "EG Sheets" }, { code: "EG-STRIP", name: "EG Strips", hsn: "7212" }],
    attributes: [{ code: "coating_mass" }, { code: "surface_treatment" }, { code: "standard" }],
  },
  {
    code: "GA", name: "Galvannealed Steel", hsn: "7210",
    subs: [
      { code: "GA-AUTO", name: "Automotive Galvannealed" }, { code: "GA-DIN", name: "DIN Galvannealed (EN 10346)" }, { code: "GA-ASTM", name: "ASTM Galvannealed (A653)" },
      { code: "GA-JIS", name: "JIS Galvannealed" }, { code: "GA-VW", name: "VW Series (VW 50111)" }, { code: "GA-OEM", name: "OEM Specs (GMW / Ford WSS / Chrysler)" },
      { code: "GA-HR", name: "HR Based GA" }, { code: "GA-CR", name: "CR Based GA" },
    ],
    attributes: [{ code: "coating_mass", required: true }, { code: "oem_spec" }, { code: "standard" }, { code: "yield_strength" }, { code: "oiling" }],
  },
  {
    code: "AZ", name: "Aluzinc Steel", hsn: "7210",
    subs: [{ code: "AZ-COIL", name: "Aluzinc Coils" }, { code: "AZ-SHEET", name: "Aluzinc Sheets" }, { code: "AZ-COATED", name: "AZ Coated Steel (Galvalume)" }],
    attributes: [{ code: "coating_mass", required: true }, { code: "surface_treatment" }, { code: "standard" }],
  },
  {
    code: "AL", name: "Aluminized Steel", hsn: "7210",
    subs: [{ code: "AL-COIL", name: "Aluminized Coils" }, { code: "AL-SHEET", name: "Aluminized Sheets" }, { code: "AL-EXH", name: "Exhaust System Grades" }],
    attributes: [{ code: "coating_mass" }, { code: "standard" }],
  },
  {
    code: "SS", name: "Stainless Steel", hsn: "7220",
    subs: [{ code: "SS-COIL", name: "Stainless Steel Coils", hsn: "7219" }, { code: "SS-STRIP", name: "Stainless Steel Strips" }, { code: "SS-SHEET", name: "Stainless Steel Sheets", hsn: "7219" }],
    attributes: [{ code: "surface_finish_ss" }, { code: "temper" }, { code: "standard" }, { code: "heat_no", scope: "COIL" }],
  },
  {
    code: "COATED", name: "Coated Steel", hsn: "7210",
    subs: [{ code: "CO-PPGI", name: "Colour Coated / Pre-painted (PPGI / PPGL)" }, { code: "CO-STRIP", name: "Coated Steel Strips", hsn: "7212" }, { code: "CO-SHEET", name: "Coated Steel Sheets" }],
    attributes: [{ code: "coating_mass" }, { code: "paint_system" }, { code: "colour" }],
  },
  { code: "CU", name: "Copper Coated Steel", hsn: "7212", subs: [{ code: "CU-STRIP", name: "Copper Coated Steel Strips" }], attributes: [{ code: "plating_thickness" }] },
  {
    code: "PLATED", name: "Nickel / Chrome / Tin Plated Steel", hsn: "7210",
    subs: [{ code: "PL-NI", name: "Nickel Plated Steel" }, { code: "PL-ECCS", name: "Electrolytic Chrome Coated Steel (ECCS)" }, { code: "PL-TIN", name: "Tinplate" }, { code: "PL-TMBP", name: "Tin Mill Black Plate" }],
    attributes: [{ code: "plating_thickness" }, { code: "temper" }, { code: "standard" }],
  },
  { code: "ELEC", name: "Electrical Steel", hsn: "7225", subs: [{ code: "EL-CRNO", name: "CRNO (Non-Oriented)" }, { code: "EL-CRGO", name: "CRGO (Grain Oriented)" }], attributes: [{ code: "core_loss" }, { code: "standard" }] },
  {
    code: "HSLA", name: "HSLA & High Strength Steel", hsn: "7209",
    subs: [{ code: "HS-HSLA", name: "HSLA" }, { code: "HS-DP", name: "Dual Phase" }, { code: "HS-BH", name: "Bake Hardenable / Dent Resistant" }, { code: "HS-IF", name: "IF-HSS" }],
    attributes: [{ code: "yield_strength", required: true }, { code: "tensile_strength" }, { code: "oem_spec" }, { code: "standard" }],
  },
  { code: "SPRING", name: "Spring Steel", hsn: "7211", subs: [{ code: "SP-STRIP", name: "Spring Steel Strips" }, { code: "SP-HT", name: "Hardened & Tempered Strips" }], attributes: [{ code: "temper" }, { code: "hardness_hrb", scope: "COIL" }] },
  { code: "ZAM", name: "ZAM / Magnelis", hsn: "7210", subs: [{ code: "ZAM-COIL", name: "ZAM Coils (Zn-Al-Mg)" }, { code: "ZAM-MAG", name: "Magnelis" }, { code: "ZAM-SD", name: "Super Dyma" }], attributes: [{ code: "coating_mass", required: true }, { code: "standard" }] },
  { code: "GICT", name: "GI Cable Tape", hsn: "7212", subs: [{ code: "GICT-ARM", name: "GI Cable Armour Tape" }], attributes: [{ code: "coating_mass" }, { code: "standard" }] },
  { code: "GIES", name: "GI Earthing Strips", hsn: "7212", subs: [{ code: "GIES-STRIP", name: "GI Earthing Strips / Flats" }], attributes: [{ code: "coating_mass" }, { code: "standard" }] },
  { code: "SHEETS", name: "Steel Sheets", hsn: "7209", subs: [{ code: "SH-CTL", name: "Cut-to-Length Sheets" }, { code: "SH-BLANK", name: "Blanks" }], attributes: [{ code: "standard" }] },
  { code: "STRIPS", name: "Steel Strips", hsn: "7211", subs: [{ code: "ST-STRAP", name: "Strapping Steel" }, { code: "ST-SMC", name: "Strips for Sheet Metal Components" }], attributes: [{ code: "standard" }] },
  { code: "OTHER", name: "Other / Custom Materials", subs: [{ code: "OT-MISC", name: "Miscellaneous" }] },
];

export const ATTRIBUTES: { code: string; label: string; dataType: "TEXT" | "NUMBER" | "SELECT" | "BOOLEAN"; unit?: string; options?: string[]; description?: string }[] = [
  { code: "coating_mass", label: "Coating mass", dataType: "TEXT", description: "e.g. Z120, Z275, AZ150, ZF100, 60 GSM" },
  { code: "spangle", label: "Spangle", dataType: "SELECT", options: ["Regular", "Minimum", "Zero", "Ultra"] },
  { code: "surface_treatment", label: "Surface treatment", dataType: "SELECT", options: ["Chromated", "Chrome-free passivation", "Oiled", "Dry", "Organic (AFP)", "Non-treated"] },
  { code: "surface_finish_cr", label: "CR surface finish", dataType: "SELECT", options: ["Super Bright", "Bright", "Dull", "Matte"] },
  { code: "surface_finish_ss", label: "SS surface finish", dataType: "SELECT", options: ["2B", "BA", "No.1", "No.4", "HL", "Mirror"] },
  { code: "temper", label: "Temper", dataType: "SELECT", options: ["Soft (Annealed)", "Skin Passed", "Quarter Hard", "Half Hard", "Full Hard", "Hardened & Tempered"] },
  { code: "oiling", label: "Oiling", dataType: "SELECT", options: ["Oiled", "Unoiled", "Light oil"] },
  { code: "standard", label: "Standard", dataType: "TEXT", description: "IS / JIS / ASTM / EN / DIN / OEM standard" },
  { code: "oem_spec", label: "OEM specification", dataType: "TEXT", description: "e.g. VW 50111, GMW2M, WSS-M1A365" },
  { code: "yield_strength", label: "Yield strength", dataType: "NUMBER", unit: "MPa" },
  { code: "tensile_strength", label: "Tensile strength", dataType: "NUMBER", unit: "MPa" },
  { code: "core_loss", label: "Core loss", dataType: "NUMBER", unit: "W/kg" },
  { code: "plating_thickness", label: "Plating thickness", dataType: "NUMBER", unit: "µm" },
  { code: "paint_system", label: "Paint system", dataType: "TEXT", description: "e.g. RMP, SMP, PVDF" },
  { code: "colour", label: "Colour / RAL", dataType: "TEXT" },
  { code: "heat_no", label: "Heat number", dataType: "TEXT" },
  { code: "hardness_hrb", label: "Hardness", dataType: "NUMBER", unit: "HRB" },
  { code: "mtc_no", label: "MTC number", dataType: "TEXT" },
];

export const GRADES: { code: string; standard?: string; family: string; description?: string }[] = [
  ...["DX51D", "DX52D", "DX53D", "DX54D", "DX56D"].map((c) => ({ code: c, standard: "EN 10346", family: "GI/GA" })),
  ...["S220GD", "S250GD", "S280GD", "S320GD", "S350GD", "S550GD"].map((c) => ({ code: c, standard: "EN 10346", family: "GI" })),
  ...["DC01", "DC02", "DC03", "DC04", "DC05", "DC06"].map((c) => ({ code: c, standard: "EN 10130", family: "CR" })),
  ...["SPCC", "SPCD", "SPCE", "SPCEN"].map((c) => ({ code: c, standard: "JIS G3141", family: "CR" })),
  ...["CR1 (O)", "CR2 (D)", "CR3 (DD)", "CR4 (EDD)", "CR5 (IF)"].map((c) => ({ code: `IS 513 ${c}`, standard: "IS 513", family: "CR" })),
  ...["SGCC", "SGCD1", "SGCD2", "SGCD3", "SGHC", "SGC340", "SGC400", "SGC440", "SGC490", "SGC570"].map((c) => ({ code: c, standard: "JIS G3302", family: "GI" })),
  ...["CS Type B", "FS", "DDS", "EDDS", "SS Grade 230", "SS Grade 340", "SS Grade 550"].map((c) => ({ code: `A653 ${c}`, standard: "ASTM A653", family: "GI/GA" })),
  ...["AZ150 CS", "AZ150 SS 550"].map((c) => ({ code: c, standard: "ASTM A792", family: "AZ" })),
  ...["GP", "GC"].map((c) => ({ code: `IS 277 ${c}`, standard: "IS 277", family: "GI" })),
  { code: "E250", standard: "IS 2062", family: "HR" }, { code: "E350", standard: "IS 2062", family: "HR" },
  { code: "SAPH 400", standard: "JIS G3113", family: "HR" }, { code: "SAPH 440", standard: "JIS G3113", family: "HR" },
  ...["SAE 1008", "SAE 1010", "SAE 1012", "SAE 1040", "SAE 1045", "SAE 1055", "SAE 1065", "SAE 1080"].map((c) => ({ code: c, standard: "SAE", family: "CR" })),
  ...["C-30", "C-40", "C-55", "C-60", "C-65", "C-80", "EN8", "EN9", "EN42J", "MC-11", "MC-12"].map((c) => ({ code: c, standard: "IS / BS", family: "CR/SPRING" })),
  ...["304", "304L", "316", "316L", "409", "430", "201", "202"].map((c) => ({ code: `SS ${c}`, standard: "AISI", family: "SS" })),
  ...["St03 ZF100", "St05 ZF100", "St06 ZF100", "St07 ZF100", "ZStE 220 ZF100", "ZStE 260 ZF100", "ZStE 300 ZF100", "ZStE 340 ZF100", "St03 ZF140", "ZStE 220 ZF140", "ZStE 260 ZF140"].map((c) => ({ code: `VW 50111 ${c}`, standard: "VW 50111", family: "GA" })),
  { code: "GMW2M-ST-S-CR1", standard: "GMW2M", family: "GA" }, { code: "GMW3032M BH", standard: "GMW3032M", family: "GA" },
  { code: "WSS-M1A365", standard: "Ford WSS", family: "GA" }, { code: "WSS-M1A346 HSLA", standard: "Ford WSS", family: "GA" }, { code: "WSS-M1A341 BH", standard: "Ford WSS", family: "GA" },
  { code: "HSLA 340", family: "HSLA" }, { code: "HSLA 420", family: "HSLA" }, { code: "DP590", family: "HSLA" }, { code: "DP780", family: "HSLA" }, { code: "IF-HSS", family: "HSLA" },
  { code: "50C470", standard: "IS 648", family: "ELEC" }, { code: "50C600", standard: "IS 648", family: "ELEC" }, { code: "M4 (CRGO)", family: "ELEC" },
];

export const UNITS = [
  { code: "KG", name: "Kilogram", kind: "WEIGHT", toKgFactor: 1 },
  { code: "MT", name: "Metric tonne", kind: "WEIGHT", toKgFactor: 1000 },
  { code: "PCS", name: "Pieces", kind: "COUNT" },
  { code: "NOS", name: "Numbers", kind: "COUNT" },
  { code: "COIL", name: "Coils", kind: "COUNT" },
  { code: "MTR", name: "Metre", kind: "LENGTH" },
  { code: "SQM", name: "Square metre", kind: "AREA" },
];
