import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OG_IMAGE, SITE_URL, jsonLd, metaDescription, pageMeta, seoTitle } from "@/lib/seo";
import { cleanExcerpt, plainText } from "@/lib/text";
import { 
  Calendar, 
  Clock, 
  ArrowLeft, 
  ChevronRight, 
  BookOpen, 
  Phone, 
  Sparkles,
  ArrowUpRight
} from "@/components/icons";
import articlesData from "@/data/articles.json";
import type { Article } from "@/types";
import MarkdownArticle from "@/components/MarkdownArticle";

// Articles on these topics point to the Lean Six Sigma page; the rest point to the Lean training page.
const SIX_SIGMA_TOPICS = new Set(["Six Sigma", "Công cụ chất lượng", "Giải quyết vấn đề"]);
const PROGRAM_LINKS = {
  lean: {
    eyebrow: "Đào tạo Lean cho doanh nghiệp",
    title: "Áp dụng Lean vào chính nhà máy của bạn",
    text: "Hơn 35 chuyên đề Lean thực chiến của WISE Academy: 5S, Kaizen, TPM, VSM, cân bằng chuyền, Lean Leadership, huấn luyện ngay tại hiện trường.",
    cta: "Xem chương trình đào tạo Lean",
    href: "/dao-tao",
    pillarSlug: "lean-la-gi",
    pillarLabel: "Đọc: Lean là gì? Nguyên lý và cách áp dụng",
  },
  lss: {
    eyebrow: "Đào tạo Lean Six Sigma chuẩn quốc tế",
    title: "Lấy chứng nhận Lean Six Sigma quốc tế LSSI",
    text: "WISE Academy là đối tác uỷ quyền của LSSI Global tại Việt Nam: Yellow Belt, Green Belt, Black Belt, Master Black Belt, có kèm cặp dự án thực tế.",
    cta: "Xem khoá Lean Six Sigma",
    href: "/dao-tao-lean-six-sigma",
    pillarSlug: "lean-six-sigma-la-gi",
    pillarLabel: "Đọc: Lean Six Sigma là gì? DMAIC và các cấp đai",
  },
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const articles: Article[] = articlesData as Article[];
  return articles.map((art) => ({
    slug: art.slug || art.id,
  }));
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params;
  const articles: Article[] = articlesData as Article[];
  const article = articles.find((a) => (a.slug || a.id) === slug);

  if (!article) {
    return {
      title: "Không tìm thấy bài viết | WISE Academy",
    };
  }

  const url = `/tri-thuc/${article.slug || article.id}`;
  const base = pageMeta({
    title: seoTitle(article.title),
    description: articleDescription(article),
    path: url,
    image: article.thumbnail ? { url: article.thumbnail, alt: article.title } : undefined,
    type: "article",
  });
  return {
    ...base,
    openGraph: { ...base.openGraph, publishedTime: article.date, section: article.category },
  };
}

// The excerpt when it says enough; short or missing excerpts fall back to the article body.
function articleDescription(article: Article) {
  const excerpt = cleanExcerpt(article.title, article.excerpt || "");
  if (excerpt.length >= 120) return excerpt;
  const body = cleanExcerpt(article.title, plainText(article.content));
  return body.length > excerpt.length ? body : excerpt;
}

