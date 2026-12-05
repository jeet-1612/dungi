/**
 * Permission registry: the single source of permission KEYS.
 *
 * Keys are referenced from code (guards), so they are declared here and typed.
 * `npm run db:seed` syncs them into the `permissions` table. Which role holds
 * which permission is stored ONLY in the database and edited by a Super Admin.
 *
 * `sensitive` permissions additionally require a recent password re-entry.
 */
export const PERMISSIONS = {
  "dashboard.view": { module: "dashboard", description: "View the admin dashboard" },

  "products.view": { module: "products", description: "View products" },
  "products.create": { module: "products", description: "Create products" },
  "products.edit": { module: "products", description: "Edit products, variants and images" },
  "products.delete": { module: "products", description: "Delete products" },
  "categories.manage": { module: "catalog", description: "Create, edit and delete categories" },
  "brands.manage": { module: "catalog", description: "Create, edit and delete brands" },
  "attributes.manage": { module: "catalog", description: "Manage product attributes and values" },

  "inventory.view": { module: "inventory", description: "View stock levels and movements" },
  "inventory.manage": { module: "inventory", description: "Adjust stock and transfer between warehouses" },
  "warehouses.manage": { module: "inventory", description: "Manage warehouses" },

  "orders.view": { module: "orders", description: "View orders" },
  "orders.update": { module: "orders", description: "Update order status, notes and shipments" },
  "orders.cancel": { module: "orders", description: "Cancel orders" },
  "returns.view": { module: "orders", description: "View return requests" },
  "returns.manage": { module: "orders", description: "Approve, reject and receive returns" },
  "shipping.manage": { module: "orders", description: "Manage shipping methods, zones and rates" },

  "customers.view": { module: "customers", description: "View customers" },
  "customers.manage": { module: "customers", description: "Edit, suspend and reactivate customers" },

  "payments.view": { module: "payments", description: "View payments and transactions" },
  "refunds.view": { module: "payments", description: "View refunds" },
  "refunds.manage": { module: "payments", description: "Create and approve refunds", sensitive: true },

  "coupons.manage": { module: "marketing", description: "Manage coupons" },
  "discounts.manage": { module: "marketing", description: "Manage automatic discounts" },
  "banners.manage": { module: "marketing", description: "Manage banners" },
  "reviews.moderate": { module: "marketing", description: "Moderate reviews and product questions" },

  "pages.manage": { module: "content", description: "Manage CMS pages" },
  "menus.manage": { module: "content", description: "Manage navigation menus" },

  "reports.view": { module: "reports", description: "View sales and inventory reports" },
  "notifications.view": { module: "notifications", description: "View admin notifications" },

  "staff.view": { module: "administration", description: "View staff accounts" },
  "staff.manage": { module: "administration", description: "Create staff, assign roles, suspend staff", sensitive: true },
  "roles.manage": { module: "administration", description: "Create roles and change their permissions", sensitive: true },
  "audit_logs.view": { module: "administration", description: "View audit logs" },
  "settings.website": { module: "settings", description: "Edit public website settings" },
  "settings.system": { module: "settings", description: "Edit system, tax and payment settings", sensitive: true },
} as const satisfies Record<string, { module: string; description: string; sensitive?: boolean }>;

export type PermissionKey = keyof typeof PERMISSIONS;

export const ALL_PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export function isPermissionKey(value: string): value is PermissionKey {
  return Object.hasOwn(PERMISSIONS, value);
}

export function isSensitivePermission(key: PermissionKey): boolean {
  return "sensitive" in PERMISSIONS[key] && PERMISSIONS[key].sensitive === true;
}

export const SUPER_ADMIN_ROLE_SLUG = "super-admin";

/**
 * Default roles created by the seed WHEN THEY DO NOT EXIST YET.
 * After creation, permissions are managed in the database (admin UI) and the
 * seed never overwrites them. Super Admin always holds every permission.
 */
export const DEFAULT_ROLES: ReadonlyArray<{
  slug: string;
  name: string;
  description: string;
  permissions: readonly PermissionKey[] | "all";
}> = [
  {
    slug: SUPER_ADMIN_ROLE_SLUG,
    name: "Super Admin",
    description: "Complete access, including roles, staff and system settings.",
    permissions: "all",
  },
  {
    slug: "admin",
    name: "Admin",
    description: "Runs the store day to day. Cannot change roles or system settings.",
    permissions: ALL_PERMISSION_KEYS.filter((key) => key !== "roles.manage" && key !== "settings.system" && key !== "staff.manage"),
  },
  {
    slug: "product-manager",
    name: "Product Manager",
    description: "Manages the catalogue.",
    permissions: [
      "dashboard.view", "products.view", "products.create", "products.edit", "products.delete",
      "categories.manage", "brands.manage", "attributes.manage", "inventory.view", "reviews.moderate", "reports.view",
    ],
  },
  {
    slug: "order-manager",
    name: "Order Manager",
    description: "Processes orders, shipments and returns.",
    permissions: [
      "dashboard.view", "orders.view", "orders.update", "orders.cancel", "returns.view", "returns.manage",
      "shipping.manage", "customers.view", "payments.view", "refunds.view", "inventory.view", "products.view",
    ],
  },
  {
    slug: "inventory-manager",
    name: "Inventory Manager",
    description: "Manages stock and warehouses.",
    permissions: ["dashboard.view", "inventory.view", "inventory.manage", "warehouses.manage", "products.view", "reports.view"],
  },
  {
    slug: "customer-support",
    name: "Customer Support",
    description: "Helps customers with orders and returns.",
    permissions: [
      "dashboard.view", "orders.view", "orders.update", "returns.view", "returns.manage",
      "customers.view", "payments.view", "refunds.view", "reviews.moderate", "notifications.view", "products.view",
    ],
  },
  {
    slug: "marketing-manager",
    name: "Marketing Manager",
    description: "Runs promotions and website content.",
    permissions: [
      "dashboard.view", "coupons.manage", "discounts.manage", "banners.manage", "reviews.moderate",
      "pages.manage", "menus.manage", "products.view", "customers.view", "reports.view",
    ],
  },
];
