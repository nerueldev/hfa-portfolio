"use client";

import { Lock } from "lucide-react";
import { DEMO_ADMIN_TOKEN, IS_DEMO_MODE } from "@/lib/demo/config";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";

type AdminLoginCardProps = {
  token: string;
  loginError: string | null;
  onTokenChange: (value: string) => void;
  onSubmit: (overrideToken?: string) => void;
};

export function AdminLoginCard({ token, loginError, onTokenChange, onSubmit }: AdminLoginCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
          <Lock size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">관리자 인증</h3>
          <p className="mt-0.5 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            {IS_DEMO_MODE
              ? `데모 모드에서는 실제 서버 인증 없이 체험할 수 있습니다. 아무 토큰이나 입력하거나 "${DEMO_ADMIN_TOKEN}"으로 바로 로그인하세요.`
              : "토큰은 저장하지 않고 세션으로만 교환합니다. 유효한 세션이면 새로고침 후에도 자동으로 복원됩니다."}
          </p>
        </div>
      </div>
      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          if (token) onSubmit();
        }}
      >
        <input
          type="password"
          aria-label="관리자 토큰"
          autoComplete="current-password"
          value={token}
          onChange={(event) => onTokenChange(event.target.value)}
          className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-500"
          placeholder={IS_DEMO_MODE ? `관리자 토큰 (예: ${DEMO_ADMIN_TOKEN})` : "관리자 토큰"}
        />
        <Button type="submit" disabled={!token}>인증</Button>
        {IS_DEMO_MODE && (
          <Button type="button" variant="secondary" onClick={() => onSubmit(DEMO_ADMIN_TOKEN)}>
            데모 로그인
          </Button>
        )}
      </form>
      {loginError && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{loginError}</p>}
    </Card>
  );
}