export default async function ArticleDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const articles: Article[] = articlesData as Article[];
  const article = articles.find((a) => (a.slug || a.id) === slug);

  if (!article) {
    notFound();
  }

  // Related articles: same topic first, then the newest of the rest
  const others = articles.filter((a) => (a.slug || a.id) !== slug);
  const relatedArticles = [
    ...others.filter((a) => a.category === article.category),
    ...others.filter((a) => a.category !== article.category).sort((a, b) => b.date.localeCompare(a.date)),
  ].slice(0, 3);

  const articleUrl = `${SITE_URL}/tri-thuc/${article.slug || article.id}`;

  return (
    <div className="bg-[#F8F9FA] min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BlogPosting",
              headline: article.title,
              description: metaDescription(articleDescription(article)),
              image: article.thumbnail ? `${SITE_URL}${article.thumbnail}` : `${SITE_URL}${OG_IMAGE.url}`,
              datePublished: article.date,
              inLanguage: "vi",
              articleSection: article.category,
              keywords: [article.category, ...(article.topics || [])].join(", "),
              mainEntityOfPage: articleUrl,
              author: { "@type": "Organization", name: article.author || "WISE Academy", url: SITE_URL },
              publisher: { "@id": `${SITE_URL}/#organization` },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_URL },
                { "@type": "ListItem", position: 2, name: "Góc tri thức", item: `${SITE_URL}/tri-thuc` },
                { "@type": "ListItem", position: 3, name: article.title, item: articleUrl },
              ],
            },
            ...(article.faq?.length
              ? [
                  {
                    "@type": "FAQPage",
                    mainEntity: article.faq.map((f) => ({
                      "@type": "Question",
                      name: f.q,
                      acceptedAnswer: { "@type": "Answer", text: f.a },
                    })),
                  },
                ]
              : []),
          ],
        })}
      />
      {/* Breadcrumb Header */}
      <section className="bg-white border-b border-slate-200 py-4 px-4 sm:px-6 lg:px-8 xl:px-12">
        <div className="w-full max-w-[1600px] mx-auto flex items-center justify-between text-xs text-[#486581]">
          <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap scrollbar-none">
            <Link href="/" className="hover:text-[#002F5B] transition-colors">Trang chủ</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <Link href="/tri-thuc" className="hover:text-[#002F5B] transition-colors">Góc Tri Thức</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-[#002F5B] font-semibold truncate max-w-[200px] sm:max-w-md">{article.title}</span>
          </div>

          <Link
            href="/tri-thuc"
            className="hidden sm:inline-flex items-center gap-1 font-bold text-[#C9500E] hover:text-[#002F5B] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tất cả bài viết</span>
          </Link>
        </div>
      </section>

      {/* Main Article Container */}
      <article className="py-12 px-4 sm:px-6 lg:px-8 xl:px-12 w-full max-w-[1600px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          
          {/* Main Content Area (8 Cols) */}
          <div className="lg:col-span-8 bg-white rounded-2xl p-6 sm:p-10 lg:p-12 shadow-[0_10px_40px_-8px_rgba(0,30,56,0.10)] space-y-8">
            
            {/* Header Details */}
            <div className="space-y-4 border-b border-slate-100 pb-8">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <Link
                  href={`/tri-thuc?chu-de=${encodeURIComponent(article.category)}`}
                  className="font-semibold uppercase tracking-wider text-[#B8480C] bg-[#FFF5EC] hover:bg-[#F76011] hover:text-white px-3 py-1 rounded-full border border-[#F76011]/20 transition-colors"
                >
                  {article.category}
                </Link>
                <span className="text-[#486581] flex items-center gap-1 font-medium">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" /> {article.date}
                </span>
                <span className="text-[#486581] flex items-center gap-1 font-medium">
                  <Clock className="w-3.5 h-3.5 text-[#C9500E]" /> {article.readTime}
                </span>
                <span className="text-slate-400">•</span>
                <span className="text-[#002F5B] font-semibold">{article.author || "WISE Academy"}</span>
              </div>

              <h1 className="text-2xl sm:text-4xl lg:text-4xl font-semibold text-[#002F5B] leading-tight">
                {article.title}
              </h1>

              {/* Excerpt Lead */}
              {article.excerpt && (
                <p className="text-base sm:text-lg text-[#486581] leading-relaxed italic bg-[#F8F9FA] p-5 rounded-2xl border-l-4 border-[#002F5B]">
                  “{article.excerpt}”
                </p>
              )}
            </div>

            {/* Featured Image if available */}
            {article.thumbnail && (
              <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 shadow-sm">
                <img
                  src={article.thumbnail}
                  alt={article.title}
                  className="w-full h-auto max-h-[500px] object-contain mx-auto"
                />
              </div>
            )}

            {/* Rendered Markdown Body */}
            <div className="pt-2">
              <MarkdownArticle content={article.content} />
            </div>

            {/* The matching program and pillar guide: internal links from every article to the pages we want to rank */}
            {(() => {
              const sixSigma = SIX_SIGMA_TOPICS.has(article.category) || (article.topics || []).includes("Six Sigma");
              const p = sixSigma ? PROGRAM_LINKS.lss : PROGRAM_LINKS.lean;
              const ownPillar = (article.slug || article.id) === p.pillarSlug;
              return (
                <aside className="mt-12 rounded-2xl border border-slate-200 bg-[#F8F9FA] p-6 sm:p-8">
                  <p className="text-sm font-semibold text-[#C9500E]">{p.eyebrow}</p>
                  <h3 className="mt-2 text-lg sm:text-xl font-semibold text-[#002F5B]">{p.title}</h3>
                  <p className="mt-2 text-sm text-[#486581] leading-relaxed">{p.text}</p>
                  <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                    <Link href={p.href} className="inline-flex items-center justify-center gap-2 bg-[#002F5B] hover:bg-[#F76011] text-white font-semibold text-sm px-6 py-3 rounded-full transition-colors">
                      {p.cta}
                      <ArrowUpRight className="w-4 h-4" />
                    </Link>
                    {!ownPillar && (
                      <Link href={`/tri-thuc/${p.pillarSlug}`} className="text-sm font-semibold text-[#002F5B] underline decoration-[#F76011]/60 underline-offset-4 hover:text-[#C9500E]">
                        {p.pillarLabel}
                      </Link>
                    )}
                  </div>
                </aside>
              );
            })()}

            {/* Post CTA Box */}
            <div className="mt-12 bg-[#002F5B] rounded-2xl p-6 sm:p-8 text-white space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF7A30]">
                <Sparkles className="w-4 h-4" />
                <span>Ứng Dụng Thực Tế Tại Doanh Nghiệp</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                Bạn Muốn Chuyên Gia Khảo Sát & Tư Vấn Giải Pháp Này Cho Doanh Nghiệp?
              </h3>
              <p className="text-xs sm:text-sm text-[#C7D8E4] leading-relaxed">
                Đội ngũ chuyên gia của WISE Academy trực tiếp đến hiện trường để đo lường số liệu, tìm điểm nghẽn và xây dựng lộ trình cải tiến riêng cho doanh nghiệp của bạn.
              </p>
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-4">
                <Link
                  href="/lien-he"
                  className="w-full sm:w-auto text-center bg-[#F76011] hover:bg-[#C9500E] text-white font-bold text-xs sm:text-sm px-6 py-3 rounded-full transition-all shadow-md"
                >
                  Đặt lịch tư vấn miễn phí
                </Link>
                <a
                  href="tel:0989002121"
                  className="w-full sm:w-auto text-center bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm px-6 py-3 rounded-full transition-colors flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4 text-[#FF7A30]" />
                  <span>Hotline: 0989 002 121</span>
                </a>
              </div>
            </div>

            {/* Navigation back */}
            <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
              <Link
                href="/tri-thuc"
                className="inline-flex items-center gap-2 text-xs font-bold text-[#002F5B] hover:text-[#C9500E] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay lại danh sách bài viết</span>
              </Link>
              <span className="text-xs text-slate-500">
                Nguồn: Viện Đào Tạo & Tư Vấn WISE Academy
              </span>
            </div>
          </div>

          {/* Sticky Sidebar (4 Cols) */}
          <aside className="lg:col-span-4 space-y-8 sticky top-24">
            
            {/* Table of Contents Box */}
            {article.toc && article.toc.length > 0 && (
              <div className="bg-white rounded-2xl p-6 shadow-[0_10px_40px_-8px_rgba(0,30,56,0.10)] space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                  <BookOpen className="w-4 h-4 text-[#C9500E]" />
                  <h3 className="text-sm font-semibold text-[#002F5B] uppercase tracking-wider">
                    Mục Lục Bài Viết
                  </h3>
                </div>
                <nav className="space-y-2 max-h-[400px] overflow-y-auto pr-2 text-xs">
                  {article.toc.map((item, idx) => (
                    <a
                      key={idx}
                      href={`#${item.anchor}`}
                      className={`block py-1 text-[#486581] hover:text-[#C9500E] transition-colors leading-snug ${
                        item.level === 3 ? "pl-4 text-[11px]" : "font-semibold text-xs"
                      }`}
                    >
                      {item.title}
                    </a>
                  ))}
                </nav>
              </div>
            )}

            {/* Fast Consultation Box */}
            <div className="bg-white rounded-2xl p-6 shadow-[0_10px_40px_-8px_rgba(0,30,56,0.10)] space-y-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B8480C] bg-[#FFF5EC] px-2.5 py-0.5 rounded">
                TƯ VẤN TRỰC TIẾP
              </span>
              <h4 className="text-base font-semibold text-[#002F5B]">
                Cần Giải Đáp Vấn Đề Vận Hành?
              </h4>
              <p className="text-xs text-[#486581] leading-relaxed">
                Trao đổi 1:1 trực tiếp cùng các chuyên gia từng điều hành vận hành tại Nike, Pou Chen, AG Samho.
              </p>
              <div className="space-y-2 pt-1">
                <a
                  href="tel:0989002121"
                  className="flex items-center gap-2 p-3 rounded-xl bg-[#F8F9FA] hover:bg-slate-100 text-xs font-bold text-[#002F5B] transition-colors border border-slate-200"
                >
                  <Phone className="w-4 h-4 text-[#C9500E]" />
                  <span>0989 002 121 (Hotline / Zalo)</span>
                </a>
                <Link
                  href="/lien-he"
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#002F5B] hover:bg-[#F76011] text-white text-xs font-bold transition-all shadow-sm"
                >
                  <span>Đặt lịch tư vấn</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Related Articles Mini List */}
            <div className="bg-white rounded-2xl p-6 shadow-[0_10px_40px_-8px_rgba(0,30,56,0.10)] space-y-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#002F5B] border-b border-slate-100 pb-3">
                Bài Viết Cùng Chuyên Mục
              </h4>
              <div className="space-y-4">
                {relatedArticles.map((rel) => (
                  <Link
                    key={rel.id}
                    href={`/tri-thuc/${rel.slug || rel.id}`}
                    className="group flex gap-3 items-start"
                  >
                    {rel.thumbnail ? (
                      <div className="w-16 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-100 border border-slate-200">
                        <img
                          src={rel.thumbnail}
                          alt={rel.title}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-16 h-12 rounded-lg bg-[#002F5B]/10 flex items-center justify-center shrink-0 text-[#002F5B]">
                        <BookOpen className="w-5 h-5 text-[#C9500E]" />
                      </div>
                    )}
                    <div className="space-y-1">
                      <h5 className="text-xs font-bold text-[#002F5B] group-hover:text-[#C9500E] transition-colors line-clamp-2 leading-snug">
                        {rel.title}
                      </h5>
                      <span className="text-[11px] text-slate-500 block">{rel.date}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

          </aside>
        </div>
      </article>

      {/* Bottom Section: Related Articles Grid */}
      <section className="bg-white border-t border-slate-200 py-16 px-4 sm:px-6 lg:px-8 xl:px-12">
        <div className="w-full max-w-[1600px] mx-auto space-y-8">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs uppercase font-semibold tracking-widest text-[#C9500E]">KHÁM PHÁ THÊM</span>
              <h2 className="text-2xl font-semibold text-[#002F5B] mt-1">Bài Viết Chuyên Đề Khác</h2>
            </div>
            <Link
              href="/tri-thuc"
              className="text-xs font-bold text-[#C9500E] hover:text-[#002F5B] transition-colors flex items-center gap-1"
            >
              <span>Xem tất cả ({articles.length})</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {relatedArticles.map((art) => (
              <Link
                key={art.id}
                href={`/tri-thuc/${art.slug || art.id}`}
                className="card-soft bg-[#F8F9FA] rounded-2xl border border-slate-200 overflow-hidden flex flex-col justify-between group hover:border-[#002F5B] transition-all"
              >
                <div className="aspect-[16/9] bg-slate-100 overflow-hidden relative">
                  {art.thumbnail ? (
                    <img
                      src={art.thumbnail}
                      alt={art.title}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#002F5B] text-white">
                      <BookOpen className="w-8 h-8 text-[#FF7A30]" />
                    </div>
                  )}
                  <span className="absolute top-3 left-3 bg-[#001E38]/85 text-[#FF7A30] text-[11px] font-bold px-2 py-0.5 rounded-full backdrop-blur-sm border border-white/10">
                    {art.category}
                  </span>
                </div>

                <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                  <h3 className="text-sm font-bold text-[#002F5B] group-hover:text-[#C9500E] transition-colors line-clamp-2 leading-snug">
                    {art.title}
                  </h3>
                  <div className="flex items-center justify-between text-[11px] text-[#486581] pt-2 border-t border-slate-200">
                    <span>{art.date}</span>
                    <span className="font-semibold text-[#C9500E] flex items-center gap-0.5">
                      Đọc tiếp <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
