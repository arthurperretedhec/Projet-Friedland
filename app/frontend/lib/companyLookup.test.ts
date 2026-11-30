import { describe, expect, it } from "vitest";

import {
  LOOKUP_UNREACHABLE,
  displayName,
  formatRevenue,
  formatSiren,
  interpretLookup,
  lookupUrl,
} from "./companyLookup";

const found = {
  status: "found",
  website: "https://www.brasserie-test.fr/",
  pages_checked: [],
  companies: [],
  message: "ok",
};

describe("lookupUrl", () => {
  it("sends the website and the name when there is one", () => {
    expect(lookupUrl(" www.a.fr ", "")).toBe("/api/company-lookup?website=www.a.fr");
    expect(lookupUrl("www.a.fr", "Brasserie & Co")).toBe(
      "/api/company-lookup?website=www.a.fr&name=Brasserie+%26+Co",
    );
  });
});

describe("interpretLookup", () => {
  it("accepts a well-formed answer", () => {
    expect(interpretLookup(200, found)).toEqual({ kind: "ok", data: found });
  });

  it("says when the lookup is switched off", () => {
    const body = { error: { code: "lookup_disabled", message: "Switched off." } };
    expect(interpretLookup(503, body)).toEqual({ kind: "disabled", message: "Switched off." });
  });

  it("shows the server's message for a refused address", () => {
    const body = { error: { code: "invalid_website", message: "Enter a website address" } };
    expect(interpretLookup(422, body)).toEqual({ kind: "error", message: "Enter a website address" });
  });

  it("reports an unreachable server", () => {
    expect(interpretLookup(null, null)).toEqual({ kind: "error", message: LOOKUP_UNREACHABLE });
    expect(interpretLookup(500, "Internal Server Error")).toEqual({ kind: "error", message: LOOKUP_UNREACHABLE });
  });

  it("does not trust a 200 answer with an unexpected body", () => {
    expect(interpretLookup(200, { status: "maybe", companies: [] }).kind).toBe("error");
    expect(interpretLookup(200, null).kind).toBe("error");
  });
});

describe("displayName and formatSiren", () => {
  it("drops a repeated name and groups the SIREN by three", () => {
    expect(displayName("COJEAN SAS (COJEAN SAS)")).toBe("COJEAN SAS");
    expect(displayName("ISNARD TRANSALCOOL (ISNARD GROUPE)")).toBe("ISNARD TRANSALCOOL (ISNARD GROUPE)");
    expect(formatSiren("552032534")).toBe("552 032 534");
    expect(formatSiren("abc")).toBe("abc");
  });
});

describe("formatRevenue", () => {
  it("writes euros in millions", () => {
    expect(formatRevenue(14_500_000, "2025")).toBe("€14.5m (2025)");
    expect(formatRevenue(27_376_000_000, "2025")).toBe("€27,376m (2025)");
    expect(formatRevenue(null, null)).toBeNull();
  });
});
