import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { BottomTabs } from "@/components/nav/BottomTabs";
import { ToastProvider } from "@/components/ui/Toast";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <ToastProvider>
      <div className="relative z-10 mx-auto min-h-dvh max-w-md pb-32">
        {children}
      </div>
      <BottomTabs />
    </ToastProvider>
  );
}
