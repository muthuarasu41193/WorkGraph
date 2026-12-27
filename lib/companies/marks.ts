/**
 * Company marks drawn from files that ship with the app: no logo service, no key, no limit.
 * A company gets a mark only when its whole name is listed here, never because part of it looks alike.
 */
import {
  SiAccenture, SiAirbnb, SiAirtel, SiApple, SiAtlassian, SiBosch, SiCisco, SiDatabricks, SiDell,
  SiGithub, SiGoogle, SiHcl, SiHdfcbank, SiIcicibank, SiInfosys, SiIntel, SiJio, SiMahindra, SiMeta,
  SiNetflix, SiNotion, SiNvidia, SiPaypal, SiPaytm, SiPhonepe, SiQualcomm, SiRazorpay, SiRedhat,
  SiSamsung, SiSap, SiShopify, SiSiemens, SiSpotify, SiStripe, SiSwiggy, SiTcs, SiUber, SiVmware,
  SiWipro, SiZoho, SiZomato,
} from "@icons-pack/react-simple-icons";
import type { ComponentType } from "react";

export type CompanyMarkEntry = {
  id: string;
  Icon: ComponentType<{ className?: string; color?: string; title?: string }>;
  /** A name written as a wide word, which needs the full width of the tile to be read. */
  wide: boolean;
};

const MARKS: Record<string, CompanyMarkEntry["Icon"]> = {
  accenture: SiAccenture,
  airbnb: SiAirbnb,
  airtel: SiAirtel,
  apple: SiApple,
  atlassian: SiAtlassian,
  bosch: SiBosch,
  cisco: SiCisco,
  databricks: SiDatabricks,
  dell: SiDell,
  github: SiGithub,
  google: SiGoogle,
  hcl: SiHcl,
  hdfcbank: SiHdfcbank,
  icicibank: SiIcicibank,
  infosys: SiInfosys,
  intel: SiIntel,
  jio: SiJio,
  mahindra: SiMahindra,
  meta: SiMeta,
  netflix: SiNetflix,
  notion: SiNotion,
  nvidia: SiNvidia,
  paypal: SiPaypal,
  paytm: SiPaytm,
  phonepe: SiPhonepe,
  qualcomm: SiQualcomm,
  razorpay: SiRazorpay,
  redhat: SiRedhat,
  samsung: SiSamsung,
  sap: SiSap,
  shopify: SiShopify,
  siemens: SiSiemens,
  spotify: SiSpotify,
  stripe: SiStripe,
  swiggy: SiSwiggy,
  tcs: SiTcs,
  uber: SiUber,
  vmware: SiVmware,
  wipro: SiWipro,
  zoho: SiZoho,
  zomato: SiZomato,
};

const WIDE = new Set(["infosys", "wipro", "sap", "samsung"]);

const ALIASES: Record<string, string> = {
  "tata consultancy services": "tcs",
  "wipro technologies": "wipro",
  "hcl technologies": "hcl",
  hcltech: "hcl",
  "hdfc bank": "hdfcbank",
  "icici bank": "icicibank",
  "red hat": "redhat",
};

const LEGAL_ENDING = /(\s+(private|pvt|limited|ltd|inc|llc|llp|corp|corporation|india))+$/;

export function companyMark(company: string): CompanyMarkEntry | null {
  const name = company.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(LEGAL_ENDING, "");
  const id = Object.hasOwn(ALIASES, name) ? ALIASES[name] : name;
  if (!Object.hasOwn(MARKS, id)) return null;
  return { id, Icon: MARKS[id], wide: WIDE.has(id) };
}
