import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ScrollReveal from "@/components/ScrollReveal";
import PhraseKeeper from "@/components/PhraseKeeper";
import SiteTranslator from "@/components/SiteTranslator";
import { OG_IMAGE, SITE_NAME, SITE_URL, jsonLd } from "@/lib/seo";

// Be Vietnam Pro: a sans designed for Vietnamese, so diacritics sit correctly at every weight.
const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Đào tạo & tư vấn Lean, Lean Six Sigma | WISE Academy",
    template: "%s",
  },
  description:
    "WISE Academy đào tạo, tư vấn Lean và Lean Six Sigma cho doanh nghiệp: 5S, Kaizen, TPM, VSM, Green Belt, Black Belt chuẩn LSSI, cải tiến tại hiện trường.",
  keywords: [
    "Lean",
    "đào tạo Lean",
    "tư vấn Lean",
    "Lean Six Sigma",
    "đào tạo Lean Six Sigma",
    "Green Belt",
    "Yellow Belt",
    "tư vấn Lean",
    "tối ưu vận hành doanh nghiệp",
    "tối ưu vận hành nhà máy",
    "5S",
    "Kaizen",
    "TPM OEE",
    "DMAIC",
    "LSSI Vietnam",
    "WISE Academy",
  ],
  authors: [{ name: "WISE Academy" }],
  openGraph: {
    siteName: SITE_NAME,
    title: "Đào tạo & tư vấn Lean, Lean Six Sigma | WISE Academy",
    description: "WISE Academy đào tạo, tư vấn Lean và Lean Six Sigma cho doanh nghiệp: 5S, Kaizen, TPM, VSM, Green Belt, Black Belt chuẩn LSSI, cải tiến tại hiện trường.",
    images: [OG_IMAGE],
    locale: "vi_VN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    images: [OG_IMAGE.url],
  },
  robots: { index: true, follow: true },
  icons: { apple: "/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`scroll-smooth ${sans.variable}`} suppressHydrationWarning>
      <head>
        {/* The translator rewrites text nodes; keep React's DOM ops from throwing when nodes were swapped. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){if(typeof Node!=="function")return;var r=Node.prototype.removeChild;Node.prototype.removeChild=function(c){if(c.parentNode!==this)return c;return r.apply(this,arguments)};var i=Node.prototype.insertBefore;Node.prototype.insertBefore=function(n,ref){if(ref&&ref.parentNode!==this)return n;return i.apply(this,arguments)}})();`,
          }}
        />
        {/* English / Chinese: hide the page until the first translations are in, so Vietnamese does not flash (max 2.5 s) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){if(/(?:^|;\\s*)wise_lang=(en|zh)/.test(document.cookie)){var d=document.documentElement;d.classList.add("i18n-loading");setTimeout(function(){d.classList.remove("i18n-loading")},2500)}})();`,
          }}
        />
      </head>
      <body id="top" className="min-h-screen flex flex-col font-sans bg-white text-[#102A43] antialiased">
        <a
          href="#noi-dung"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-[#002F5B] focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-white"
        >
          Bỏ qua đến nội dung chính
        </a>
        <Header />
        <main id="noi-dung" tabIndex={-1} className="flex-grow focus:outline-none">{children}</main>
        <Footer />
        <ScrollReveal />
        <PhraseKeeper />

        {/* English / Chinese versions, translated by Claude (toggled by LanguageSwitcher) */}
        <SiteTranslator />

        {/* Structured Data (JSON-LD) for SEO */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            "@context": "https://schema.org",
            "@type": "EducationalOrganization",
            "@id": `${SITE_URL}/#organization`,
            name: "Công ty TNHH Tư vấn & Đào tạo WISE Academy",
            alternateName: ["WISE Academy", "Wisedemy"],
            url: SITE_URL,
            logo: `${SITE_URL}/images/brand/logo.png`,
            image: `${SITE_URL}${OG_IMAGE.url}`,
            description: "Tư vấn tối ưu vận hành và đào tạo Lean Six Sigma cho doanh nghiệp sản xuất, logistics và dịch vụ; đối tác ủy quyền của LSSI Global tại Việt Nam & châu Á.",
            telephone: "+84989002121",
            email: "contact@wisedemy.com.vn",
            taxID: "0317485522",
            areaServed: ["VN", "Asia"],
            address: [
              {
                "@type": "PostalAddress",
                streetAddress: "14 Đường Số 2, Khu Xáng Thổi, P. Chánh Hưng, Quận 8",
                addressLocality: "TP. Hồ Chí Minh",
                addressCountry: "VN",
              },
              {
                "@type": "PostalAddress",
                streetAddress: "Số 86 Song Hành, KĐT Lakeview City, P. An Phú",
                addressLocality: "TP. Thủ Đức, TP. Hồ Chí Minh",
                addressCountry: "VN",
              },
            ],
            sameAs: ["https://www.facebook.com/1003927162429125"],
          })}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            "@context": "https://schema.org",
            "@type": "WebSite",
            "@id": `${SITE_URL}/#website`,
            url: SITE_URL,
            name: SITE_NAME,
            inLanguage: "vi",
            publisher: { "@id": `${SITE_URL}/#organization` },
          })}
        />
      </body>
    </html>
  );
}
