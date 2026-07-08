import type { Metadata } from "next";
import Script from "next/script";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "AILearn - Agent-Native Learning Assistant",
  description: "Personalized AI Tutor for mobile-first learning",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <head>
        <Script id="mathjax-config" strategy="beforeInteractive">
          {`
            window.MathJax = {
              tex: {
                inlineMath: [['$', '$'], ['\\\\(', '\\\\)']],
                displayMath: [['$$', '$$'], ['\\\\[', '\\\\]']],
                packages: {'[+]': ['mhchem']}
              },
              loader: {load: ['[tex]/mhchem']},
              options: {
                enableMenu: false
              },
              startup: {
                ready: () => {
                  console.log('MathJax is ready!');
                  MathJax.startup.defaultReady();
                }
              }
            };
          `}
        </Script>
        <Script 
          src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"
          strategy="afterInteractive"
        />
      </head>
      <body>
        <div className="app-container">
          {children}
        </div>
      </body>
    </html>
  );
}
