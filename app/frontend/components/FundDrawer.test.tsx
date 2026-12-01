import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { FundProfile } from "@/lib/score";
import type { BannerRow } from "@/lib/selection";
import { FundDrawer } from "./FundDrawer";

afterEach(cleanup);

const profile: FundProfile = {
  website: null, source_url: null, last_fund_name: "Old vehicle",
  equity_ticket_min_eur_m: null, equity_ticket_max_eur_m: null,
  target_ev_min_eur_m: null, target_ev_max_eur_m: null,
  latest_investments_france: [], sector_investments: [], holdings_collected: false,
  last_vehicle: {
    name: "Latest vehicle", size_eur_m: 150, year: 2025,
    size_type: "final_close", source_url: null, to_confirm: false,
  },
};

const row: BannerRow = {
  fundId: "fund-a", fundName: "Example", strategyName: "Buyout", origin: "ranked",
  rank: 1, score: 90, confidence: "High", starred: false, profile,
};

describe("FundDrawer latest fund", () => {
  it("shows the same latest fund in the profile and banner", () => {
    render(<FundDrawer row={row} sector="healthcare" choice={{ included: true, starred: false }} onToggle={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("Last fund").nextElementSibling?.textContent).toBe("Latest vehicle");
    expect(screen.getByTestId("banner-amount").textContent).toContain("Latest vehicle");
  });

  it("falls back to the legacy name when no newer vehicle is known", () => {
    render(<FundDrawer row={{ ...row, profile: { ...profile, last_vehicle: null } }} sector="healthcare" choice={{ included: true, starred: false }} onToggle={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("Last fund").nextElementSibling?.textContent).toBe("Old vehicle");
  });
});
