/** Staff sign-in steps: password, then two-factor authentication. */
export default function AdminSignInLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col bg-[linear-gradient(160deg,#f7f4f3_0%,#f8e3e5_100%)]">
      <div className="bg-wine px-3 py-1.5 text-center text-[10px] font-semibold tracking-[0.2em] text-[#f7dfa9]">
        STORE STUDIO · STAFF ONLY
      </div>
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">{children}</main>
    </div>
  );
}
