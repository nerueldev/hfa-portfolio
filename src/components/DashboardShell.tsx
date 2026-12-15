import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import { MobileNavigation } from "@/components/MobileNavigation";
import { IS_DEMO_MODE } from "@/lib/demo/config";

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[100dvh] bg-[var(--color-background)]">
      <div className="hidden md:block"><Sidebar /></div>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {IS_DEMO_MODE && (
          <div
            role="status"
            className="shrink-0 border-b border-emerald-200 bg-emerald-50 px-4 py-1.5 text-center text-xs font-medium text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200"
          >
            인터랙티브 포트폴리오 데모 모드 · 가상 아파트 규약 데이터로 브라우저에서 동작하며 실제 LLM·DB를 호출하지 않습니다.
          </div>
        )}
        <Header />
        <main id="main" className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pt-4 md:px-8 md:pt-6">
          {children}
        </main>
        <div className="shrink-0 border-t border-zinc-200/80 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/90 md:hidden">
          <MobileNavigation />
        </div>
      </div>
    </div>
  );
}
