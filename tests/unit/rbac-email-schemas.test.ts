import { describe, expect, it } from "vitest";

import { escapeHtml, renderTemplate } from "@/lib/email/render";
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_ROLES,
  isPermissionKey,
  isSensitivePermission,
  SUPER_ADMIN_ROLE_SLUG,
} from "@/lib/rbac/permissions";
import { emailSchema, loginSchema, registerSchema, resetPasswordSchema } from "@/modules/auth/auth.schemas";

describe("permission registry", () => {
  it("has unique, well-formed keys", () => {
    expect(new Set(ALL_PERMISSION_KEYS).size).toBe(ALL_PERMISSION_KEYS.length);
    for (const key of ALL_PERMISSION_KEYS) expect(key).toMatch(/^[a-z_]+\.[a-z_]+$/);
  });

  it("recognizes keys and sensitivity", () => {
    expect(isPermissionKey("orders.view")).toBe(true);
    expect(isPermissionKey("orders.destroy")).toBe(false);
    expect(isSensitivePermission("roles.manage")).toBe(true);
    expect(isSensitivePermission("orders.view")).toBe(false);
  });

  it("default roles only reference registered permissions", () => {
    for (const role of DEFAULT_ROLES) {
      if (role.permissions === "all") continue;
      for (const key of role.permissions) expect(isPermissionKey(key), `${role.slug}: ${key}`).toBe(true);
    }
  });

  it("super admin gets everything; admin gets no staff/role/system control", () => {
    const superAdmin = DEFAULT_ROLES.find((role) => role.slug === SUPER_ADMIN_ROLE_SLUG);
    expect(superAdmin?.permissions).toBe("all");
    expect(DEFAULT_ROLES.filter((role) => role.permissions === "all")).toHaveLength(1);
    const admin = DEFAULT_ROLES.find((role) => role.slug === "admin");
    expect(admin?.permissions).not.toContain("roles.manage");
    expect(admin?.permissions).not.toContain("staff.manage");
    expect(admin?.permissions).not.toContain("settings.system");
  });
});

describe("email rendering", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });

  it("escapes variables in HTML but not in text, and blanks unknown ones", () => {
    const template = "Hi {{ name }}, {{missing}}!";
    expect(renderTemplate(template, { name: "<b>Asha</b>" }, "html")).toBe("Hi &lt;b&gt;Asha&lt;/b&gt;, !");
    expect(renderTemplate(template, { name: "<b>Asha</b>" }, "text")).toBe("Hi <b>Asha</b>, !");
  });
});

describe("auth schemas", () => {
  it("normalizes email", () => {
    expect(emailSchema.parse("  Asha@Example.COM ")).toBe("asha@example.com");
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });

  it("enforces password length and confirmation on register", () => {
    const base = { firstName: "Asha", email: "a@b.com", password: "long enough pw", confirmPassword: "long enough pw" };
    expect(registerSchema.safeParse(base).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, password: "short", confirmPassword: "short" }).success).toBe(false);
    const mismatch = registerSchema.safeParse({ ...base, confirmPassword: "something else" });
    expect(mismatch.success).toBe(false);
    expect(mismatch.error?.issues[0]?.path).toEqual(["confirmPassword"]);
    expect(registerSchema.parse({ ...base, lastName: "" }).lastName).toBeUndefined();
  });

  it("requires a password on login and a plausible token on reset", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
    expect(
      resetPasswordSchema.safeParse({ token: "short", password: "long enough pw", confirmPassword: "long enough pw" })
        .success,
    ).toBe(false);
  });
});
