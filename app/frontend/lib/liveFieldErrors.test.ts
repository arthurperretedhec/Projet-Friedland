import { describe, expect, it } from "vitest";

import { liveAmountErrors, visibleAmountErrors } from "@/lib/liveFieldErrors";
import { EMPTY_FORM, type FormValues } from "@/lib/score";

// Les messages attendus sont ceux de validateForm (lib/score.ts), la règle appliquée à l'envoi.
const form = (enterpriseValue: string, equityTicket: string): FormValues => ({ ...EMPTY_FORM, enterpriseValue, equityTicket });

describe("liveAmountErrors", () => {
  it("says nothing while the amounts are empty (Required is only shown on submit)", () => {
    expect(liveAmountErrors(form("", ""))).toEqual({});
  });

  it("says nothing for a valid deal, even if other fields are still empty", () => {
    expect(liveAmountErrors(form("40", "15"))).toEqual({});
    expect(liveAmountErrors(form("40", "40"))).toEqual({});
  });

  it("flags a ticket above the EV as soon as both are typed", () => {
    expect(liveAmountErrors(form("10", "15"))).toEqual({ equityTicket: "The equity ticket cannot exceed the EV" });
  });

  it("flags a negative, zero or non-numeric amount in the field being typed", () => {
    expect(liveAmountErrors(form("-5", ""))).toEqual({ enterpriseValue: "Enter an amount in €m, e.g. 12.5" });
    expect(liveAmountErrors(form("0", ""))).toEqual({ enterpriseValue: "Must be greater than 0" });
    expect(liveAmountErrors(form("40", "abc"))).toEqual({ equityTicket: "Enter an amount in €m, e.g. 12.5" });
  });

  it("checks one amount without waiting for the other", () => {
    expect(liveAmountErrors(form("", "-1"))).toEqual({ equityTicket: "Enter an amount in €m, e.g. 12.5" });
    expect(liveAmountErrors(form("12,5", ""))).toEqual({});
  });
});

describe("visibleAmountErrors (checked when the field is left, cleared as soon as it is fixed)", () => {
  it("shows nothing while the amounts have never been left", () => {
    expect(visibleAmountErrors(form("12.", ""), null)).toEqual({});
    expect(visibleAmountErrors(form("0", ""), null)).toEqual({});
  });

  it("does not flash an error while a valid amount is being retyped", () => {
    // Laissé à 40 / 15 (valide), puis la VE est retapée chiffre par chiffre : « 4 » < 15, « 12. », « 0 ».
    const left = form("40", "15");
    expect(visibleAmountErrors(form("4", "15"), left)).toEqual({});
    expect(visibleAmountErrors(form("12.", "15"), left)).toEqual({});
    expect(visibleAmountErrors(form("0", "15"), left)).toEqual({});
  });

  it("shows the error found when the field was left, with the current message", () => {
    expect(visibleAmountErrors(form("10", "15"), form("10", "15"))).toEqual({
      equityTicket: "The equity ticket cannot exceed the EV",
    });
    expect(visibleAmountErrors(form("-5", ""), form("-5", ""))).toEqual({ enterpriseValue: "Enter an amount in €m, e.g. 12.5" });
    // Déjà signalé, toujours faux mais autrement : le message suit la valeur actuelle.
    expect(visibleAmountErrors(form("0", ""), form("-5", ""))).toEqual({ enterpriseValue: "Must be greater than 0" });
  });

  it("clears the error as soon as the value is fixed, before the field is left", () => {
    expect(visibleAmountErrors(form("40", "15"), form("10", "15"))).toEqual({});
    expect(visibleAmountErrors(form("4", ""), form("-5", ""))).toEqual({});
  });
});
