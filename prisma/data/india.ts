/**
 * India and its states / union territories with ISO 3166-2:IN subdivision codes
 * and 2-digit GST state codes (first two digits of a GSTIN). Reference data.
 */
export const INDIA = { code: "IN", name: "India", phoneCode: "+91" } as const;

export const INDIAN_STATES: { code: string; name: string; gst: string; ut?: true }[] = [
  { code: "JK", name: "Jammu and Kashmir", gst: "01", ut: true },
  { code: "HP", name: "Himachal Pradesh", gst: "02" },
  { code: "PB", name: "Punjab", gst: "03" },
  { code: "CH", name: "Chandigarh", gst: "04", ut: true },
  { code: "UK", name: "Uttarakhand", gst: "05" },
  { code: "HR", name: "Haryana", gst: "06" },
  { code: "DL", name: "Delhi", gst: "07", ut: true },
  { code: "RJ", name: "Rajasthan", gst: "08" },
  { code: "UP", name: "Uttar Pradesh", gst: "09" },
  { code: "BR", name: "Bihar", gst: "10" },
  { code: "SK", name: "Sikkim", gst: "11" },
  { code: "AR", name: "Arunachal Pradesh", gst: "12" },
  { code: "NL", name: "Nagaland", gst: "13" },
  { code: "MN", name: "Manipur", gst: "14" },
  { code: "MZ", name: "Mizoram", gst: "15" },
  { code: "TR", name: "Tripura", gst: "16" },
  { code: "ML", name: "Meghalaya", gst: "17" },
  { code: "AS", name: "Assam", gst: "18" },
  { code: "WB", name: "West Bengal", gst: "19" },
  { code: "JH", name: "Jharkhand", gst: "20" },
  { code: "OD", name: "Odisha", gst: "21" },
  { code: "CG", name: "Chhattisgarh", gst: "22" },
  { code: "MP", name: "Madhya Pradesh", gst: "23" },
  { code: "GJ", name: "Gujarat", gst: "24" },
  { code: "DH", name: "Dadra and Nagar Haveli and Daman and Diu", gst: "26", ut: true },
  { code: "MH", name: "Maharashtra", gst: "27" },
  { code: "KA", name: "Karnataka", gst: "29" },
  { code: "GA", name: "Goa", gst: "30" },
  { code: "LD", name: "Lakshadweep", gst: "31", ut: true },
  { code: "KL", name: "Kerala", gst: "32" },
  { code: "TN", name: "Tamil Nadu", gst: "33" },
  { code: "PY", name: "Puducherry", gst: "34", ut: true },
  { code: "AN", name: "Andaman and Nicobar Islands", gst: "35", ut: true },
  { code: "TS", name: "Telangana", gst: "36" },
  { code: "AP", name: "Andhra Pradesh", gst: "37" },
  { code: "LA", name: "Ladakh", gst: "38", ut: true },
];
