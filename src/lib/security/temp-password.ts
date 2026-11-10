// Temporary passwords that One Digital (or a company owner) reads out or sends on WhatsApp.
// Easy to type on a phone, good for 7 days, and the person must choose their own at first login.
import { randomInt } from "node:crypto";

const WORDS = [
  "Mango", "Kafue", "Zambezi", "Lusaka", "Copper", "Eagle", "Baobab", "Lion", "Kudu", "Impala", "River", "Sunset",
  "Maize", "Cashew", "Falcon", "Granite", "Harbor", "Jasmine", "Kalulu", "Lemon", "Mopane", "Nsima", "Orange", "Pepper",
  "Quartz", "Rhino", "Safari", "Tiger", "Umbrella", "Victoria", "Wildcat", "Zebra", "Amber", "Bamboo", "Cedar", "Delta",
  "Ember", "Fig", "Guava", "Hippo", "Ivory", "Jacaranda", "Kingfisher", "Lily", "Marula", "Nyala", "Ocean", "Papaya",
  "Rainbow", "Sable", "Tamarind", "Valley", "Willow", "Yellow", "Acacia", "Buffalo", "Cobalt", "Drum", "Emerald", "Forest",
  "Gazelle", "Heron", "Indigo", "Juniper",
];

export const TEMP_PASSWORD_DAYS = 7;

/** e.g. "Kafue-Mango-4821": 64 × 64 × 9000 ≈ 37 million, with login lockout after 5 tries. */
export function makeTempPassword() {
  const w = () => WORDS[randomInt(WORDS.length)];
  return `${w()}-${w()}-${randomInt(1000, 10000)}`;
}

export const tempPasswordExpiry = () => new Date(Date.now() + TEMP_PASSWORD_DAYS * 86400_000);
