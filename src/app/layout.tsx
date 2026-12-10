import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "대동여지도",
  description: "사용자 피드백으로 함께 만드는 생활 편의 시설 지도",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
