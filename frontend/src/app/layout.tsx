import type { Metadata } from 'next';
import './globals.css';
import './navigation.css';
import './source-results.css';
export const metadata: Metadata = { title: 'ShopTrace PK', description: 'Lahore retail intelligence' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
