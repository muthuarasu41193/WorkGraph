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
  /** The brand's own colour, used on a white tile. */
  color: string;
  /** A name written as a wide word, which needs the full width of the tile to be read. */
  wide: boolean;
};

const MARKS: Record<string, [CompanyMarkEntry["Icon"], string]> = {
  accenture: [SiAccenture, "#A100FF"],
  airbnb: [SiAirbnb, "#FF5A5F"],
  airtel: [SiAirtel, "#E40000"],
  apple: [SiApple, "#000000"],
  atlassian: [SiAtlassian, "#0052CC"],
  bosch: [SiBosch, "#EA0016"],
  cisco: [SiCisco, "#1BA0D7"],
  databricks: [SiDatabricks, "#FF3621"],
  dell: [SiDell, "#007DB8"],
  github: [SiGithub, "#181717"],
  google: [SiGoogle, "#4285F4"],
  hcl: [SiHcl, "#006BB6"],
  hdfcbank: [SiHdfcbank, "#004B8D"],
  icicibank: [SiIcicibank, "#AE282E"],
  infosys: [SiInfosys, "#007CC3"],
  intel: [SiIntel, "#0071C5"],
  jio: [SiJio, "#0A2885"],
  mahindra: [SiMahindra, "#DD052B"],
  meta: [SiMeta, "#0467DF"],
  netflix: [SiNetflix, "#E50914"],
  notion: [SiNotion, "#000000"],
  nvidia: [SiNvidia, "#76B900"],
  paypal: [SiPaypal, "#002991"],
  paytm: [SiPaytm, "#20336B"],
  phonepe: [SiPhonepe, "#5F259F"],
  qualcomm: [SiQualcomm, "#3253DC"],
  razorpay: [SiRazorpay, "#0C2451"],
  redhat: [SiRedhat, "#EE0000"],
  samsung: [SiSamsung, "#1428A0"],
  sap: [SiSap, "#0FAAFF"],
  shopify: [SiShopify, "#7AB55C"],
  siemens: [SiSiemens, "#009999"],
  spotify: [SiSpotify, "#1ED760"],
  stripe: [SiStripe, "#635BFF"],
  swiggy: [SiSwiggy, "#FC8019"],
  tcs: [SiTcs, "#EE3984"],
  uber: [SiUber, "#000000"],
  vmware: [SiVmware, "#607078"],
  wipro: [SiWipro, "#341C53"],
  zoho: [SiZoho, "#E42527"],
  zomato: [SiZomato, "#E23744"],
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
  const [Icon, color] = MARKS[id];
  return { id, Icon, color, wide: WIDE.has(id) };
}
