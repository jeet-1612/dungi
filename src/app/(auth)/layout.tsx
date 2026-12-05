/** Customer sign-in, registration and account-recovery screens. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="bg-wine px-3 py-1.5 text-center text-[10px] font-semibold tracking-[0.2em] text-[#f7dfa9]">
        ✦ STYLE FOR EVERY BEAUTIFUL YOU ✦
      </div>
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center">{children}</main>
    </div>
  );
}
