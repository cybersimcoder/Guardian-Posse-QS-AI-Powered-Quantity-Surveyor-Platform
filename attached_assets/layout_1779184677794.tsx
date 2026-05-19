
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Providers from '@/components/providers';

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MPS Employee Time Tracker",
  description: "Professional time tracking solution for MPS employees",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <Providers>
          <div className="min-h-screen bg-gradient-to-br from-purple-600 via-purple-700 to-indigo-800">
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
