import { describe, expect, it } from "vitest";
import { can, isPermission } from "./permissions";

describe("can", () => {
  it("admin are toate drepturile", () => {
    expect(can({ role: "admin", permissions: [] }, "settings.manage")).toBe(true);
  });
  it("utilizatorul are doar drepturile acordate", () => {
    const u = { role: "user", permissions: ["donations.view"] };
    expect(can(u, "donations.view")).toBe(true);
    expect(can(u, "donations.edit")).toBe(false);
  });
  it("fără utilizator nu are drepturi", () => {
    expect(can(null, "supporters.view")).toBe(false);
  });
  it("isPermission", () => {
    expect(isPermission("flows.edit")).toBe(true);
    expect(isPermission("nope")).toBe(false);
  });
});
