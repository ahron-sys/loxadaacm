import { describe, expect, it } from "vitest"

import { invitePasswordSetupPath } from "./auth"

describe("invitePasswordSetupPath", () => {
  it("routes invite tokens in the URL fragment to password setup", () => {
    expect(
      invitePasswordSetupPath(
        "",
        "#access_token=invite-token&type=invite&expires_in=3600",
      ),
    ).toBe(
      "/reset-password?flow=invite#access_token=invite-token&type=invite&expires_in=3600",
    )
  })

  it("routes invite type query parameters to password setup", () => {
    expect(invitePasswordSetupPath("?type=invite&code=invite-code", "")).toBe(
      "/reset-password?type=invite&code=invite-code&flow=invite",
    )
  })

  it("leaves non-invitation authentication callbacks unchanged", () => {
    expect(
      invitePasswordSetupPath(
        "",
        "#access_token=session-token&type=recovery",
      ),
    ).toBeNull()
  })
})
