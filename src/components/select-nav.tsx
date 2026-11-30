"use client";

import { useRouter } from "next/navigation";

/** 下拉選單: 選了就換網址 (篩選用) */
export function SelectNav({
  options,
  value,
  className = "filter-select",
}: {
  options: { label: string; href: string; value: string }[];
  value: string;
  className?: string;
}) {
  const router = useRouter();
  return (
    <select
      className={className}
      value={value}
      onChange={(e) => {
        const opt = options.find((o) => o.value === e.target.value);
        if (opt) router.push(opt.href);
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
