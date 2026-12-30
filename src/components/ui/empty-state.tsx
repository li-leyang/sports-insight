import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <div className="grid size-16 place-items-center rounded-full bg-white/5 text-court-400 [&_svg]:size-7">
        {icon}
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {body && <p className="max-w-sm wrap-anywhere text-white/55">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
