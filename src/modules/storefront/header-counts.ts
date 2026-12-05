import "server-only";

import { getCurrentSession } from "@/lib/auth/session-cookie";
import { db } from "@/lib/db";

/** Wishlist and bag counts for the signed-in customer (guests: 0 until the guest cart lands). */
export async function getHeaderCounts(): Promise<{ signedIn: boolean; isStaff?: boolean; wishlist: number; cart: number }> {
  const session = await getCurrentSession();
  if (session?.user.type === "STAFF" && session.twoFactorVerified) return { signedIn: true, isStaff: true, wishlist: 0, cart: 0 };
  if (!session || session.user.type !== "CUSTOMER") return { signedIn: false, wishlist: 0, cart: 0 };

  const userId = session.user.id;
  const [wishlist, cart] = await Promise.all([
    db.wishlistItem.count({ where: { wishlist: { userId } } }),
    db.cartItem.aggregate({ where: { cart: { userId } }, _sum: { quantity: true } }),
  ]);
  return { signedIn: true, wishlist, cart: cart._sum.quantity ?? 0 };
}
