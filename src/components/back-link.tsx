import Link from "next/link";

/** 每一層頁面左上角的「← 返回」: 回到上一層 (固定的上一層，不是瀏覽器上一頁) */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="back-link" aria-label={`返回${label}`}>
      ← 返回{label}
    </Link>
  );
}
